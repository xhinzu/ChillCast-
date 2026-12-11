'use client';

import React, { useEffect, useState } from 'react';
import Image from 'next/image';
import { usePlayback } from '@/context/PlaybackContext';
import { lrclibProvider } from '@/lib/lyrics/providers/lrclib';
import type { LyricsResult } from '@/lib/lyrics/providers/types';
import { useLyricsSync } from '@/hooks/useLyricsSync';
import { MusicNoteIcon } from '@/components/common/MinimalIcons';

interface SubtleLyricsMiniplayerProps {
  onClose: () => void;
  inDesktop?: boolean;
}

export default function SubtleLyricsMiniplayer({ onClose, inDesktop = false }: SubtleLyricsMiniplayerProps) {
  const { currentTrack, isPlaying, togglePlay, nextTrack, previousTrack } = usePlayback();
  const [lyricsResult, setLyricsResult] = useState<LyricsResult | null>(null);

  useEffect(() => {
    if (!currentTrack?.title) {
      queueMicrotask(() => setLyricsResult(null));
      return;
    }
    let cancelled = false;
    lrclibProvider
      .getLyrics({
        id: currentTrack.id,
        title: currentTrack.title,
        artist: currentTrack.artist,
        duration: currentTrack.duration,
      })
      .then((res) => {
        if (!cancelled) setLyricsResult(res);
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, [currentTrack]);

  const lines = lyricsResult?.lines || [];
  const { lineIndex, wordIndex } = useLyricsSync({
    lines,
    offsetSeconds: 0,
  });

  const activeLine = lineIndex >= 0 && lineIndex < lines.length ? lines[lineIndex] : null;
  const nextLine = lineIndex >= 0 && lineIndex + 1 < lines.length ? lines[lineIndex + 1] : null;

  return (
    <div
      role="region"
      aria-label="Subtle Lyrics Miniplayer"
      data-tauri-drag-region={inDesktop ? true : undefined}
      className={
        inDesktop
          ? 'fixed inset-0 z-[200] flex items-center justify-center p-1.5 bg-transparent select-none'
          : 'fixed bottom-8 left-1/2 -translate-x-1/2 z-[120] w-[92vw] max-w-md rounded-2xl bg-black/70 backdrop-blur-xl border border-white/10 shadow-[0_12px_36px_rgba(0,0,0,0.65)] px-4 py-3 text-white select-none'
      }
    >
      <div
        data-tauri-drag-region={inDesktop ? true : undefined}
        className={
          inDesktop
            ? 'w-full rounded-2xl bg-black/80 backdrop-blur-xl border border-white/15 shadow-[0_12px_36px_rgba(0,0,0,0.75)] px-4 py-3 text-white'
            : 'contents'
        }
      >
      {/* Subtle Synced Lyrics */}
      <div className="text-center mb-2.5 min-h-[34px] flex flex-col justify-center">
        {activeLine ? (
          <>
            <p className="text-xs sm:text-sm font-semibold leading-snug">
              {activeLine.words.map((w, idx) => (
                <span
                  key={idx}
                  className={
                    idx === wordIndex
                      ? 'text-white font-extrabold'
                      : idx < wordIndex
                      ? 'text-zinc-200'
                      : 'text-zinc-400'
                  }
                >
                  {w.text}{' '}
                </span>
              ))}
            </p>
            {nextLine && (
              <p className="text-[10px] text-zinc-500 truncate mt-0.5">{nextLine.text}</p>
            )}
          </>
        ) : (
          <p className="text-[11px] text-zinc-400 italic">
            {currentTrack ? 'Listening...' : 'No track playing'}
          </p>
        )}
      </div>

      {/* Minimal Track & Transport Bar */}
      <div className="flex items-center justify-between gap-2 pt-2 border-t border-white/10">
        <div className="flex items-center gap-2 min-w-0 flex-1">
          <div className="w-6 h-6 rounded-md overflow-hidden bg-zinc-800 relative shrink-0 border border-white/10">
            {currentTrack?.artworkUrl ? (
              <Image
                src={currentTrack.artworkUrl}
                alt={currentTrack.title}
                fill
                className="object-cover"
                unoptimized
              />
            ) : (
              <div className="w-full h-full flex items-center justify-center text-zinc-500">
                <MusicNoteIcon className="w-3 h-3" />
              </div>
            )}
          </div>
          <span className="text-[11px] font-medium text-zinc-200 truncate">
            {currentTrack ? `${currentTrack.title} — ${currentTrack.artist}` : 'Idle'}
          </span>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={previousTrack}
            className="text-zinc-400 hover:text-white cursor-pointer"
            title="Previous"
          >
            <svg className="w-3.5 h-3.5 fill-current" viewBox="0 0 24 24">
              <path d="M6 6h2v12H6zm3.5 6 8.5 6V6z" />
            </svg>
          </button>

          <button
            type="button"
            onClick={togglePlay}
            className="w-6 h-6 rounded-full bg-white text-black flex items-center justify-center cursor-pointer"
            title={isPlaying ? 'Pause' : 'Play'}
          >
            {isPlaying ? (
              <svg className="w-3 h-3 fill-current" viewBox="0 0 24 24">
                <path d="M6 19h4V5H6v14zm8-14v14h4V5h-4z" />
              </svg>
            ) : (
              <svg className="w-3 h-3 fill-current ml-0.5" viewBox="0 0 24 24">
                <path d="M8 5v14l11-7z" />
              </svg>
            )}
          </button>

          <button
            type="button"
            onClick={nextTrack}
            className="text-zinc-400 hover:text-white cursor-pointer"
            title="Next"
          >
            <svg className="w-3.5 h-3.5 fill-current" viewBox="0 0 24 24">
              <path d="M6 18l8.5-6L6 6v12zM16 6v12h2V6h-2z" />
            </svg>
          </button>

          <button
            type="button"
            onClick={onClose}
            className="text-zinc-400 hover:text-white text-xs pl-1 cursor-pointer"
            title="Close Subtle Lyrics Miniplayer"
          >
            ×
          </button>
        </div>
      </div>
      </div>
    </div>
  );
}

