'use client';

export interface BackgroundAudioPlugin {
  setEnabled(opts: { enabled: boolean }): Promise<void>;
  updateNowPlaying(opts: {
    title: string;
    artist: string;
    artworkUrl: string;
    isPlaying: boolean;
    positionMs?: number;
    durationMs?: number;
  }): Promise<void>;
  stop(): Promise<void>;
  addListener(
    eventName: 'mediaAction',
    cb: (data: { action: 'play' | 'pause' | 'next' | 'previous' | 'seek'; positionSec?: number }) => void
  ): Promise<{ remove: () => Promise<void> }>;
}

export function getBackgroundAudioPlugin(): BackgroundAudioPlugin | null {
  if (typeof window === 'undefined') return null;
  const cap = (window as unknown as {
    Capacitor?: {
      isNativePlatform?: () => boolean;
      Plugins?: { BackgroundAudio?: BackgroundAudioPlugin };
    };
  }).Capacitor;
  if (!cap?.isNativePlatform?.()) return null;
  return cap.Plugins?.BackgroundAudio ?? null;
}

