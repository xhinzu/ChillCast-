'use client';

import React, { useEffect, useRef, useState } from 'react';
import Image from 'next/image';
import { usePlayback } from '@/context/PlaybackContext';
import { useRoom } from '@/context/RoomContext';
import { useRadio } from '@/context/RadioContext';
import { SavedPlaylistItem, CustomPlaylistTrack } from '@/components/spotify/AddSourceModal';
import { getSavedPlaylists, toggleLikedSong, PLAYLISTS_UPDATED_EVENT } from '@/lib/playlist-storage';
import {
  MusicNoteIcon,
  HeartIcon,
} from '@/components/common/MinimalIcons';
import Popover from '@/components/common/Popover';
import Toast from '@/components/common/Toast';
import AddToPlaylistMenu from './AddToPlaylistMenu';
import { Z_INDEX } from '@/constants/zIndex';

interface SpotifyNowPlayingPanelProps {
  isOpen?: boolean;
  onClose: () => void;
}

function formatDuration(secs: number): string {
  if (isNaN(secs) || secs < 0) return '0:00';
  const m = Math.floor(secs / 60);
  const s = Math.floor(secs % 60);
  return `${m}:${s < 10 ? '0' : ''}${s}`;
}

export default function SpotifyNowPlayingPanel({
  isOpen,
  onClose,
}: SpotifyNowPlayingPanelProps) {
  const {
    currentTrack,
    isPlaying,
    currentTime,
    duration,
    isSpatial8D,
    isMuffled,
    nextTrackInQueue,
    nextTrack,
    upcomingAutoplay,
    upcomingAutoplayQueue,
    skipUpcomingAutoplay,
    removeUpcomingAutoplayItem,
    reorderUpcomingAutoplayItem,
    isAutoplayTrack,
    autoplayReason,
    upcomingSmartPick,
    removeUpcomingSmartPick,
    isSmartPickTrack,
    smartPickReason,
  } = usePlayback();
  const { room, queue: roomQueue, canAdd, addToQueue } = useRoom();
  const { isRadioActive, activeStation, upcomingSchedule, icyMeta, streamStatus, liveNotice } = useRadio();
  const isLiveRadio = isRadioActive && Boolean(activeStation?.isReal);

  const [savedPlaylists, setSavedPlaylists] = useState<SavedPlaylistItem[]>([]);
  const [hasLyrics, setHasLyrics] = useState<boolean>(false);
  const [showPlaylistMenu, setShowPlaylistMenu] = useState<boolean>(false);
  const [toastMessage, setToastMessage] = useState<string | null>(null);
  const playlistButtonRef = useRef<HTMLButtonElement | null>(null);

  // Sync playlists from localStorage
  useEffect(() => {
    const loadPlaylists = () => {
      setSavedPlaylists(getSavedPlaylists());
    };
    loadPlaylists();
    window.addEventListener('storage', loadPlaylists);
    window.addEventListener(PLAYLISTS_UPDATED_EVENT, loadPlaylists);
    return () => {
      window.removeEventListener('storage', loadPlaylists);
      window.removeEventListener(PLAYLISTS_UPDATED_EVENT, loadPlaylists);
    };
  }, []);

  // Derive isLiked directly from currentTrack and savedPlaylists
  const isLiked = Boolean(
    currentTrack &&
      savedPlaylists
        .find((p) => p.id === 'liked-songs')
        ?.tracks?.some((t) => t.id === currentTrack.id)
  );

  // Check lyrics availability for rendering the LyricSpeedSlider
  useEffect(() => {
    if (!currentTrack) return;

    let isMounted = true;
    try {
      const cached = sessionStorage.getItem(`chillify_has_lyrics:${currentTrack.id}`);
      if (cached !== null) {
        queueMicrotask(() => {
          if (isMounted) {
            setHasLyrics(cached === '1');
          }
        });
      }
    } catch {}

    const handleLyricsStatus = (e: Event) => {
      const customEvent = e as CustomEvent<{ trackId: string; hasLyrics: boolean }>;
      if (customEvent.detail && customEvent.detail.trackId === currentTrack.id) {
        setHasLyrics(customEvent.detail.hasLyrics);
      }
    };

    window.addEventListener('chillify_lyrics_status', handleLyricsStatus);

    const durationParam = currentTrack.duration > 0 ? `&duration=${encodeURIComponent(currentTrack.duration)}` : '';
    fetch(`/api/lyrics?id=${encodeURIComponent(currentTrack.id)}&title=${encodeURIComponent(currentTrack.title)}&artist=${encodeURIComponent(currentTrack.artist || '')}${durationParam}`)
      .then((res) => (res.ok ? res.json() : null))
      .then((data) => {
        if (!isMounted) return;
        const exists = !!(data && !data.instrumental && ((data.lines && data.lines.length > 0) || data.plainLyrics));
        setHasLyrics(exists);
        try {
          sessionStorage.setItem(`chillify_has_lyrics:${currentTrack.id}`, exists ? '1' : '0');
        } catch {}
      })
      .catch(() => {});

    return () => {
      isMounted = false;
      window.removeEventListener('chillify_lyrics_status', handleLyricsStatus);
    };
  }, [currentTrack]);

  const handleToggleLike = () => {
    if (!currentTrack) return;
    try {
      const { updated, isLikedNow } = toggleLikedSong({
        id: currentTrack.id,
        title: currentTrack.title,
        artist: currentTrack.artist,
        duration: formatDuration(currentTrack.duration || 180),
        thumbnail: currentTrack.artworkUrl,
      });
      setSavedPlaylists(updated);
      setToastMessage(isLikedNow ? 'Added to Liked Songs' : 'Removed from Liked Songs');
    } catch {
      // ignore
    }
  };

  if (!isOpen) return null;

  return (
    <aside
      className="w-72 xl:w-80 h-full bg-[#121212] border-l border-[#202020] p-4 flex flex-col shrink-0 select-none overflow-hidden animate-in slide-in-from-right duration-200"
      style={{ zIndex: Z_INDEX.nowPlayingPanel }}
    >
      {/* 1. Header with Close Button */}
      <div className="flex items-center justify-between pb-3 border-b border-[#242424] shrink-0">
        <h3 className="text-sm font-bold text-white tracking-tight">Now Playing</h3>
        <button
          type="button"
          onClick={onClose}
          className="w-7 h-7 rounded-full bg-[#1e1e1e] hover:bg-[#2a2a2a] text-[#888888] hover:text-white flex items-center justify-center text-xs transition-colors cursor-pointer"
          title="Close panel"
        >
          ✕
        </button>
      </div>

      {/* 2. Main Content Body */}
      <div className="flex-1 overflow-y-auto py-3 space-y-4 pr-1">
        {isLiveRadio && activeStation ? (
          <>
            <div className="relative aspect-square w-full rounded-2xl overflow-hidden bg-black shadow-2xl border border-[#282828] group">
              {activeStation.favicon ? (
                <Image
                  src={activeStation.favicon}
                  alt={activeStation.name}
                  fill
                  className="object-cover"
                  unoptimized
                />
              ) : (
                <div className="w-full h-full flex items-center justify-center bg-[#181818] text-rose-400">
                  <MusicNoteIcon className="w-12 h-12" />
                </div>
              )}
              <div className="absolute bottom-3 left-3 px-2.5 py-1 rounded-full bg-black/75 backdrop-blur-md border border-white/10 flex items-center gap-1.5 shadow-lg">
                <span className={`w-2 h-2 rounded-full ${streamStatus === 'live' ? 'bg-rose-500 animate-pulse' : streamStatus === 'offline' ? 'bg-zinc-500' : 'bg-amber-400 animate-pulse'}`} />
                <span className="text-[10px] font-bold text-white uppercase tracking-wider">
                  {streamStatus === 'live' ? 'Live' : streamStatus === 'connecting' ? 'Tuning' : streamStatus === 'buffering' ? 'Buffering' : 'Offline'}
                </span>
              </div>
            </div>

            <div className="space-y-1.5 pt-1">
              <h4 className="text-base font-bold text-white truncate" title={icyMeta?.title || activeStation.name}>
                {icyMeta?.title || activeStation.name}
              </h4>
              <p className="text-xs text-[#888888] truncate">
                {icyMeta?.artist || activeStation.name}
              </p>
              <p className="text-[11px] text-[#666666] truncate">
                {activeStation.name}
                {activeStation.countryCode ? ` • ${activeStation.countryCode}` : ''}
                {activeStation.bitrate ? ` • ${activeStation.bitrate} kbps` : ''}
                {activeStation.codec ? ` • ${activeStation.codec}` : ''}
              </p>
              {activeStation.tags && activeStation.tags.length > 0 && (
                <div className="flex flex-wrap gap-1 pt-1">
                  {activeStation.tags.slice(0, 4).map((tag) => (
                    <span
                      key={tag}
                      className="px-1.5 py-0.5 rounded bg-white/5 border border-white/10 text-[10px] text-zinc-400"
                    >
                      {tag}
                    </span>
                  ))}
                </div>
              )}
              {liveNotice && (
                <p className="text-[11px] text-amber-300/90 bg-amber-500/10 border border-amber-500/20 rounded-lg px-2.5 py-1.5 mt-2">
                  {liveNotice}
                </p>
              )}
            </div>
          </>
        ) : !currentTrack ? (
          /* Idle State: ONLY show "No songs playing" without any other text/buttons */
          <div className="h-full flex flex-col items-center justify-center text-center p-6 text-[#888888]">
            <p className="text-sm font-semibold text-[#888888]">No songs playing</p>
          </div>
        ) : (
          /* Active Playing State */
          <>
            {/* Large Artwork */}
            <div className="relative aspect-square w-full rounded-2xl overflow-hidden bg-black shadow-2xl border border-[#282828] group">
              {currentTrack.artworkUrl ? (
                <Image
                  src={currentTrack.artworkUrl}
                  alt={currentTrack.title}
                  fill
                  className="object-cover group-hover:scale-105 transition-transform duration-500"
                  unoptimized
                />
              ) : (
                <div className="w-full h-full flex items-center justify-center bg-[#181818] text-[#555555]">
                  <MusicNoteIcon className="w-12 h-12" />
                </div>
              )}

              {/* Dynamic Equalizer Overlay when playing */}
              {isPlaying && (
                <div className="absolute bottom-3 left-3 px-2.5 py-1 rounded-full bg-black/75 backdrop-blur-md border border-white/10 flex items-center gap-1.5 shadow-lg">
                  <div className="flex items-end gap-0.5 h-3">
                    <span className="w-0.5 bg-white rounded-full animate-bounce h-2" />
                    <span className="w-0.5 bg-white rounded-full animate-bounce h-3 delay-75" />
                    <span className="w-0.5 bg-white rounded-full animate-bounce h-1.5 delay-150" />
                  </div>
                  <span className="text-[10px] font-bold text-white uppercase tracking-wider">
                    Playing
                  </span>
                </div>
              )}
            </div>

            {/* Song Title, Artist, Like Button & Add to Playlist */}
            <div className="flex items-start justify-between gap-3 pt-1">
              <div className="min-w-0 flex-1">
                <h4
                  className="text-base font-bold text-white truncate hover:text-zinc-200 transition-colors cursor-pointer"
                  title={currentTrack.title}
                >
                  {currentTrack.title}
                </h4>
                <p className="text-xs text-[#888888] truncate mt-0.5">
                  {currentTrack.artist || 'Unknown Artist'}
                </p>
                {currentTrack.album && (
                  <p className="text-[11px] text-[#666666] truncate mt-0.5">
                    {currentTrack.album}
                  </p>
                )}
                {isAutoplayTrack && (
                  <div className="flex items-center gap-1.5 mt-1.5">
                    <span className="px-1.5 py-0.5 rounded text-[9px] font-bold uppercase tracking-wider bg-emerald-500/20 text-emerald-400 border border-emerald-500/30">
                      Autoplay
                    </span>
                    <span className="text-[10px] text-zinc-400 truncate">
                      {autoplayReason || 'Similar track'}
                    </span>
                  </div>
                )}
              </div>

              {/* Actions: Like & Add to Playlist */}
              <div className="flex items-center gap-1 shrink-0">
                <button
                  type="button"
                  onClick={handleToggleLike}
                  className={`p-1.5 rounded-full hover:scale-110 transition-transform cursor-pointer ${
                    isLiked ? 'text-white' : 'text-[#666666] hover:text-white'
                  }`}
                  title={isLiked ? 'Remove from Liked Songs' : 'Save to Liked Songs'}
                >
                  <HeartIcon filled={isLiked} className="w-5 h-5" />
                </button>

                <div className="relative">
                  <button
                    ref={playlistButtonRef}
                    type="button"
                    onClick={() => setShowPlaylistMenu(!showPlaylistMenu)}
                    aria-haspopup="menu"
                    aria-expanded={showPlaylistMenu}
                    className="p-1.5 rounded-full text-[#888888] hover:text-white hover:scale-110 transition-transform cursor-pointer font-bold text-sm"
                    title="Add to Playlist"
                  >
                    ＋
                  </button>
                  <Popover
                    triggerRef={playlistButtonRef}
                    isOpen={showPlaylistMenu}
                    onClose={() => setShowPlaylistMenu(false)}
                    placement="top"
                    align="end"
                    ariaLabel="Add to Playlist"
                  >
                    <AddToPlaylistMenu
                      currentTrack={currentTrack}
                      duration={duration}
                      savedPlaylists={savedPlaylists}
                      onClose={() => setShowPlaylistMenu(false)}
                      onAdded={(title) => setToastMessage(`Added to ${title}`)}
                    />
                  </Popover>
                </div>
              </div>
            </div>

            {/* Room Queue Actions (Shown only while in a room) */}
            {room && canAdd && currentTrack && (
              <div className="p-2.5 rounded-xl bg-[#141414] border border-[#242424] space-y-2">
                <div className="flex items-center justify-between text-[11px] text-[#888888]">
                  <span>Room: {room.name}</span>
                  <span className="font-mono text-white">{room.code}</span>
                </div>
                <div className="grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    onClick={async () => {
                      const res = await addToQueue({
                        videoId: currentTrack.id,
                        title: currentTrack.title,
                        artist: currentTrack.artist || 'Unknown Artist',
                        thumbnail: currentTrack.artworkUrl || '',
                        durationSec: Math.round(duration || currentTrack.duration || 0),
                      }, false);
                      if (res.warning) setToastMessage(res.warning);
                      else setToastMessage('Added to room queue');
                    }}
                    className="py-1.5 px-2 rounded-lg bg-[#202020] hover:bg-emerald-500 hover:text-black text-emerald-400 text-xs font-semibold flex items-center justify-center gap-1 transition-colors cursor-pointer border border-emerald-900/40"
                  >
                    <span>＋</span> Room Queue
                  </button>
                  <button
                    type="button"
                    onClick={async () => {
                      const res = await addToQueue({
                        videoId: currentTrack.id,
                        title: currentTrack.title,
                        artist: currentTrack.artist || 'Unknown Artist',
                        thumbnail: currentTrack.artworkUrl || '',
                        durationSec: Math.round(duration || currentTrack.duration || 0),
                      }, true);
                      if (res.warning) setToastMessage(res.warning);
                      else setToastMessage('Set to play next in room');
                    }}
                    className="py-1.5 px-2 rounded-lg bg-[#202020] hover:bg-white hover:text-black text-[#888888] text-xs font-semibold flex items-center justify-center gap-1 transition-colors cursor-pointer border border-[#333333]"
                  >
                    <span>▶</span> Play Next
                  </button>
                </div>
              </div>
            )}

            {/* Playback Badge & Active Effects */}
            <div className="flex items-center gap-2 flex-wrap">
              <span className="px-2 py-0.5 rounded-md text-[10px] font-bold bg-[#1c1c1c] text-[#888888] border border-[#2e2e2e]">
                {currentTrack.source === 'local' ? 'Local File' : 'YouTube Stream'}
              </span>

              {isSpatial8D && (
                <span className="px-2 py-0.5 rounded-md text-[10px] font-bold bg-white/10 text-white border border-white/20 animate-pulse">
                  8D Spatial
                </span>
              )}

              {isMuffled && (
                <span className="px-2 py-0.5 rounded-md text-[10px] font-bold bg-zinc-800 text-zinc-300 border border-zinc-700">
                  Muffled
                </span>
              )}

              {isSmartPickTrack && (
                <span
                  className="px-2 py-0.5 rounded-md text-[10px] font-bold bg-[var(--accent)]/15 text-[var(--accent)] border border-[var(--accent)]/30"
                  title={smartPickReason || 'Selected by Smart Shuffle'}
                >
                  Smart pick{smartPickReason ? `: ${smartPickReason}` : ''}
                </span>
              )}

              {isAutoplayTrack && (
                <span
                  className="px-2 py-0.5 rounded-md text-[10px] font-bold bg-emerald-500/15 text-emerald-300 border border-emerald-500/30"
                  title={autoplayReason || 'Autoplay continuation'}
                >
                  Autoplay{autoplayReason ? `: ${autoplayReason}` : ''}
                </span>
              )}

              {isRadioActive && activeStation && (
                <span className="px-2 py-0.5 rounded-md text-[10px] font-bold bg-red-500/15 text-red-300 border border-red-500/30">
                  On air · {activeStation.name} ({activeStation.band === 'FM' ? `${activeStation.frequency.toFixed(1)} MHz` : `${activeStation.frequency} kHz`})
                </span>
              )}
            </div>

            {/* Progress Bar & Timestamps */}
            <div className="space-y-1 bg-[#181818] p-3 rounded-xl border border-[#242424]">
              <div className="flex items-center justify-between text-[11px] font-mono text-[#888888]">
                <span>{formatDuration(currentTime)}</span>
                <span>{formatDuration(duration)}</span>
              </div>
              <div className="w-full bg-[#2a2a2a] h-1.5 rounded-full overflow-hidden">
                <div
                  className="bg-white h-full rounded-full transition-all duration-150"
                  style={{
                    width: duration > 0 ? `${Math.min(100, (currentTime / duration) * 100)}%` : '0%',
                  }}
                />
              </div>
            </div>

            {/* Next in Queue Section (Shows strictly only 1 next track in queue) */}
            {(() => {
              const roomNext = roomQueue && roomQueue.length > 0
                ? roomQueue.find((q) => q.id !== currentTrack?.id) || roomQueue[0]
                : null;
              const nextTrackItem = roomNext
                ? {
                    id: roomNext.id,
                    title: roomNext.title,
                    artist: roomNext.artist,
                    artworkUrl: roomNext.thumbnail,
                    sourceType: 'Room Queue',
                  }
                : isRadioActive && upcomingSchedule
                ? {
                    id: upcomingSchedule.nextTrack.id,
                    title: upcomingSchedule.nextTrack.title,
                    artist: upcomingSchedule.nextTrack.artist,
                    artworkUrl: upcomingSchedule.nextTrack.artworkUrl,
                    sourceType: 'On air next',
                  }
                : upcomingSmartPick
                ? {
                    id: upcomingSmartPick.track.id,
                    title: upcomingSmartPick.track.title,
                    artist: upcomingSmartPick.track.artist,
                    artworkUrl: upcomingSmartPick.track.artworkUrl,
                    sourceType: 'Smart pick',
                    reason: upcomingSmartPick.reason,
                    onRemove: () => removeUpcomingSmartPick(upcomingSmartPick.track.id),
                  }
                : nextTrackInQueue
                ? {
                    id: nextTrackInQueue.id,
                    title: nextTrackInQueue.title,
                    artist: nextTrackInQueue.artist,
                    artworkUrl: nextTrackInQueue.artworkUrl,
                    sourceType: 'Up Next',
                    reason: '',
                    onRemove: undefined,
                  }
                : upcomingAutoplay
                ? {
                    id: upcomingAutoplay.track.id,
                    title: upcomingAutoplay.track.title,
                    artist: upcomingAutoplay.track.artist,
                    artworkUrl: upcomingAutoplay.track.artworkUrl,
                    sourceType: 'Autoplay',
                    reason: upcomingAutoplay.reason,
                    onRemove: skipUpcomingAutoplay,
                  }
                : null;

              return (
                <div className="p-3 rounded-xl bg-[#18181b] border border-[#282830] space-y-2">
                  <div className="flex items-center justify-between">
                    <span className="text-[10px] font-bold uppercase tracking-wider text-zinc-400">
                      Next in Queue
                    </span>
                    {nextTrackItem && (
                      <span className="text-[9px] font-semibold text-[var(--accent)] px-1.5 py-0.5 rounded bg-[var(--accent)]/10 border border-[var(--accent)]/20">
                        {nextTrackItem.sourceType}
                      </span>
                    )}
                  </div>

                  {nextTrackItem ? (
                    <div className="flex items-center gap-3 pt-0.5">
                      <div className="relative w-10 h-10 rounded-lg overflow-hidden bg-zinc-800 shrink-0 shadow border border-white/10">
                        {nextTrackItem.artworkUrl ? (
                          <Image
                            src={nextTrackItem.artworkUrl}
                            alt={nextTrackItem.title}
                            fill
                            sizes="40px"
                            className="object-cover"
                            unoptimized
                          />
                        ) : (
                          <div className="w-full h-full flex items-center justify-center text-zinc-500">
                            <MusicNoteIcon className="w-4 h-4" />
                          </div>
                        )}
                      </div>
                      <div className="flex-1 min-w-0">
                        <p
                          className="text-xs font-semibold text-white truncate"
                          title={nextTrackItem.title}
                        >
                          {nextTrackItem.title}
                        </p>
                        <p className="text-[10px] text-zinc-400 truncate mt-0.5">
                          {nextTrackItem.artist}
                        </p>
                        {'reason' in nextTrackItem && nextTrackItem.reason && (
                          <p className="text-[10px] text-zinc-500 truncate mt-0.5">
                            {nextTrackItem.reason}
                          </p>
                        )}
                      </div>
                      {'onRemove' in nextTrackItem && typeof nextTrackItem.onRemove === 'function' && (
                        <button
                          type="button"
                          onClick={nextTrackItem.onRemove}
                          className="px-2 py-1 rounded-md bg-white/5 hover:bg-red-500/20 text-[10px] text-zinc-400 hover:text-red-300 transition-colors cursor-pointer shrink-0"
                          title="Skip this suggestion"
                        >
                          Skip
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={nextTrack}
                        className="p-1.5 rounded-lg bg-white/5 hover:bg-white/15 text-zinc-300 hover:text-white transition-colors cursor-pointer shrink-0"
                        title="Play next track now"
                        aria-label="Play next track now"
                      >
                        <svg className="w-3.5 h-3.5 fill-current" viewBox="0 0 24 24">
                          <path d="m6 18 8.5-6L6 6v12zM16 6v12h2V6h-2z" />
                        </svg>
                      </button>
                    </div>
                  ) : (
                    <div className="py-2 text-center text-zinc-500 text-[11px]">
                      Queue is clear
                    </div>
                  )}

                  {!roomNext && upcomingAutoplayQueue && upcomingAutoplayQueue.length > 0 && (
                    <div className="pt-2 mt-2 border-t border-white/[0.06] space-y-1.5">
                      <div className="text-[10px] font-bold uppercase tracking-wider text-zinc-500">
                        Autoplay Queue ({upcomingAutoplayQueue.length})
                      </div>
                      {upcomingAutoplayQueue.map((item, idx) => (
                        <div
                          key={`${item.track.id}-${idx}`}
                          className="flex items-center gap-2 p-1.5 rounded-lg bg-white/[0.03] border border-white/[0.05]"
                        >
                          <div className="flex-1 min-w-0">
                            <div className="flex items-center gap-1.5">
                              <span className="text-[9px] font-semibold text-emerald-300 px-1 py-0.2 rounded bg-emerald-500/15 border border-emerald-500/30 shrink-0">
                                Autoplay
                              </span>
                              <p className="text-[11px] font-medium text-white truncate">{item.track.title}</p>
                            </div>
                            <p className="text-[10px] text-zinc-400 truncate">
                              {item.track.artist} • {item.reason}
                            </p>
                          </div>
                          <div className="flex items-center gap-1 shrink-0">
                            <button
                              type="button"
                              disabled={idx === 0}
                              onClick={() => reorderUpcomingAutoplayItem(idx, idx - 1)}
                              className="px-1.5 py-0.5 rounded bg-white/5 hover:bg-white/15 disabled:opacity-30 text-[10px] text-zinc-300 cursor-pointer"
                              title="Move up"
                              aria-label="Move up"
                            >
                              ↑
                            </button>
                            <button
                              type="button"
                              disabled={idx === upcomingAutoplayQueue.length - 1}
                              onClick={() => reorderUpcomingAutoplayItem(idx, idx + 1)}
                              className="px-1.5 py-0.5 rounded bg-white/5 hover:bg-white/15 disabled:opacity-30 text-[10px] text-zinc-300 cursor-pointer"
                              title="Move down"
                              aria-label="Move down"
                            >
                              ↓
                            </button>
                            <button
                              type="button"
                              onClick={() => removeUpcomingAutoplayItem(item.track.id)}
                              className="px-1.5 py-0.5 rounded bg-white/5 hover:bg-red-500/20 text-[10px] text-zinc-400 hover:text-red-300 cursor-pointer"
                              title="Skip this suggestion"
                            >
                              Skip
                            </button>
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              );
            })()}
          </>
        )}
      </div>

      {/* 3. Footer Branding (only show when playing) */}
      {currentTrack && (
        <div className="pt-3 border-t border-[#242424] text-center text-[10px] text-[#666666] shrink-0">
          ChillCast • Now Playing View
        </div>
      )}

      {/* Confirmation Toast */}
      <Toast
        message={toastMessage}
        onDismiss={() => setToastMessage(null)}
      />
    </aside>
  );
}
