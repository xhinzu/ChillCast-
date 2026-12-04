import { getDspEngine, volumeToGain } from '@/lib/audio/dsp-engine';
import type { RadioStation } from './stations';

export interface LiveIcyMeta {
  artist?: string;
  title?: string;
  raw?: string;
}

export type RadioBufferMode = 'low_latency' | 'balanced' | 'stable';

export interface LivePlayerCallbacks {
  onStatus?: (status: 'connecting' | 'buffering' | 'live' | 'error') => void;
  onNotice?: (notice: string | null) => void;
  onIcyMeta?: (meta: LiveIcyMeta | null) => void;
}

export function isHttpBlockedInWeb(station: Pick<RadioStation, 'urlResolved' | 'isReal'>): boolean {
  if (!station.isReal || !station.urlResolved) return false;
  if (typeof window === 'undefined') return false;
  const isDesktop = Boolean((window as unknown as { __TAURI_INTERNALS__?: unknown }).__TAURI_INTERNALS__);
  if (isDesktop) return false;
  return window.location.protocol === 'https:' && /^http:\/\//i.test(station.urlResolved);
}

class LiveRadioPlayer {
  private audio: HTMLAudioElement | null = null;
  private hlsInstance: { destroy: () => void } | null = null;
  private metaPollTimer: ReturnType<typeof setInterval> | null = null;
  private currentStationId: string | null = null;
  private callbacks: LivePlayerCallbacks = {};
  private volume = 0.8;
  private muted = false;
  private hasCors = true;
  private lastIcyRaw = '';
  private bufferMode: RadioBufferMode = 'balanced';

  public setCallbacks(cb: LivePlayerCallbacks): void {
    this.callbacks = cb;
  }

  public setBufferMode(mode: RadioBufferMode): void {
    this.bufferMode = mode;
  }

  private isDesktop(): boolean {
    return (
      typeof window !== 'undefined' &&
      Boolean((window as unknown as { __TAURI_INTERNALS__?: unknown }).__TAURI_INTERNALS__)
    );
  }

  private async resolvePlayableUrl(rawUrl: string): Promise<{
    url: string;
    proxyBase: string | null;
    token: string | null;
  }> {
    if (!this.isDesktop()) {
      return { url: rawUrl, proxyBase: null, token: null };
    }
    try {
      const { invoke } = await import('@tauri-apps/api/core');
      await invoke('allow_radio_stream_url', { url: rawUrl });
      const win = window as unknown as {
        __MYUJIKU_STREAM_PORT__?: number;
        __MYUJIKU_RADIO_TOKEN__?: string;
      };
      const port = win.__MYUJIKU_STREAM_PORT__ || (await invoke<number>('get_stream_port'));
      const token = win.__MYUJIKU_RADIO_TOKEN__ || (await invoke<string>('get_radio_proxy_token'));
      const proxyBase = `http://127.0.0.1:${port}`;
      return {
        url: `${proxyBase}/radio/stream?token=${encodeURIComponent(token)}&url=${encodeURIComponent(rawUrl)}`,
        proxyBase,
        token,
      };
    } catch {
      return { url: rawUrl, proxyBase: null, token: null };
    }
  }

  private ensureAudio(withCors: boolean): HTMLAudioElement {
    if (typeof window === 'undefined') {
      throw new Error('Audio unavailable on server');
    }
    if (!this.audio) {
      const el = new Audio();
      el.preload = 'none';
      el.setAttribute('playsinline', 'true');
      el.setAttribute('webkit-playsinline', 'true');

      el.addEventListener('playing', () => {
        getDspEngine().resumeContext().catch(() => {});
        this.callbacks.onStatus?.('live');
      });
      el.addEventListener('waiting', () => {
        this.callbacks.onStatus?.('buffering');
      });
      el.addEventListener('error', () => {
        if (this.hasCors && this.audio?.src && !this.isDesktop()) {
          const fallbackSrc = this.audio.src;
          this.hasCors = false;
          this.audio.crossOrigin = null;
          this.audio.src = fallbackSrc;
          this.callbacks.onNotice?.(
            'Audio effects are unavailable for this station in the browser (the desktop app supports them)'
          );
          this.audio.play().catch(() => {
            this.callbacks.onStatus?.('error');
          });
          return;
        }
        this.callbacks.onStatus?.('error');
      });

      this.audio = el;
    }

    this.hasCors = withCors;
    this.audio.crossOrigin = withCors ? 'anonymous' : null;
    if (withCors) {
      try {
        getDspEngine().connectMediaElement(this.audio);
      } catch {}
    }
    return this.audio;
  }

  private startMetaPolling(proxyBase: string, token: string): void {
    this.stopMetaPolling();
    this.lastIcyRaw = '';
    this.metaPollTimer = setInterval(async () => {
      try {
        const res = await fetch(`${proxyBase}/radio/meta?token=${encodeURIComponent(token)}`);
        if (!res.ok) return;
        const data = (await res.json()) as { raw?: string; artist?: string; title?: string } | null;
        if (data && data.raw && data.raw !== this.lastIcyRaw) {
          this.lastIcyRaw = data.raw;
          this.callbacks.onIcyMeta?.({
            raw: data.raw,
            artist: data.artist || undefined,
            title: data.title || undefined,
          });
        }
      } catch {}
    }, 2500);
  }

  private stopMetaPolling(): void {
    if (this.metaPollTimer) {
      clearInterval(this.metaPollTimer);
      this.metaPollTimer = null;
    }
  }

  public async playStation(station: RadioStation): Promise<void> {
    if (!station.urlResolved) {
      this.callbacks.onStatus?.('error');
      return;
    }
    if (isHttpBlockedInWeb(station)) {
      this.callbacks.onNotice?.('This http:// stream requires the Desktop app');
      this.callbacks.onStatus?.('error');
      return;
    }

    this.stop();
    this.currentStationId = station.id;
    this.callbacks.onStatus?.('connecting');
    this.callbacks.onNotice?.(null);
    this.callbacks.onIcyMeta?.(null);

    const { url: playableUrl, proxyBase, token } = await this.resolvePlayableUrl(station.urlResolved);
    const el = this.ensureAudio(true);
    this.applyVolume();

    if (proxyBase && token) {
      this.startMetaPolling(proxyBase, token);
    }

    try {
      await getDspEngine().resumeContext();
    } catch {}

    const isHls = Boolean(station.hls || /\.m3u8(\?|$)/i.test(station.urlResolved));
    if (isHls) {
      try {
        const HlsMod = await import('hls.js');
        const Hls = HlsMod.default;
        if (Hls && Hls.isSupported()) {
          const maxBuf =
            this.bufferMode === 'low_latency' ? 8 : this.bufferMode === 'stable' ? 40 : 20;
          const hls = new Hls({
            lowLatencyMode: this.bufferMode === 'low_latency',
            maxBufferLength: maxBuf,
          });
          this.hlsInstance = hls;
          hls.loadSource(station.urlResolved);
          hls.attachMedia(el);
          hls.on(Hls.Events.MANIFEST_PARSED, () => {
            el.play().catch(() => this.callbacks.onStatus?.('error'));
          });
          hls.on(Hls.Events.ERROR, (_evt, data) => {
            if (data.fatal) {
              this.callbacks.onStatus?.('error');
            }
          });
          return;
        }
      } catch {
        // Fallback to native HLS (Safari) or direct URL
      }
    }

    el.src = playableUrl;
    try {
      await el.play();
    } catch {
      this.callbacks.onStatus?.('error');
    }
  }

  public stop(): void {
    this.currentStationId = null;
    this.stopMetaPolling();
    if (this.hlsInstance) {
      try {
        this.hlsInstance.destroy();
      } catch {}
      this.hlsInstance = null;
    }
    if (this.audio) {
      try {
        this.audio.pause();
        this.audio.removeAttribute('src');
        this.audio.load();
      } catch {}
    }
  }

  public setVolume(vol: number, muted: boolean): void {
    this.volume = Math.max(0, Math.min(1, vol));
    this.muted = muted;
    this.applyVolume();
  }

  private applyVolume(): void {
    const effective = this.muted ? 0 : this.volume;
    getDspEngine().setVolume(effective);
    if (this.audio) {
      if (getDspEngine().isConnected(this.audio)) {
        this.audio.volume = 1.0;
      } else {
        this.audio.volume = volumeToGain(effective);
      }
    }
  }

  public getCurrentStationId(): string | null {
    return this.currentStationId;
  }
}

let singleton: LiveRadioPlayer | null = null;

export function getLiveRadioPlayer(): LiveRadioPlayer {
  if (!singleton) singleton = new LiveRadioPlayer();
  return singleton;
}
