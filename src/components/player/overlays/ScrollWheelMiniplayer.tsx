'use client';

import React, { useState, useRef, useEffect } from 'react';
import Image from 'next/image';
import { usePlayback } from '@/context/PlaybackContext';
import { MusicNoteIcon } from '@/components/common/MinimalIcons';
import type { TrackInfo } from '@/types/playback';

interface ScrollWheelMiniplayerProps {
  onClose: () => void;
  inDesktop?: boolean;
}

export default function ScrollWheelMiniplayer({ onClose, inDesktop = false }: ScrollWheelMiniplayerProps) {
  const {
    currentTrack,
    isPlaying,
    togglePlay,
    nextTrack,
    previousTrack,
    getQueueSnapshot,
    playQueueIndex,
  } = usePlayback();

  const wheelRef = useRef<HTMLDivElement | null>(null);
  const [rotationDeg, setRotationDeg] = useState(0);
  const [isRotating, setIsRotating] = useState(false);
  const [previewOffset, setPreviewOffset] = useState(0);
  const [queueSnapshot, setQueueSnapshot] = useState<{ tracks: TrackInfo[]; currentIndex: number }>({
    tracks: [],
    currentIndex: 0,
  });

  const lastAngleRef = useRef<number | null>(null);
  const accumDegRef = useRef(0);
  const wheelTimerRef = useRef<number | null>(null);

  const refreshQueue = () => {
    const snap = getQueueSnapshot();
    setQueueSnapshot(snap);
    return snap;
  };

  const commitOffset = (offset: number, snap: { tracks: TrackInfo[]; currentIndex: number }) => {
    if (offset === 0) return;
    if (snap.tracks.length > 1) {
      playQueueIndex(snap.currentIndex + offset);
    } else if (offset > 0) {
      nextTrack();
    } else {
      previousTrack();
    }
  };

  const getAngleFromCenter = (clientX: number, clientY: number) => {
    const el = wheelRef.current;
    if (!el) return 0;
    const rect = el.getBoundingClientRect();
    const cx = rect.left + rect.width / 2;
    const cy = rect.top + rect.height / 2;
    return (Math.atan2(clientY - cy, clientX - cx) * 180) / Math.PI;
  };

  const handleRingPointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    // Ignore center button clicks
    if ((e.target as HTMLElement).closest('[data-wheel-center="true"]')) return;
    e.preventDefault();
    e.currentTarget.setPointerCapture(e.pointerId);
    refreshQueue();
    lastAngleRef.current = getAngleFromCenter(e.clientX, e.clientY);
    accumDegRef.current = 0;
    setPreviewOffset(0);
    setIsRotating(true);
  };

  const handleRingPointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!isRotating || lastAngleRef.current === null) return;
    const angle = getAngleFromCenter(e.clientX, e.clientY);
    let delta = angle - lastAngleRef.current;
    if (delta > 180) delta -= 360;
    if (delta < -180) delta += 360;
    lastAngleRef.current = angle;

    accumDegRef.current += delta;
    setRotationDeg((prev) => prev + delta);

    // Every 32 degrees = 1 song step
    const stepOffset = Math.trunc(accumDegRef.current / 32);
    setPreviewOffset(stepOffset);
  };

  const handleRingPointerUp = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!isRotating) return;
    try {
      e.currentTarget.releasePointerCapture(e.pointerId);
    } catch {}
    const finalOffset = previewOffset;
    const snap = queueSnapshot;
    setIsRotating(false);
    lastAngleRef.current = null;
    accumDegRef.current = 0;
    setPreviewOffset(0);
    commitOffset(finalOffset, snap);
  };

  // Also support mouse wheel scrolling over the arc
  const handleWheel = (e: React.WheelEvent<HTMLDivElement>) => {
    e.preventDefault();
    const snap = refreshQueue();
    const dir = e.deltaY > 0 ? 1 : -1;
    setIsRotating(true);
    setRotationDeg((prev) => prev + dir * 32);
    const nextOffset = previewOffset + dir;
    setPreviewOffset(nextOffset);

    if (wheelTimerRef.current) window.clearTimeout(wheelTimerRef.current);
    wheelTimerRef.current = window.setTimeout(() => {
      setIsRotating(false);
      setPreviewOffset(0);
      commitOffset(nextOffset, snap);
    }, 650);
  };

  useEffect(() => {
    return () => {
      if (wheelTimerRef.current) window.clearTimeout(wheelTimerRef.current);
    };
  }, []);

  // Compute preview track while rotating/scrolling
  let previewTrack: TrackInfo | null = currentTrack;
  let previewLabel = '';
  if (isRotating && previewOffset !== 0) {
    if (queueSnapshot.tracks.length > 0) {
      const len = queueSnapshot.tracks.length;
      const idx = (((queueSnapshot.currentIndex + previewOffset) % len) + len) % len;
      previewTrack = queueSnapshot.tracks[idx];
      previewLabel = `${idx + 1} / ${len}`;
    } else {
      previewLabel = previewOffset > 0 ? `Next (+${previewOffset})` : `Prev (${previewOffset})`;
    }
  }

  return (
    <div
      role="region"
      aria-label="Scroll Wheel Miniplayer"
      data-tauri-drag-region={inDesktop ? true : undefined}
      className={
        inDesktop
          ? 'fixed inset-0 z-[200] flex items-center justify-start pl-2 bg-transparent gap-3 select-none'
          : 'fixed bottom-6 left-4 z-[120] flex items-center gap-3 select-none'
      }
    >
      {/* Rotary Circle Arc Wheel */}
      <div
        ref={wheelRef}
        onPointerDown={handleRingPointerDown}
        onPointerMove={handleRingPointerMove}
        onPointerUp={handleRingPointerUp}
        onPointerCancel={handleRingPointerUp}
        onWheel={handleWheel}
        title="Press center to Play/Pause • Drag ring or scroll to swap songs"
        className="relative w-28 h-28 rounded-full bg-[#121216]/95 backdrop-blur-2xl border border-white/15 shadow-[0_16px_40px_rgba(0,0,0,0.85)] flex items-center justify-center cursor-grab active:cursor-grabbing touch-none"
      >
        {/* Rotating Arc Ring Indicator */}
        <div
          className="absolute inset-1 rounded-full border-2 border-dashed border-white/20 pointer-events-none transition-transform duration-75"
          style={{ transform: `rotate(${rotationDeg}deg)` }}
        >
          <span className="absolute -top-1 left-1/2 -translate-x-1/2 w-2.5 h-2.5 rounded-full bg-[var(--accent)] shadow-[0_0_8px_var(--accent)]" />
        </div>

        {/* Center Play/Pause Disc */}
        <button
          type="button"
          data-wheel-center="true"
          onClick={(e) => {
            e.stopPropagation();
            togglePlay();
          }}
          className="relative w-14 h-14 rounded-full overflow-hidden bg-zinc-900 border-2 border-white/25 flex items-center justify-center shadow-inner hover:scale-105 active:scale-95 transition cursor-pointer z-10"
          title={isPlaying ? 'Pause' : 'Play'}
        >
          {currentTrack?.artworkUrl ? (
            <Image
              src={currentTrack.artworkUrl}
              alt={currentTrack.title}
              fill
              className={`object-cover opacity-75 ${isPlaying ? 'animate-spin' : ''}`}
              style={{ animationDuration: '10s' }}
              unoptimized
            />
          ) : (
            <MusicNoteIcon className="w-5 h-5 text-zinc-400" />
          )}
          <div className="relative z-10 w-7 h-7 rounded-full bg-black/70 flex items-center justify-center text-white">
            {isPlaying ? (
              <svg className="w-3.5 h-3.5 fill-current" viewBox="0 0 24 24">
                <path d="M6 19h4V5H6v14zm8-14v14h4V5h-4z" />
              </svg>
            ) : (
              <svg className="w-3.5 h-3.5 fill-current ml-0.5" viewBox="0 0 24 24">
                <path d="M8 5v14l11-7z" />
              </svg>
            )}
          </div>
        </button>

        {/* Close Button */}
        <button
          type="button"
          data-wheel-center="true"
          onClick={(e) => {
            e.stopPropagation();
            onClose();
          }}
          className="absolute -top-1 -right-1 w-6 h-6 rounded-full bg-[#1a1a20] border border-white/20 text-zinc-300 hover:text-white flex items-center justify-center text-xs cursor-pointer shadow-md z-20"
          title="Close Scroll Wheel Miniplayer"
        >
          ×
        </button>
      </div>

      {/* Selected Song Preview Pill (shows while scrolling/rotating, or subtle current track) */}
      {(isRotating || currentTrack) && (
        <div
          className={`max-w-[220px] px-3 py-2 rounded-2xl backdrop-blur-2xl border shadow-xl transition-all duration-150 ${
            isRotating && previewOffset !== 0
              ? 'bg-black/95 border-[var(--accent)] scale-105'
              : 'bg-[#121216]/85 border-white/10'
          }`}
        >
          <div className="flex items-center gap-2">
            {previewTrack?.artworkUrl && (
              <div className="w-7 h-7 rounded-lg overflow-hidden relative shrink-0 border border-white/10">
                <Image
                  src={previewTrack.artworkUrl}
                  alt={previewTrack.title}
                  fill
                  className="object-cover"
                  unoptimized
                />
              </div>
            )}
            <div className="min-w-0">
              <p className="text-[11px] font-bold text-white truncate">
                {previewTrack ? previewTrack.title : 'No Track'}
              </p>
              <p className="text-[9px] text-zinc-400 truncate">
                {isRotating && previewOffset !== 0
                  ? `Release to play • ${previewLabel}`
                  : previewTrack?.artist || 'Drag ring to swap'}
              </p>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

