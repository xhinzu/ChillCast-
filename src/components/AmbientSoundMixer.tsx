'use client';

import React, { useEffect, useRef, useState } from 'react';
import { AmbientSoundConfig, AmbientSoundId, AmbientSoundState } from '@/types/audio';
import { AmbientSoundEngine } from '@/lib/ambient-engine';

const AMBIENT_SOUNDS: AmbientSoundConfig[] = [
  { id: 'rain', name: 'Gentle Rain', icon: 'rain', description: 'Calming rhythmic rainfall', defaultVolume: 0.6 },
  { id: 'wind', name: 'Chill Wind', icon: 'wind', description: 'Soft howling mountain breeze', defaultVolume: 0.45 },
  { id: 'waves', name: 'Ocean Waves', icon: 'waves', description: 'Slow rolling coastal tide', defaultVolume: 0.5 },
  { id: 'fireplace', name: 'Fireplace', icon: 'fireplace', description: 'Warm crackling hearth', defaultVolume: 0.55 },
  { id: 'thunder', name: 'Distant Thunder', icon: 'thunder', description: 'Subtle rolling thunderclaps', defaultVolume: 0.5 },
  { id: 'birds', name: 'Forest Birds', icon: 'birds', description: 'Gentle woodland chirps', defaultVolume: 0.4 },
  { id: 'crickets', name: 'Night Crickets', icon: 'crickets', description: 'Warm twilight field ambience', defaultVolume: 0.35 },
  { id: 'chatter', name: 'Cafe Murmur', icon: 'chatter', description: 'Soft distant coffeehouse hum', defaultVolume: 0.4 },
  { id: 'drums', name: 'Lo-Fi Pulse', icon: 'drums', description: 'Soft muted percussive groove', defaultVolume: 0.4 },
  { id: 'bass', name: 'Warm Sub', icon: 'bass', description: 'Deep ambient harmonic drone', defaultVolume: 0.45 },
];

function AmbientGlyph({ id }: { id: AmbientSoundId }) {
  switch (id) {
    case 'rain':
      return (
        <svg className="w-5 h-5" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
          <path d="M4 14.899A7 7 0 1 1 15.71 8h1.79a4.5 4.5 0 0 1 2.5 8.242M16 14v6M8 14v6M12 16v6" />
        </svg>
      );
    case 'wind':
      return (
        <svg className="w-5 h-5" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
          <path d="M17.7 7.7a2.5 2.5 0 1 1 1.8 4.3H2M9.6 4.6A2 2 0 1 1 11 8H2M12.6 19.4A2 2 0 1 0 14 16H2" />
        </svg>
      );
    case 'waves':
      return (
        <svg className="w-5 h-5" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
          <path d="M2 6c.6.5 1.2 1 2.5 1C7 7 7 5 9.5 5c2.6 0 2.4 2 5 2 2.5 0 2.5-2 5-2 1.3 0 1.9.5 2.5 1M2 12c.6.5 1.2 1 2.5 1 2.5 0 2.5-2 5-2 2.6 0 2.4 2 5 2 2.5 0 2.5-2 5-2 1.3 0 1.9.5 2.5 1M2 18c.6.5 1.2 1 2.5 1 2.5 0 2.5-2 5-2 2.6 0 2.4 2 5 2 2.5 0 2.5-2 5-2 1.3 0 1.9.5 2.5 1" />
        </svg>
      );
    case 'fireplace':
      return (
        <svg className="w-5 h-5" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
          <path d="M12 2c1 4 5 6 5 11a5 5 0 1 1-10 0c0-2.5 1.5-5 3-7 0 2 1 3 2 3z" />
        </svg>
      );
    case 'thunder':
      return (
        <svg className="w-5 h-5" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
          <path d="M13 2 3 14h9l-1 8 10-12h-9l1-8z" />
        </svg>
      );
    default:
      return (
        <svg className="w-5 h-5" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
          <path d="M12 3v18M8 7v10M16 7v10M4 11v2M20 11v2" />
        </svg>
      );
  }
}

export default function AmbientSoundMixer() {
  const engineRef = useRef<AmbientSoundEngine | null>(null);
  const [masterVolume, setMasterVolume] = useState<number>(0.75);
  const [isMasterMuted, setIsMasterMuted] = useState<boolean>(false);

  const [soundStates, setSoundStates] = useState<Record<AmbientSoundId, AmbientSoundState>>(() => {
    const initial: Partial<Record<AmbientSoundId, AmbientSoundState>> = {};
    for (const s of AMBIENT_SOUNDS) {
      initial[s.id] = {
        volume: s.defaultVolume,
        isMuted: false,
        isPlaying: false,
      };
    }
    return initial as Record<AmbientSoundId, AmbientSoundState>;
  });

  useEffect(() => {
    engineRef.current = new AmbientSoundEngine();
    return () => {
      engineRef.current?.destroy();
      engineRef.current = null;
    };
  }, []);

  const handleMasterVolumeChange = (newVol: number) => {
    setMasterVolume(newVol);
    if (!isMasterMuted && engineRef.current) {
      engineRef.current.setMasterVolume(newVol);
    }
  };

  const toggleMasterMute = () => {
    const nextMuted = !isMasterMuted;
    setIsMasterMuted(nextMuted);
    if (engineRef.current) {
      engineRef.current.setMasterVolume(nextMuted ? 0 : masterVolume);
    }
  };

  const toggleSound = (id: AmbientSoundId) => {
    const current = soundStates[id];
    const willPlay = !current.isPlaying;

    setSoundStates((prev) => ({
      ...prev,
      [id]: { ...prev[id], isPlaying: willPlay },
    }));

    if (engineRef.current) {
      if (willPlay) {
        engineRef.current.startSound(id);
        engineRef.current.setChannelVolume(id, current.isMuted ? 0 : current.volume);
      } else {
        engineRef.current.stopSound(id);
      }
    }
  };

  const handleChannelVolumeChange = (id: AmbientSoundId, newVol: number) => {
    setSoundStates((prev) => ({
      ...prev,
      [id]: { ...prev[id], volume: newVol },
    }));

    if (engineRef.current && soundStates[id].isPlaying && !soundStates[id].isMuted) {
      engineRef.current.setChannelVolume(id, newVol);
    }
  };

  const toggleChannelMute = (id: AmbientSoundId, e: React.MouseEvent) => {
    e.stopPropagation();
    const current = soundStates[id];
    const nextMuted = !current.isMuted;

    setSoundStates((prev) => ({
      ...prev,
      [id]: { ...prev[id], isMuted: nextMuted },
    }));

    if (engineRef.current && current.isPlaying) {
      engineRef.current.setChannelVolume(id, nextMuted ? 0 : current.volume);
    }
  };

  const applyPreset = (preset: 'rainyNight' | 'forestCamp' | 'cafeStudy' | 'muteAll') => {
    const config: Partial<Record<AmbientSoundId, { play: boolean; vol: number }>> =
      preset === 'rainyNight'
        ? { rain: { play: true, vol: 0.7 }, thunder: { play: true, vol: 0.45 }, wind: { play: true, vol: 0.3 } }
        : preset === 'forestCamp'
        ? { birds: { play: true, vol: 0.55 }, crickets: { play: true, vol: 0.4 }, wind: { play: true, vol: 0.3 }, fireplace: { play: true, vol: 0.5 } }
        : preset === 'cafeStudy'
        ? { chatter: { play: true, vol: 0.45 }, rain: { play: true, vol: 0.4 }, fireplace: { play: true, vol: 0.35 } }
        : {};

    AMBIENT_SOUNDS.forEach((s) => {
      const target = config[s.id] || { play: false, vol: s.defaultVolume };
      setSoundStates((prev) => ({
        ...prev,
        [s.id]: {
          volume: target.vol,
          isPlaying: target.play,
          isMuted: false,
        },
      }));

      if (engineRef.current) {
        if (target.play) {
          engineRef.current.startSound(s.id);
          engineRef.current.setChannelVolume(s.id, target.vol);
        } else {
          engineRef.current.stopSound(s.id);
        }
      }
    });
  };

  const activeCount = AMBIENT_SOUNDS.filter((s) => soundStates[s.id]?.isPlaying).length;

  return (
    <div className="w-full bg-[var(--surface)] border border-[var(--border)] text-[var(--text)] rounded-3xl p-5 sm:p-6 shadow-xl flex flex-col gap-5">
      {/* Header & Master Controls */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-[var(--border)] pb-4">
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 rounded-2xl bg-[var(--surface-2)] border border-[var(--border)] flex items-center justify-center text-[var(--accent)]">
            <svg className="w-5 h-5" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
              <path d="M12 3v18M8 7v10M16 7v10M4 11v2M20 11v2" />
            </svg>
          </div>
          <div>
            <h2 className="text-base sm:text-lg font-bold flex items-center gap-2">
              <span>Ambient Soundscape</span>
              {activeCount > 0 && (
                <span className="px-2 py-0.5 rounded-full text-[11px] font-semibold bg-[var(--accent)] text-[var(--accent-contrast)]">
                  {activeCount} active
                </span>
              )}
            </h2>
            <p className="text-xs text-[var(--muted)]">Layer atmospheric textures with your music</p>
          </div>
        </div>

        {/* Master Ambient Slider & Mute */}
        <div className="flex items-center gap-3 bg-[var(--surface-2)] px-3.5 py-2 rounded-2xl border border-[var(--border)]">
          <button
            type="button"
            onClick={toggleMasterMute}
            className="text-xs font-semibold text-[var(--muted)] hover:text-[var(--text)] transition-colors cursor-pointer"
            title={isMasterMuted ? 'Unmute Ambient' : 'Mute Ambient'}
          >
            {isMasterMuted || masterVolume === 0 ? 'Muted' : 'Master'}
          </button>
          <input
            type="range"
            min="0"
            max="1"
            step="0.01"
            value={isMasterMuted ? 0 : masterVolume}
            onChange={(e) => handleMasterVolumeChange(parseFloat(e.target.value))}
            className="w-24 sm:w-28 h-1.5 rounded-lg cursor-pointer accent-[var(--accent)]"
          />
          <span className="text-[11px] font-mono text-[var(--muted)] w-8 text-right">
            {Math.round((isMasterMuted ? 0 : masterVolume) * 100)}%
          </span>
        </div>
      </div>

      {/* Preset Buttons */}
      <div className="flex items-center gap-2 flex-wrap text-xs">
        <button
          type="button"
          onClick={() => applyPreset('rainyNight')}
          className="px-3 py-1.5 rounded-xl bg-[var(--surface-2)] border border-[var(--border)] hover:border-[var(--accent)] transition-all cursor-pointer font-medium"
        >
          Rainy Night
        </button>
        <button
          type="button"
          onClick={() => applyPreset('forestCamp')}
          className="px-3 py-1.5 rounded-xl bg-[var(--surface-2)] border border-[var(--border)] hover:border-[var(--accent)] transition-all cursor-pointer font-medium"
        >
          Forest Canopy
        </button>
        <button
          type="button"
          onClick={() => applyPreset('cafeStudy')}
          className="px-3 py-1.5 rounded-xl bg-[var(--surface-2)] border border-[var(--border)] hover:border-[var(--accent)] transition-all cursor-pointer font-medium"
        >
          Cafe Study
        </button>
        <button
          type="button"
          onClick={() => applyPreset('muteAll')}
          className="px-3 py-1.5 rounded-xl bg-[var(--surface-2)] border border-[var(--border)] text-[var(--muted)] hover:text-[var(--text)] transition-all cursor-pointer ml-auto font-medium"
        >
          Stop All
        </button>
      </div>

      {/* All 10 Ambient Channels Grid */}
      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-3">
        {AMBIENT_SOUNDS.map((sound) => {
          const state = soundStates[sound.id];
          const isPlaying = state?.isPlaying ?? false;
          const isMuted = state?.isMuted ?? false;
          const volume = state?.volume ?? 0.5;

          return (
            <div
              key={sound.id}
              onClick={() => toggleSound(sound.id)}
              style={
                isPlaying
                  ? {
                      borderColor: 'var(--accent)',
                      backgroundColor: 'color-mix(in srgb, var(--accent) 12%, var(--surface-2))',
                    }
                  : undefined
              }
              className={`group relative rounded-2xl p-3.5 transition-colors duration-150 border cursor-pointer select-none flex flex-col justify-between min-h-[148px] ${
                isPlaying
                  ? 'shadow-md'
                  : 'bg-[var(--surface-2)] border-[var(--border)] hover:border-[var(--muted)]'
              }`}
            >
              {/* Top row: Icon & Status */}
              <div className="flex items-start justify-between">
                <div
                  className={`w-10 h-10 rounded-xl flex items-center justify-center transition-colors ${
                    isPlaying
                      ? 'bg-[var(--accent)] text-[var(--accent-contrast)]'
                      : 'bg-[var(--surface)] text-[var(--muted)] border border-[var(--border)]'
                  }`}
                >
                  <AmbientGlyph id={sound.id} />
                </div>

                <div className="flex items-center gap-1.5">
                  {isPlaying && (
                    <span className="w-2 h-2 rounded-full bg-[var(--accent)] animate-pulse" title="Active" />
                  )}
                  <button
                    type="button"
                    onClick={(e) => toggleChannelMute(sound.id, e)}
                    className={`px-1.5 py-0.5 rounded-md text-[10px] font-semibold transition-colors ${
                      isMuted
                        ? 'bg-rose-500/20 text-rose-400'
                        : isPlaying
                        ? 'bg-[var(--surface)] text-[var(--muted)]'
                        : 'opacity-0 group-hover:opacity-100 text-[var(--muted)]'
                    }`}
                    title={isMuted ? 'Unmute' : 'Mute channel'}
                  >
                    {isMuted ? 'Muted' : 'Mute'}
                  </button>
                </div>
              </div>

              {/* Title & Description */}
              <div className="my-2">
                <div className="font-semibold text-sm truncate">{sound.name}</div>
                <div className="text-[11px] text-[var(--muted)] line-clamp-1">{sound.description}</div>
              </div>

              {/* Volume Slider */}
              <div
                className="mt-auto pt-2 border-t border-[var(--border)] flex items-center gap-2"
                onClick={(e) => e.stopPropagation()}
              >
                <input
                  type="range"
                  min="0"
                  max="1"
                  step="0.01"
                  value={isMuted ? 0 : volume}
                  disabled={!isPlaying}
                  onChange={(e) => handleChannelVolumeChange(sound.id, parseFloat(e.target.value))}
                  className={`w-full h-1 rounded-lg cursor-pointer accent-[var(--accent)] ${
                    isPlaying ? 'opacity-100' : 'opacity-40 cursor-not-allowed'
                  }`}
                />
                <span className="text-[10px] font-mono text-[var(--muted)] w-7 text-right">
                  {isPlaying ? (isMuted ? '0%' : `${Math.round(volume * 100)}%`) : 'Off'}
                </span>
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}
