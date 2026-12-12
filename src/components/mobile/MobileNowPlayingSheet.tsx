'use client';

import React, { useState, useEffect } from 'react';
import Image from 'next/image';
import { usePlayback } from '@/context/PlaybackContext';
import { HeartIcon, MusicNoteIcon } from '@/components/common/MinimalIcons';
import { getSavedPlaylists, toggleLikedSong } from '@/lib/playlist-storage';
import AddToPlaylistMenu from '@/components/spotify/AddToPlaylistMenu';
import FxMixerPanel from '@/components/audio/FxMixerPanel';

interface MobileNowPlayingSheetProps {
  isOpen: boolean;
  onClose: () => void;
  onOpenLyrics: () => void;
  onOpenAmbience: () => void;
}

function formatTime(secs: number): string {
  if (isNaN(secs) || secs < 0) return '0:00';
  const m = Math.floor(secs / 60);
  const s = Math.floor(secs % 60);
  return `${m}:${s < 10 ? '0' : ''}${s}`;
}

export default function MobileNowPlayingSheet({
  isOpen,
  onClose,
  onOpenLyrics,
  onOpenAmbience,
}: MobileNowPlayingSheetProps) {
  const {
    currentTrack,
    isPlaying,
    currentTime,
    duration,
    togglePlay,
    nextTrack,
    previousTrack,
    seek,
    volume,
    setVolume,
    isShuffle,
    toggleShuffle,
    isRepeat,
    toggleRepeat,
    upcomingAutoplayQueue,
    nextTrackInQueue,
  } = usePlayback();

  const [subPanel, setSubPanel] = useState<'none' | 'queue' | 'fx'>('none');
  const [showAddMenu, setShowAddMenu] = useState(false);
  const [toast, setToast] = useState<string | null>(null);
  const [isLiked, setIsLiked] = useState(false);

  useEffect(() => {
    queueMicrotask(() => {
      if (!currentTrack) {
        setIsLiked(false);
        return;
      }
      const pl = getSavedPlaylists().find((p) => p.id === 'liked-songs');
      setIsLiked(pl?.tracks?.some((t) => t.id === currentTrack.id) || false);
    });
  }, [currentTrack]);

  if (!isOpen) return null;

  const progressPct = duration > 0 ? Math.min(100, (currentTime / duration) * 100) : 0;

  const handleToggleLike = () => {
    if (!currentTrack) return;
    const res = toggleLikedSong({
      id: currentTrack.id,
      title: currentTrack.title,
      artist: currentTrack.artist || 'Unknown Artist',
      duration: formatTime(duration),
      thumbnail: currentTrack.artworkUrl,
    });
    setIsLiked(res.isLikedNow);
  };

  return (
    <div
      className="md:hidden fixed inset-0 z-[100] flex flex-col bg-[var(--bg-base)] text-[var(--text)] overflow-hidden animate-in slide-in-from-bottom duration-200"
      style={{
        backgroundImage:
          'radial-gradient(circle at 50% 18%, color-mix(in srgb, var(--accent) 22%, transparent), transparent 65%)',
      }}
    >
      {/* Top Grabber & Header */}
      <div className="flex items-center justify-between px-5 pt-4 pb-2 shrink-0">
        <button
          type="button"
          onClick={onClose}
          className="w-9 h-9 rounded-full bg-[var(--surface-2)] border border-[var(--border)] flex items-center justify-center text-[var(--text)] cursor-pointer"
          aria-label="Close Now Playing"
        >
          <svg className="w-4 h-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5">
            <path d="m6 9 6 6 6-6" />
          </svg>
        </button>

        <div className="w-10 h-1 rounded-full bg-[var(--border)]" />

        <div className="relative">
          <button
            type="button"
            onClick={() => setShowAddMenu((s) => !s)}
            className="w-9 h-9 rounded-full bg-[var(--surface-2)] border border-[var(--border)] flex items-center justify-center text-[var(--text)] cursor-pointer"
            aria-label="Add to Playlist"
          >
            <svg className="w-4 h-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2">
              <path d="M12 5v14M5 12h14" />
            </svg>
          </button>
          {showAddMenu && currentTrack && (
            <div className="absolute right-0 top-11 z-50">
              <AddToPlaylistMenu
                currentTrack={currentTrack}
                duration={duration}
                savedPlaylists={getSavedPlaylists()}
                onClose={() => setShowAddMenu(false)}
                onAdded={(name) => {
                  setToast(`Added to ${name}`);
                  setTimeout(() => setToast(null), 2500);
                }}
              />
            </div>
          )}
        </div>
      </div>

      {/* Main Content Area: Artwork OR Queue OR FX */}
      {subPanel === 'queue' ? (
        <div className="flex-1 overflow-y-auto px-5 py-3 space-y-4">
          <div className="flex items-center justify-between">
            <h3 className="text-lg font-bold tracking-tight">Playing Next</h3>
            <button
              type="button"
              onClick={() => setSubPanel('none')}
              className="text-xs font-semibold text-[var(--accent)] cursor-pointer"
            >
              Done
            </button>
          </div>

          {nextTrackInQueue && (
            <div className="space-y-1.5">
              <p className="text-[11px] font-semibold uppercase tracking-wider text-[var(--muted)]">
                Up Next in Playlist
              </p>
              <div className="flex items-center gap-3 p-2.5 rounded-xl bg-[var(--surface)] border border-[var(--border)]">
                <div className="w-11 h-11 rounded-lg overflow-hidden bg-[var(--surface-2)] relative shrink-0">
                  {nextTrackInQueue.artworkUrl ? (
                    <Image src={nextTrackInQueue.artworkUrl} alt={nextTrackInQueue.title} fill className="object-cover" unoptimized />
                  ) : (
                    <div className="w-full h-full flex items-center justify-center text-[var(--muted)]">
                      <MusicNoteIcon className="w-4 h-4" />
                    </div>
                  )}
                </div>
                <div className="min-w-0 flex-1">
                  <p className="text-sm font-semibold truncate">{nextTrackInQueue.title}</p>
                  <p className="text-xs text-[var(--muted)] truncate">{nextTrackInQueue.artist}</p>
                </div>
              </div>
            </div>
          )}

          {upcomingAutoplayQueue.length > 0 && (
            <div className="space-y-2">
              <p className="text-[11px] font-semibold uppercase tracking-wider text-[var(--muted)]">
                Autoplay Suggestions
              </p>
              {upcomingAutoplayQueue.map((item, idx) => (
                <div
                  key={`${item.track.id}-${idx}`}
                  className="flex items-center gap-3 p-2.5 rounded-xl bg-[var(--surface)] border border-[var(--border)]"
                >
                  <div className="w-10 h-10 rounded-lg overflow-hidden bg-[var(--surface-2)] relative shrink-0">
                    {item.track.artworkUrl ? (
                      <Image src={item.track.artworkUrl} alt={item.track.title} fill className="object-cover" unoptimized />
                    ) : (
                      <div className="w-full h-full flex items-center justify-center text-[var(--muted)]">
                        <MusicNoteIcon className="w-4 h-4" />
                      </div>
                    )}
                  </div>
                  <div className="min-w-0 flex-1">
                    <p className="text-sm font-semibold truncate">{item.track.title}</p>
                    <p className="text-xs text-[var(--muted)] truncate">{item.track.artist}</p>
                  </div>
                </div>
              ))}
            </div>
          )}

          {!nextTrackInQueue && upcomingAutoplayQueue.length === 0 && (
            <p className="text-sm text-[var(--muted)] text-center py-12">
              Queue is empty. Play a playlist or enable Autoplay.
            </p>
          )}
        </div>
      ) : subPanel === 'fx' ? (
        <div className="flex-1 overflow-y-auto px-4 py-2 space-y-3">
          <div className="flex items-center justify-between px-1">
            <h3 className="text-lg font-bold tracking-tight">Audio FX &amp; Equalizer</h3>
            <button
              type="button"
              onClick={() => setSubPanel('none')}
              className="text-xs font-semibold text-[var(--accent)] cursor-pointer"
            >
              Done
            </button>
          </div>
          <FxMixerPanel isOpen={true} isLargeModal={true} onClose={() => setSubPanel('none')} />
        </div>
      ) : (
        /* Artwork Hero */
        <div className="flex-1 flex flex-col items-center justify-center px-7 py-2 min-h-0">
          <div
            className={`w-full max-w-[290px] aspect-square rounded-3xl overflow-hidden bg-[var(--surface-2)] border border-[var(--border)] relative shadow-2xl transition-transform duration-300 ${
              isPlaying ? 'scale-100' : 'scale-[0.92]'
            }`}
          >
            {currentTrack?.artworkUrl ? (
              <Image
                src={currentTrack.artworkUrl}
                alt={currentTrack.title}
                fill
                className="object-cover"
                unoptimized
              />
            ) : (
              <div className="w-full h-full flex items-center justify-center text-[var(--muted)]">
                <MusicNoteIcon className="w-16 h-16" />
              </div>
            )}
          </div>
        </div>
      )}

      {/* Track Metadata + Controls */}
      <div className="px-7 pb-[calc(1.5rem+env(safe-area-inset-bottom))] space-y-5 shrink-0">
        {/* Title, Artist, Like */}
        <div className="flex items-center justify-between gap-3">
          <div className="min-w-0 flex-1">
            <h2 className="text-xl font-bold tracking-tight truncate">
              {currentTrack ? currentTrack.title : 'Not Playing'}
            </h2>
            <p className="text-sm text-[var(--muted)] truncate mt-0.5">
              {currentTrack ? currentTrack.artist : 'Choose a song to listen'}
            </p>
          </div>
          <button
            type="button"
            onClick={handleToggleLike}
            disabled={!currentTrack}
            className={`w-10 h-10 rounded-full bg-[var(--surface-2)] border border-[var(--border)] flex items-center justify-center transition cursor-pointer disabled:opacity-40 ${
              isLiked ? 'text-[var(--accent)]' : 'text-[var(--muted)]'
            }`}
            aria-label={isLiked ? 'Remove from Liked Songs' : 'Like Song'}
          >
            <HeartIcon filled={isLiked} className="w-5 h-5" />
          </button>
        </div>

        {/* Scrubbable Progress Bar */}
        <div className="space-y-1.5">
          <div
            onClick={(e) => {
              if (!duration) return;
              const rect = e.currentTarget.getBoundingClientRect();
              const pct = Math.max(0, Math.min(1, (e.clientX - rect.left) / rect.width));
              seek(pct * duration);
            }}
            className="w-full h-2 rounded-full bg-[var(--surface-2)] overflow-hidden cursor-pointer"
          >
            <div
              className="h-full rounded-full bg-[var(--text)] transition-all duration-150"
              style={{ width: `${progressPct}%` }}
            />
          </div>
          <div className="flex justify-between text-[11px] font-mono text-[var(--muted)]">
            <span>{formatTime(currentTime)}</span>
            <span>-{formatTime(Math.max(0, duration - currentTime))}</span>
          </div>
        </div>

        {/* Apple Music Transport */}
        <div className="flex items-center justify-between">
          <button
            type="button"
            onClick={toggleShuffle}
            className={`p-2 rounded-full cursor-pointer transition ${
              isShuffle ? 'text-[var(--accent)]' : 'text-[var(--muted)]'
            }`}
            aria-label="Toggle Shuffle"
          >
            <svg className="w-5 h-5 fill-current" viewBox="0 0 24 24">
              <path d="M10.59 9.17 5.41 4 4 5.41l5.17 5.17 1.42-1.41zM14.5 4l2.04 2.04L4 18.59 5.41 20 17.96 7.46 20 9.5V4h-5.5zm.33 9.41-1.41 1.41 3.13 3.13L14.5 20H20v-5.5l-2.04 2.04-3.13-3.13z" />
            </svg>
          </button>

          <button
            type="button"
            onClick={previousTrack}
            className="p-2 text-[var(--text)] active:scale-90 transition cursor-pointer"
            aria-label="Previous Track"
          >
            <svg className="w-8 h-8 fill-current" viewBox="0 0 24 24">
              <path d="M6 6h2v12H6zm3.5 6 8.5 6V6z" />
            </svg>
          </button>

          <button
            type="button"
            onClick={togglePlay}
            className="w-16 h-16 rounded-full bg-[var(--text)] text-[var(--bg-base)] flex items-center justify-center shadow-xl active:scale-95 transition cursor-pointer"
            aria-label={isPlaying ? 'Pause' : 'Play'}
          >
            {isPlaying ? (
              <svg className="w-7 h-7 fill-current" viewBox="0 0 24 24">
                <path d="M6 19h4V5H6v14zm8-14v14h4V5h-4z" />
              </svg>
            ) : (
              <svg className="w-7 h-7 fill-current ml-0.5" viewBox="0 0 24 24">
                <path d="M8 5v14l11-7z" />
              </svg>
            )}
          </button>

          <button
            type="button"
            onClick={nextTrack}
            className="p-2 text-[var(--text)] active:scale-90 transition cursor-pointer"
            aria-label="Next Track"
          >
            <svg className="w-8 h-8 fill-current" viewBox="0 0 24 24">
              <path d="M6 18l8.5-6L6 6v12zM16 6v12h2V6h-2z" />
            </svg>
          </button>

          <button
            type="button"
            onClick={toggleRepeat}
            className={`p-2 rounded-full cursor-pointer transition ${
              isRepeat ? 'text-[var(--accent)]' : 'text-[var(--muted)]'
            }`}
            aria-label="Toggle Repeat"
          >
            <svg className="w-5 h-5 fill-current" viewBox="0 0 24 24">
              <path d="M7 7h10v3l4-4-4-4v3H5v6h2V7zm10 10H7v-3l-4 4 4 4v-3h12v-6h-2v4z" />
            </svg>
          </button>
        </div>

        {/* Volume Slider */}
        <div className="flex items-center gap-3">
          <svg className="w-4 h-4 text-[var(--muted)] shrink-0" viewBox="0 0 24 24" fill="currentColor">
            <path d="M3 9v6h4l5 5V4L7 9H3z" />
          </svg>
          <input
            type="range"
            min={0}
            max={1}
            step={0.01}
            value={volume}
            onChange={(e) => setVolume(Number(e.target.value))}
            className="flex-1 accent-[var(--text)] h-1.5"
            aria-label="Volume"
          />
          <svg className="w-4 h-4 text-[var(--muted)] shrink-0" viewBox="0 0 24 24" fill="currentColor">
            <path d="M3 9v6h4l5 5V4L7 9H3zm13.5 3c0-1.77-1.02-3.29-2.5-4.03v8.05c1.48-.73 2.5-2.25 2.5-4.02zM14 3.23v2.06c2.89.86 5 3.54 5 6.71s-2.11 5.85-5 6.71v2.06c4.01-.91 7-4.49 7-8.77s-2.99-7.86-7-8.77z" />
          </svg>
        </div>

        {/* Bottom Action Pills (Lyrics / FX / Queue / Ambience) */}
        <div className="grid grid-cols-4 gap-2 pt-1">
          <button
            type="button"
            onClick={() => {
              onClose();
              onOpenLyrics();
            }}
            className="py-2 rounded-xl bg-[var(--surface)] border border-[var(--border)] text-[11px] font-semibold text-[var(--text)] flex flex-col items-center gap-1 cursor-pointer"
          >
            <svg className="w-4 h-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
              <path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z" />
            </svg>
            <span>Lyrics</span>
          </button>

          <button
            type="button"
            onClick={() => setSubPanel((p) => (p === 'fx' ? 'none' : 'fx'))}
            className={`py-2 rounded-xl border text-[11px] font-semibold flex flex-col items-center gap-1 cursor-pointer ${
              subPanel === 'fx'
                ? 'bg-[var(--accent)] text-[var(--accent-contrast)] border-transparent'
                : 'bg-[var(--surface)] border-[var(--border)] text-[var(--text)]'
            }`}
          >
            <svg className="w-4 h-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
              <path d="M4 21v-7M4 10V3M12 21v-9M12 8V3M20 21v-5M20 12V3M1 14h6M9 8h6M17 16h6" />
            </svg>
            <span>FX</span>
          </button>

          <button
            type="button"
            onClick={() => setSubPanel((p) => (p === 'queue' ? 'none' : 'queue'))}
            className={`py-2 rounded-xl border text-[11px] font-semibold flex flex-col items-center gap-1 cursor-pointer ${
              subPanel === 'queue'
                ? 'bg-[var(--accent)] text-[var(--accent-contrast)] border-transparent'
                : 'bg-[var(--surface)] border-[var(--border)] text-[var(--text)]'
            }`}
          >
            <svg className="w-4 h-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
              <path d="M8 6h13M8 12h13M8 18h13M3 6h.01M3 12h.01M3 18h.01" />
            </svg>
            <span>Queue</span>
          </button>

          <button
            type="button"
            onClick={() => {
              onClose();
              onOpenAmbience();
            }}
            className="py-2 rounded-xl bg-[var(--surface)] border border-[var(--border)] text-[11px] font-semibold text-[var(--text)] flex flex-col items-center gap-1 cursor-pointer"
          >
            <svg className="w-4 h-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
              <path d="M12 3v18M8 7v10M16 7v10M4 11v2M20 11v2" />
            </svg>
            <span>Ambience</span>
          </button>
        </div>
      </div>

      {toast && (
        <div className="fixed top-16 left-1/2 -translate-x-1/2 px-4 py-2 rounded-full bg-[var(--surface-2)] border border-[var(--border)] text-xs font-semibold shadow-xl">
          {toast}
        </div>
      )}
    </div>
  );
}
