import { getDspEngine, volumeToGain } from '@/lib/audio/dsp-engine';
import type { RadioStation } from './stations';

export interface LiveIcyMeta {
  artist?: string;
  title?: string;
  raw?: string;
}

export interface LivePlayerCallbacks {
  onStatus?: (status: 'connecting' | 'buffering' | 'live' | 'error') => void;
  onNotice?: (notice: string | null) => void;
  onIcyMeta?: (meta: LiveIcyMeta | null) => void;
}

/**
 * Live audio stream controller for internet radio stations.
 * Connects to DspEngine when CORS or local desktop proxy permits.
 */
class LiveRadioPlayer {
  private audio: HTMLAudioElement | null = null;
  private currentStationId: string | null = null;
  private callbacks: LivePlayerCallbacks = {};
  private volume = 0.8;
  private muted = false;
  private hasCors = true;

  public setCallbacks(cb: LivePlayerCallbacks): void {
    this.callbacks = cb;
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
        // If CORS failed in browser, retry once without crossOrigin
        if (this.hasCors && this.audio?.src) {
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

    if (withCors && !this.hasCors) {
      this.hasCors = true;
    }
    this.audio.crossOrigin = withCors ? 'anonymous' : null;
    if (withCors) {
      try {
        getDspEngine().connectMediaElement(this.audio);
      } catch {}
    }
    return this.audio;
  }

  public async playStation(station: RadioStation): Promise<void> {
    if (!station.urlResolved) {
      this.callbacks.onStatus?.('error');
      return;
    }
    this.currentStationId = station.id;
    this.callbacks.onStatus?.('connecting');
    this.callbacks.onNotice?.(null);
    this.callbacks.onIcyMeta?.(null);

    const el = this.ensureAudio(true);
    el.src = station.urlResolved;
    this.applyVolume();
    try {
      await getDspEngine().resumeContext();
    } catch {}
    try {
      await el.play();
    } catch {
      this.callbacks.onStatus?.('error');
    }
  }

  public stop(): void {
    this.currentStationId = null;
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
