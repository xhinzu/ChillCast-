'use client';

import React, { useState } from 'react';
import Image from 'next/image';
import { usePlayback } from '@/context/PlaybackContext';
import { HeartIcon, MusicNoteIcon } from '@/components/common/MinimalIcons';

interface DynamicIslandMiniplayerProps {
  onClose: () => void;
  isLiked: boolean;
  onToggleLike: () => void;
  inDesktop?: boolean;
}

function formatTime(secs: number): string {
  if (isNaN(secs) || secs < 0) return '0:00';
  const m = Math.floor(secs / 60);
  const s = Math.floor(secs % 60);
  return `${m}:${s < 10 ? '0' : ''}${s}`;
}

export default function DynamicIslandMiniplayer({
  onClose,
  isLiked,
  onToggleLike,
  inDesktop = false,
}: DynamicIslandMiniplayerProps) {
  const {
    currentTrack,
    isPlaying,
    currentTime,
    duration,
    togglePlay,
    nextTrack,
    previousTrack,
    seek,
  } = usePlayback();

  const [expanded, setExpanded] = useState(false);
  const progressPct = duration > 0 ? Math.min(100, (currentTime / duration) * 100) : 0;

  return (
    <div
      data-tauri-drag-region={inDesktop ? true : undefined}
      className={
        inDesktop
          ? 'fixed inset-0 z-[200] flex items-start justify-center pt-1 bg-transparent'
          : 'contents'
      }
    >
      <div
        role="region"
        aria-label="Dynamic Island Miniplayer"
        onMouseEnter={() => setExpanded(true)}
        onMouseLeave={() => setExpanded(false)}
        className={`${
          inDesktop ? 'relative' : 'fixed top-2.5 left-1/2 -translate-x-1/2 z-[120]'
        } bg-black/95 backdrop-blur-2xl border border-white/15 shadow-[0_14px_45px_rgba(0,0,0,0.9)] text-white select-none transition-all duration-300 ease-out overflow-hidden ${
          expanded
            ? 'w-[340px] sm:w-[390px] rounded-[26px] p-3.5'
            : 'w-[220px] sm:w-[250px] rounded-full px-3 py-1.5 cursor-pointer'
        }`}
        onClick={() => {
          if (!expanded) setExpanded(true);
        }}
      >
      {!expanded ? (
        /* Compact Notch Pill */
        <div className="flex items-center justify-between gap-2.5">
          <div className="w-6 h-6 rounded-full overflow-hidden bg-zinc-800 relative shrink-0 border border-white/10">
            {currentTrack?.artworkUrl ? (
              <Image
                src={currentTrack.artworkUrl}
                alt={currentTrack.title}
                fill
                className="object-cover"
                unoptimized
              />
            ) : (
              <div className="w-full h-full flex items-center justify-center text-zinc-400">
                <MusicNoteIcon className="w-3 h-3" />
              </div>
            )}
          </div>

          <span className="text-[11px] font-semibold truncate flex-1 text-zinc-100">
            {currentTrack ? currentTrack.title : 'Nothing Playing'}
          </span>

          {/* Live 3-bar equalizer */}
          <div className="flex items-end gap-[2px] h-3 shrink-0 pr-0.5">
            <span
              className={`w-[2px] rounded-full bg-[var(--accent)] ${
                isPlaying ? 'h-3 animate-pulse' : 'h-1 opacity-40'
              }`}
            />
            <span
              className={`w-[2px] rounded-full bg-[var(--accent)] ${
                isPlaying ? 'h-2 animate-pulse' : 'h-1 opacity-40'
              }`}
              style={{ animationDelay: '150ms' }}
            />
            <span
              className={`w-[2px] rounded-full bg-[var(--accent)] ${
                isPlaying ? 'h-2.5 animate-pulse' : 'h-1 opacity-40'
              }`}
              style={{ animationDelay: '300ms' }}
            />
          </div>
        </div>
      ) : (
        /* Expanded MacBook Dynamic Island */
        <div className="flex flex-col gap-2.5 animate-in fade-in duration-150">
          <div className="flex items-center gap-3">
            <div className="w-11 h-11 rounded-xl overflow-hidden bg-zinc-800 relative shrink-0 border border-white/10 shadow-md">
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
                  <MusicNoteIcon className="w-5 h-5" />
                </div>
              )}
            </div>

            <div className="min-w-0 flex-1">
              <p className="text-xs font-bold text-white truncate">
                {currentTrack ? currentTrack.title : 'No Track Playing'}
              </p>
              <p className="text-[10px] text-zinc-400 truncate">
                {currentTrack ? currentTrack.artist : 'Select a song to play'}
              </p>
            </div>

            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                onToggleLike();
              }}
              className={`p-1.5 rounded-full transition cursor-pointer ${
                isLiked ? 'text-[var(--accent)]' : 'text-zinc-400 hover:text-white'
              }`}
              title={isLiked ? 'Unlike' : 'Like'}
            >
              <HeartIcon filled={isLiked} className="w-3.5 h-3.5" />
            </button>

            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                onClose();
              }}
              className="p-1 rounded-full text-zinc-400 hover:text-white hover:bg-white/10 transition cursor-pointer"
              title="Close Dynamic Island"
            >
              <svg className="w-3.5 h-3.5 fill-current" viewBox="0 0 24 24">
                <path d="M19 6.41 17.59 5 12 10.59 6.41 5 5 6.41 10.59 12 5 17.59 6.41 19 12 13.41 17.59 19 19 17.59 13.41 12z" />
              </svg>
            </button>
          </div>

          {/* Interactive Progress Bar */}
          <div className="space-y-1">
            <div
              onClick={(e) => {
                if (!duration) return;
                const rect = e.currentTarget.getBoundingClientRect();
                const pct = Math.max(0, Math.min(1, (e.clientX - rect.left) / rect.width));
                seek(pct * duration);
              }}
              className="w-full h-1.5 bg-white/15 rounded-full overflow-hidden cursor-pointer"
            >
              <div
                className="h-full bg-white rounded-full transition-all duration-150"
                style={{ width: `${progressPct}%` }}
              />
            </div>
            <div className="flex justify-between text-[9px] text-zinc-400 font-mono">
              <span>{formatTime(currentTime)}</span>
              <span>{formatTime(duration)}</span>
            </div>
          </div>

          {/* Transport Controls */}
          <div className="flex items-center justify-center gap-5">
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                previousTrack();
              }}
              className="text-zinc-300 hover:text-white transition cursor-pointer"
              title="Previous"
            >
              <svg className="w-4 h-4 fill-current" viewBox="0 0 24 24">
                <path d="M6 6h2v12H6zm3.5 6 8.5 6V6z" />
              </svg>
            </button>

            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                togglePlay();
              }}
              className="w-8 h-8 rounded-full bg-white text-black flex items-center justify-center hover:scale-105 active:scale-95 transition cursor-pointer"
              title={isPlaying ? 'Pause' : 'Play'}
            >
              {isPlaying ? (
                <svg className="w-3.5 h-3.5 fill-current" viewBox="0 0 24 24">
                  <path d="M6 19h4V5H6v14zm8-14v14h4V5h-4z" />
                </svg>
              ) : (
                <svg className="w-3.5 h-3.5 fill-current ml-0.5" viewBox="0 0 24 24">
                  <path d="M8 5v14l11-7z" />
                </svg>
              )}
            </button>

            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                nextTrack();
              }}
              className="text-zinc-300 hover:text-white transition cursor-pointer"
              title="Next"
            >
              <svg className="w-4 h-4 fill-current" viewBox="0 0 24 24">
                <path d="M6 18l8.5-6L6 6v12zM16 6v12h2V6h-2z" />
              </svg>
            </button>
          </div>
        </div>
      )}
      </div>
    </div>
  );
}

