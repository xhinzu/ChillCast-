'use client';

import React, { useEffect, useRef, useState } from 'react';
import Image from 'next/image';
import { usePlayback } from '@/context/PlaybackContext';
import { useAmbient } from '@/context/AmbientContext';
import { useRoom } from '@/context/RoomContext';
import { useRadio } from '@/context/RadioContext';
import { SavedPlaylistItem, CustomPlaylistTrack } from './AddSourceModal';
import { getSavedPlaylists, toggleLikedSong, PLAYLISTS_UPDATED_EVENT } from '@/lib/playlist-storage';
import Popover from '@/components/common/Popover';
import Toast from '@/components/common/Toast';
import AddToPlaylistMenu from './AddToPlaylistMenu';
import FxMixerPanel from '@/components/audio/FxMixerPanel';
import { useSettings } from '@/lib/settings/useSettings';
import { Z_INDEX } from '@/constants/zIndex';
import {
  HeartIcon,
  MusicNoteIcon,
  HeadphonesIcon,
} from '@/components/common/MinimalIcons';

interface SpotifyBottomPlayerProps {
  showVideo: boolean;
  setShowVideo: (show: boolean) => void;
  activeView: string;
  setActiveView: (view: string) => void;
  onToggleNowPlaying?: () => void;
  isNowPlayingOpen?: boolean;
  onToggleMiniplayer?: () => void;
  isMiniplayerOpen?: boolean;
}

export default function SpotifyBottomPlayer({
  showVideo,
  setShowVideo,
  activeView,
  setActiveView,
  onToggleNowPlaying,
  isNowPlayingOpen,
  onToggleMiniplayer,
  isMiniplayerOpen,
}: SpotifyBottomPlayerProps) {
  const {
    currentTrack,
    isPlaying,
    currentTime,
    duration,
    volume,
    isMuted,
    activeAdapterType,
    isSpatial8D,
    isMuffled,
    isReverb,
    isChorus,
    isNoiseGate,
    togglePlay,
    seek,
    setVolume,
    toggleMute,
    nextTrack,
    previousTrack,
    toggleSpatial8D,
    toggleMuffled,
    toggleReverb,
    toggleChorus,
    toggleNoiseGate,
    isShuffle,
    shuffleMode,
    setShuffleMode,
    isRepeat,
    toggleShuffle,
    toggleRepeat,
  } = usePlayback();

  const { activeCount } = useAmbient();
  const roomContext = useRoom();
  const { isRadioActive, activeStation, scanNext, icyMeta, streamStatus, toggleLiveMuteOrPause } = useRadio();
  const isLiveRadio = isRadioActive && Boolean(activeStation?.isReal);

  const isInConnectedRoom = Boolean(roomContext?.room && roomContext?.roomStatus === 'connected');
  const effectiveIsPlaying = isInConnectedRoom
    ? roomContext.room?.state?.status === 'playing'
    : isLiveRadio
      ? !isMuted && (streamStatus === 'live' || streamStatus === 'buffering' || streamStatus === 'connecting')
      : isPlaying;

  const handleTogglePlay = () => {
    if (isInConnectedRoom) {
      if (roomContext.canControl) {
        if (effectiveIsPlaying) {
          roomContext.pauseRoom();
        } else {
          roomContext.playRoom();
        }
      }
      return;
    }
    if (isLiveRadio) {
      toggleLiveMuteOrPause();
      return;
    }
    if (isRadioActive) {
      toggleMute();
      return;
    }
    togglePlay();
  };

  const handleSeek = (targetSec: number) => {
    if (isRadioActive) return;
    if (isInConnectedRoom) {
      if (roomContext.canControl) {
        roomContext.seekRoom(targetSec * 1000);
      }
      return;
    }
    seek(targetSec);
  };

  const handleNextTrack = () => {
    if (isInConnectedRoom) {
      if (roomContext.canControl) {
        roomContext.skipRoomTrack();
      }
      return;
    }
    if (isLiveRadio) return;
    if (isRadioActive && !settings.radio.allowSkipping) {
      scanNext(1);
      return;
    }
    nextTrack();
  };

  const handlePrevTrack = () => {
    if (isLiveRadio) return;
    if (isRadioActive && !settings.radio.allowSkipping) {
      scanNext(-1);
      return;
    }
    previousTrack();
  };

  const { settings } = useSettings();
  // Scrubber dragging state
  const [isScrubbing, setIsScrubbing] = useState<boolean>(false);
  const [scrubTime, setScrubTime] = useState<number>(0);
  const [showFxMenu, setShowFxMenu] = useState<boolean>(false);
  const [showLargeMixer, setShowLargeMixer] = useState<boolean>(false);
  const [showShuffleMenu, setShowShuffleMenu] = useState<boolean>(false);
  const [showMobileSheet, setShowMobileSheet] = useState<boolean>(false);
  const fxButtonRef = useRef<HTMLButtonElement | null>(null);
  const shuffleButtonRef = useRef<HTMLButtonElement | null>(null);
  const hasActiveFx = isSpatial8D || isMuffled || isReverb || isChorus || isNoiseGate || settings.audio.eq.enabled;

  // Playlists state for adding current track
  const [savedPlaylists, setSavedPlaylists] = useState<SavedPlaylistItem[]>([]);
  const [showPlaylistMenu, setShowPlaylistMenu] = useState<boolean>(false);
  const playlistButtonRef = useRef<HTMLButtonElement | null>(null);
  const [toastMessage, setToastMessage] = useState<string | null>(null);

  // Derive isLiked directly from currentTrack and savedPlaylists
  const isLiked = Boolean(
    currentTrack &&
      savedPlaylists
        .find((p) => p.id === 'liked-songs')
        ?.tracks?.some((t) => t.id === currentTrack.id)
  );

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

  const formatTime = (secs: number) => {
    if (isNaN(secs) || secs < 0) return '0:00';
    const m = Math.floor(secs / 60);
    const s = Math.floor(secs % 60);
    return `${m}:${s < 10 ? '0' : ''}${s}`;
  };

  const handleToggleLike = () => {
    if (!currentTrack) return;
    try {
      const { updated, isLikedNow } = toggleLikedSong({
        id: currentTrack.id,
        title: currentTrack.title,
        artist: currentTrack.artist,
        duration: formatTime(duration),
        thumbnail: currentTrack.artworkUrl,
      });
      setSavedPlaylists(updated);
      setToastMessage(isLikedNow ? 'Added to Liked Songs' : 'Removed from Liked Songs');
    } catch {}
  };

  const displayTime = isScrubbing ? scrubTime : currentTime;
  const progressPercent = duration > 0 ? Math.min(100, (displayTime / duration) * 100) : 0;
  const volumePercent = isMuted ? 0 : volume * 100;

  return (
    <footer
      className="w-full bg-transparent shrink-0 z-40 select-none"
      style={{ zIndex: Z_INDEX.playerBar }}
    >

      {/* ─────────────────────────────── MOBILE MINI-PLAYER (Floating above tab bar when song played) ─────────────────────────────── */}
      <div
        className={`md:hidden fixed bottom-[calc(58px+env(safe-area-inset-bottom))] inset-x-2 z-40 bg-[#161616]/95 backdrop-blur-xl border border-[#2c2c2c] rounded-xl shadow-2xl overflow-hidden transition-all duration-300 ease-out ${
          currentTrack
            ? 'translate-y-0 opacity-100 pointer-events-auto'
            : 'translate-y-16 opacity-0 pointer-events-none'
        }`}
      >
        {/* Thin progress bar across the top */}
        <div className="w-full h-[2.5px] bg-[#282828]">
          <div
            className="h-full bg-[#1d90f5] transition-none"
            style={{ width: `${progressPercent}%` }}
          />
        </div>

        {/* Single compact row — tap track info to expand full mobile player & FX sheet */}
        <div className="flex items-center gap-2 px-2.5 h-[58px]">
          <button
            type="button"
            onClick={() => setShowMobileSheet(true)}
            className="flex items-center gap-2.5 min-w-0 flex-1 text-left cursor-pointer"
            aria-label="Open full player and FX controls"
          >
            {/* Album Art */}
            <div className="relative w-[40px] h-[40px] rounded-lg overflow-hidden bg-[#242424] shrink-0 shadow-md">
              {isLiveRadio && activeStation && (
                <div className="absolute inset-0 z-10 bg-[#242424]">
                  {activeStation.favicon ? <Image src={activeStation.favicon} alt={activeStation.name} fill sizes="40px" className="object-cover" unoptimized /> : <div className="w-full h-full bg-gradient-to-tr from-zinc-800 to-zinc-900 flex items-center justify-center text-rose-400"><MusicNoteIcon className="w-5 h-5" /></div>}
                </div>
              )}
              {currentTrack?.artworkUrl ? (
                <Image
                  src={currentTrack.artworkUrl}
                  alt={currentTrack.title}
                  fill
                  sizes="40px"
                  className="object-cover"
                  unoptimized
                />
              ) : (
                <div className="w-full h-full bg-gradient-to-tr from-zinc-800 to-zinc-900 flex items-center justify-center text-zinc-500">
                  <MusicNoteIcon className="w-5 h-5" />
                </div>
              )}
            </div>

            {/* Title + Artist */}
            <div className="flex flex-col justify-center min-w-0 flex-1">
              <p className="text-[13px] font-bold text-white truncate leading-tight">
                {isLiveRadio && <span className="inline-block mr-1 px-1 py-0.5 rounded bg-rose-500/20 text-rose-400 text-[9px] font-bold uppercase tracking-wider">Live</span>}
                {isLiveRadio && activeStation ? (icyMeta?.title || activeStation.name) : (currentTrack?.title || 'Playing Track')}
              </p>
              <p className="text-[11px] text-[#888888] truncate leading-tight mt-0.5">
                {isLiveRadio && activeStation ? (icyMeta?.artist ? `${icyMeta.artist} • ${activeStation.name}` : `${activeStation.name}${activeStation.countryCode ? ` (${activeStation.countryCode})` : ''}`) : (currentTrack?.artist || 'Unknown Artist')}
              </p>
            </div>
          </button>

          {/* Mobile FX Pill Button */}
          <button
            type="button"
            onClick={() => setShowMobileSheet(true)}
            className={`px-2 py-1 rounded-md border text-[10px] font-bold font-mono tracking-wider shrink-0 flex items-center gap-1 transition-colors cursor-pointer ${
              hasActiveFx
                ? 'bg-white/15 text-white border-white/30'
                : 'bg-[#1f1f24] text-[#999999] border-[#2e2e36]'
            }`}
            title="Audio FX (8D, Muffled, Reverb...)"
          >
            <span>FX</span>
            {hasActiveFx && <span className="w-1.5 h-1.5 rounded-full bg-[var(--accent)] animate-pulse" />}
          </button>

          {/* Like */}
          <button
            type="button"
            onClick={handleToggleLike}
            className={`p-1.5 shrink-0 transition-colors cursor-pointer ${isLiked ? 'text-white' : 'text-[#888888]'}`}
            title={isLiked ? 'Unlike' : 'Like'}
          >
            <HeartIcon filled={isLiked} className="w-5 h-5" />
          </button>

          {/* Play / Pause */}
          <button
            type="button"
            onClick={handleTogglePlay}
            className="w-[34px] h-[34px] shrink-0 rounded-full bg-white text-black flex items-center justify-center active:scale-95 transition-transform shadow cursor-pointer"
            title={effectiveIsPlaying ? 'Pause' : 'Play'}
          >
            {effectiveIsPlaying ? (
              <svg className="w-[17px] h-[17px] fill-current" viewBox="0 0 24 24"><path d="M6 19h4V5H6v14zm8-14v14h4V5h-4z" /></svg>
            ) : (
              <svg className="w-[17px] h-[17px] fill-current ml-0.5" viewBox="0 0 24 24"><path d="M8 5v14l11-7z" /></svg>
            )}
          </button>

          {/* Next */}
          <button
            type="button"
            onClick={handleNextTrack}
            disabled={isLiveRadio}
            className="p-1.5 shrink-0 text-[#b3b3b3] active:text-white transition-colors cursor-pointer"
            title="Next"
          >
            <svg className="w-[19px] h-[19px] fill-current" viewBox="0 0 24 24"><path d="m6 18 8.5-6L6 6v12zM16 6v12h2V6h-2z" /></svg>
          </button>
        </div>
      </div>

      {/* ─────────────────────────────── MOBILE EXPANDED NOW PLAYING & FX SHEET ─────────────────────────────── */}
      {showMobileSheet && currentTrack && (
        <div className="md:hidden fixed inset-0 z-[90] bg-gradient-to-b from-[#1a1a20] via-[#101013] to-black flex flex-col px-5 pt-[max(1rem,env(safe-area-inset-top))] pb-[max(1.25rem,env(safe-area-inset-bottom))] overflow-y-auto animate-in slide-in-from-bottom duration-200">
          {/* Header */}
          <div className="flex items-center justify-between py-2 shrink-0">
            <button
              type="button"
              onClick={() => setShowMobileSheet(false)}
              className="w-9 h-9 rounded-full bg-white/10 text-white flex items-center justify-center cursor-pointer"
              aria-label="Minimize player"
            >
              <svg className="w-5 h-5 fill-none stroke-current" strokeWidth="2.2" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" d="M19 9l-7 7-7-7" />
              </svg>
            </button>
            <span className="text-[11px] font-bold uppercase tracking-widest text-zinc-400">
              Now Playing
            </span>
            {activeAdapterType === 'youtube' ? (
              <button
                type="button"
                onClick={() => {
                  setShowVideo(!showVideo);
                  setShowMobileSheet(false);
                }}
                className={`px-2.5 py-1 rounded-full text-[11px] font-semibold border cursor-pointer ${
                  showVideo ? 'bg-white text-black border-white' : 'bg-white/10 text-zinc-200 border-white/15'
                }`}
              >
                {showVideo ? 'Hide Video' : 'Video'}
              </button>
            ) : (
              <div className="w-9" />
            )}
          </div>

          {/* Large Artwork */}
          <div className="my-4 flex items-center justify-center shrink-0">
            <div className="relative w-64 h-64 max-w-[72vw] max-h-[72vw] rounded-2xl overflow-hidden bg-[#1e1e24] shadow-2xl border border-white/10">
              {currentTrack.artworkUrl ? (
                <Image
                  src={currentTrack.artworkUrl}
                  alt={currentTrack.title}
                  fill
                  sizes="260px"
                  className="object-cover"
                  unoptimized
                />
              ) : (
                <div className="w-full h-full flex items-center justify-center text-zinc-600">
                  <MusicNoteIcon className="w-16 h-16" />
                </div>
              )}
            </div>
          </div>

          {/* Title, Artist & Like */}
          <div className="flex items-center justify-between gap-3 mb-4 shrink-0">
            <div className="min-w-0 flex-1">
              <h2 className="text-lg font-bold text-white truncate">{currentTrack.title}</h2>
              <p className="text-sm text-zinc-400 truncate">{currentTrack.artist}</p>
            </div>
            <button
              type="button"
              onClick={handleToggleLike}
              className={`p-2 shrink-0 cursor-pointer ${isLiked ? 'text-white' : 'text-zinc-400'}`}
              aria-label={isLiked ? 'Unlike' : 'Like'}
            >
              <HeartIcon filled={isLiked} className="w-6 h-6" />
            </button>
          </div>

          {/* Touch-friendly Scrubber */}
          <div className="mb-4 shrink-0">
            <div className="relative w-full h-7 flex items-center">
              <div className="w-full h-1.5 bg-[#33333a] rounded-full overflow-hidden">
                <div
                  className="h-full bg-white rounded-full"
                  style={{ width: `${progressPercent}%` }}
                />
              </div>
              <input
                type="range"
                min="0"
                max={duration > 0 ? duration : 100}
                step="0.1"
                value={displayTime}
                onPointerDown={() => {
                  setIsScrubbing(true);
                  setScrubTime(currentTime);
                }}
                onChange={(e) => setScrubTime(parseFloat(e.target.value))}
                onPointerUp={(e) => {
                  const targetSec = parseFloat((e.target as HTMLInputElement).value);
                  handleSeek(targetSec);
                  setIsScrubbing(false);
                }}
                className="absolute inset-0 w-full h-full opacity-0 cursor-pointer"
              />
            </div>
            <div className="flex justify-between text-[11px] font-mono text-zinc-400 mt-0.5">
              <span>{formatTime(displayTime)}</span>
              <span>{formatTime(duration)}</span>
            </div>
          </div>

          {/* Full Transport Controls */}
          <div className="flex items-center justify-between px-2 mb-6 shrink-0">
            <button
              type="button"
              onClick={toggleShuffle}
              className={`p-2 cursor-pointer ${isShuffle ? 'text-[#1d90f5]' : 'text-zinc-400'}`}
              aria-label="Shuffle"
            >
              <svg className="w-5 h-5 fill-current" viewBox="0 0 24 24">
                <path d="M10.59 9.17L5.41 4 4 5.41l5.17 5.17 1.42-1.41zM14.5 4l2.04 2.04L4 18.59 5.41 20 17.96 7.46 20 9.5V4h-5.5zm.33 9.41l-1.41 1.41 3.13 3.13L14.5 20H20v-5.5l-2.04 2.04-3.13-3.13z" />
              </svg>
            </button>

            <button
              type="button"
              onClick={handlePrevTrack}
              className="p-2 text-white cursor-pointer"
              aria-label="Previous"
            >
              <svg className="w-7 h-7 fill-current" viewBox="0 0 24 24">
                <path d="M6 6h2v12H6zm3.5 6 8.5 6V6z" />
              </svg>
            </button>

            <button
              type="button"
              onClick={handleTogglePlay}
              className="w-14 h-14 rounded-full bg-white text-black flex items-center justify-center shadow-xl active:scale-95 transition-transform cursor-pointer"
              aria-label={effectiveIsPlaying ? 'Pause' : 'Play'}
            >
              {effectiveIsPlaying ? (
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
              onClick={handleNextTrack}
            disabled={isLiveRadio}
              className="p-2 text-white cursor-pointer"
              aria-label="Next"
            >
              <svg className="w-7 h-7 fill-current" viewBox="0 0 24 24">
                <path d="m6 18 8.5-6L6 6v12zM16 6v12h2V6h-2z" />
              </svg>
            </button>

            <button
              type="button"
              onClick={toggleRepeat}
              className={`p-2 cursor-pointer ${isRepeat ? 'text-[#1d90f5]' : 'text-zinc-400'}`}
              aria-label="Repeat"
            >
              <svg className="w-5 h-5 fill-current" viewBox="0 0 24 24">
                <path d="M7 7h10v3l4-4-4-4v3H5v6h2V7zm10 10H7v-3l-4 4 4 4v-3h12v-6h-2v4z" />
              </svg>
            </button>
          </div>

          {/* Mobile Audio FX Section */}
          <div className="bg-[#16161c] border border-[#282832] rounded-2xl p-3.5 space-y-2.5 mb-4 shrink-0">
            <div className="flex items-center justify-between">
              <span className="text-[11px] font-bold uppercase tracking-wider text-zinc-400">
                Audio FX (Web Audio DSP)
              </span>
              <span className="text-[10px] text-zinc-500">Tap to toggle</span>
            </div>
            <div className="grid grid-cols-2 gap-2">
              {[
                { label: '8D Spatial', active: isSpatial8D, toggle: toggleSpatial8D },
                { label: 'Muffled', active: isMuffled, toggle: toggleMuffled },
                { label: 'Reverb', active: isReverb, toggle: toggleReverb },
                { label: 'Chorus', active: isChorus, toggle: toggleChorus },
                { label: 'Noise Gate', active: isNoiseGate, toggle: toggleNoiseGate },
              ].map((fx) => (
                <button
                  key={fx.label}
                  type="button"
                  onClick={() => fx.toggle()}
                  className={`flex items-center justify-between px-3 py-2.5 rounded-xl border text-xs font-semibold transition-all cursor-pointer ${
                    fx.active
                      ? 'bg-white/15 border-white/35 text-white shadow-sm'
                      : 'bg-[#1c1c24] border-[#282834] text-zinc-400'
                  }`}
                >
                  <span>{fx.label}</span>
                  <span
                    className={`w-2 h-2 rounded-full ${
                      fx.active ? 'bg-[var(--accent)]' : 'bg-zinc-600'
                    }`}
                  />
                </button>
              ))}
            </div>
          </div>

          {/* Quick View Shortcuts */}
          <div className="grid grid-cols-2 gap-2 shrink-0">
            <button
              type="button"
              onClick={() => {
                setActiveView('lyrics');
                setShowMobileSheet(false);
              }}
              className="py-2.5 rounded-xl bg-white/10 text-white text-xs font-semibold border border-white/10 cursor-pointer"
            >
              Open Lyrics
            </button>
            <button
              type="button"
              onClick={() => {
                setActiveView('ambience');
                setShowMobileSheet(false);
              }}
              className="py-2.5 rounded-xl bg-white/10 text-white text-xs font-semibold border border-white/10 cursor-pointer"
            >
              Ambient Mixer
            </button>
          </div>
        </div>
      )}

      {/* ─────────────────────────────── DESKTOP PLAYER (hidden below md, appears when song played) ─────────────────────────────── */}
      <div
        className={`hidden md:flex w-full px-6 items-center justify-between bg-black/95 backdrop-blur-xl border-[#242424] transition-all duration-300 ease-in-out ${
          currentTrack
            ? 'h-20 opacity-100 translate-y-0 border-t pointer-events-auto'
            : 'h-0 opacity-0 overflow-hidden border-t-0 py-0 pointer-events-none'
        }`}
      >
      {/* 1. Left: Track Info & Artwork */}
      {isRadioActive && activeStation && (
        <div className="hidden lg:flex items-center gap-1.5 px-2 py-0.5 rounded-full bg-red-500/15 border border-red-500/30 text-[10px] font-bold text-red-300 mr-2 shrink-0">
          <span className="w-1.5 h-1.5 rounded-full bg-red-400 animate-pulse" />
          <span className="truncate max-w-[140px]">
            On air · {activeStation.name} ({activeStation.band === 'FM' ? activeStation.frequency.toFixed(1) : activeStation.frequency})
          </span>
        </div>
      )}
      <div className="flex items-center gap-3 w-1/4 min-w-[160px] sm:min-w-[200px]">
        {/* Track Artwork */}
        <div className="relative w-14 h-14 rounded-md overflow-hidden bg-[#282828] shrink-0 shadow-md">
          {isLiveRadio && activeStation && (
            <div className="absolute inset-0 z-10 bg-[#282828]">
              {activeStation.favicon ? <Image src={activeStation.favicon} alt={activeStation.name} fill sizes="56px" className="object-cover" unoptimized /> : <div className="w-full h-full bg-gradient-to-tr from-zinc-800 to-zinc-900 flex items-center justify-center text-rose-400"><MusicNoteIcon className="w-6 h-6" /></div>}
            </div>
          )}
          {currentTrack?.artworkUrl ? (
            <Image
              src={currentTrack.artworkUrl}
              alt={currentTrack.title}
              fill
              sizes="56px"
              className="object-cover"
              unoptimized
            />
          ) : (
            <div className="w-full h-full bg-gradient-to-tr from-zinc-800 to-zinc-900 flex items-center justify-center text-zinc-500">
              <MusicNoteIcon className="w-6 h-6" />
            </div>
          )}
        </div>

        {/* Title & Artist */}
        <div className="flex flex-col justify-center min-w-0 flex-1">
          <p
            className="text-xs sm:text-sm font-semibold text-white truncate hover:underline cursor-pointer"
            title={currentTrack?.title || 'No Track Selected'}
          >
            {isLiveRadio && <span className="inline-block mr-1.5 px-1.5 py-0.5 rounded bg-rose-500/20 text-rose-400 border border-rose-500/30 text-[9px] font-bold uppercase tracking-wider">Live</span>}
            {isLiveRadio && activeStation ? (icyMeta?.title || activeStation.name) : (currentTrack?.title || 'ChillCast • Ready')}
          </p>
          <p
            className="text-[11px] text-[#888888] truncate hover:underline hover:text-white cursor-pointer transition-colors"
            title={currentTrack?.artist || 'Ready'}
          >
            {isLiveRadio && activeStation ? (icyMeta?.artist ? `${icyMeta.artist} • ${activeStation.name}` : `${activeStation.name}${activeStation.countryCode ? ` (${activeStation.countryCode})` : ''}${activeStation.bitrate ? ` • ${activeStation.bitrate} kbps` : ''}`) : (currentTrack?.artist || 'Select a playlist or track')}
          </p>
        </div>

        {/* Heart / Like Button */}
        <button
          type="button"
          onClick={handleToggleLike}
          className={`p-1 transition-colors cursor-pointer ${
            isLiked ? 'text-white' : 'text-[#888888] hover:text-white'
          }`}
          title={isLiked ? 'Remove from Liked Songs' : 'Save to Liked Songs'}
        >
          <HeartIcon filled={isLiked} className="w-5 h-5" />
        </button>

        {/* ＋ Add currently playing track to a Custom Playlist */}
        {currentTrack && (
          <div className="relative">
            <button
              ref={playlistButtonRef}
              type="button"
              onClick={() => setShowPlaylistMenu(!showPlaylistMenu)}
              aria-haspopup="menu"
              aria-expanded={showPlaylistMenu}
              className="p-1 text-[#888888] hover:text-white transition-colors cursor-pointer text-sm font-bold"
              title="Add current track to Custom Playlist"
            >
              ＋
            </button>
            <Popover
              triggerRef={playlistButtonRef}
              isOpen={showPlaylistMenu}
              onClose={() => setShowPlaylistMenu(false)}
              placement="top"
              align="start"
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
        )}

        {/* Video Popover Button for YouTube */}
        {activeAdapterType === 'youtube' && (
          <button
            type="button"
            onClick={() => setShowVideo(!showVideo)}
            className={`p-1.5 rounded-lg border text-xs transition-colors cursor-pointer ${
              showVideo
                ? 'bg-white text-black border-white'
                : 'bg-[#181818] border-[#2e2e2e] text-[#888888] hover:text-white'
            }`}
            title={showVideo ? 'Hide Video Screen' : 'Show Video Screen'}
          >
            <svg className="w-3.5 h-3.5 fill-current" viewBox="0 0 24 24">
              <path d="M21 3H3c-1.1 0-2 .9-2 2v12c0 1.1.9 2 2 2h5v2h8v-2h5c1.1 0 2-.9 2-2V5c0-1.1-.9-2-2-2zm0 14H3V5h18v12z" />
            </svg>
          </button>
        )}
      </div>

      {/* 2. Center: Controls & Scrubber */}
      <div className="flex flex-col items-center justify-center max-w-xl w-2/4 px-2">
        {/* Top Controls Row */}
        <div className="flex items-center gap-3 sm:gap-5 mb-1.5">
          {/* Shuffle + Mode Selector */}
          <div className="relative hidden sm:flex items-center gap-0.5">
            <button
              ref={shuffleButtonRef}
              type="button"
              onClick={toggleShuffle}
              onContextMenu={(e) => {
                e.preventDefault();
                setShowShuffleMenu((v) => !v);
              }}
              className={`flex items-center gap-1 transition-colors cursor-pointer px-1 py-0.5 rounded ${
                isShuffle
                  ? shuffleMode === 'smart'
                    ? 'text-[var(--accent)] font-bold'
                    : 'text-[#1d90f5] font-bold'
                  : 'text-[#888888] hover:text-white'
              }`}
              title={
                isShuffle
                  ? `${shuffleMode === 'smart' ? 'Smart Shuffle' : 'Normal Shuffle'} is ON (Click to turn OFF)`
                  : `Enable ${shuffleMode === 'smart' ? 'Smart' : 'Normal'} Shuffle`
              }
            >
              <svg className="w-4 h-4 fill-current" viewBox="0 0 24 24" xmlns="http://www.w3.org/2000/svg">
                <path d="M10.59 9.17L5.41 4 4 5.41l5.17 5.17 1.42-1.41zM14.5 4l2.04 2.04L4 18.59 5.41 20 17.96 7.46 20 9.5V4h-5.5zm.33 9.41l-1.41 1.41 3.13 3.13L14.5 20H20v-5.5l-2.04 2.04-3.13-3.13z" />
              </svg>
              {isShuffle && shuffleMode === 'smart' && (
                <span className="text-[9px] font-bold uppercase tracking-wider px-1 rounded bg-[var(--accent)]/15 text-[var(--accent)] border border-[var(--accent)]/30">
                  Smart
                </span>
              )}
            </button>
            <button
              type="button"
              onClick={() => setShowShuffleMenu((v) => !v)}
              className="text-[#777777] hover:text-white p-0.5 rounded cursor-pointer"
              title="Choose Shuffle Mode"
              aria-label="Choose Shuffle Mode"
            >
              <svg className="w-3 h-3 fill-current" viewBox="0 0 20 20">
                <path d="M5.5 7.5 10 12l4.5-4.5H5.5z" />
              </svg>
            </button>

            <Popover
              triggerRef={shuffleButtonRef}
              isOpen={showShuffleMenu}
              onClose={() => setShowShuffleMenu(false)}
              placement="top"
              align="center"
              ariaLabel="Shuffle Mode"
            >
              <div className="w-56 p-2 bg-[#16161a] border border-[#2c2c36] rounded-xl shadow-2xl text-xs space-y-1">
                <div className="px-2 py-1 text-[10px] font-bold uppercase tracking-wider text-zinc-400">
                  Shuffle Mode
                </div>
                <button
                  type="button"
                  onClick={() => {
                    setShuffleMode('smart');
                    if (!isShuffle) toggleShuffle();
                    setShowShuffleMenu(false);
                  }}
                  className={`w-full text-left px-2.5 py-2 rounded-lg transition-colors cursor-pointer ${
                    shuffleMode === 'smart'
                      ? 'bg-[var(--accent)]/15 text-white border border-[var(--accent)]/40'
                      : 'text-zinc-300 hover:bg-white/5 border border-transparent'
                  }`}
                >
                  <div className="font-semibold flex items-center justify-between">
                    <span>Smart Shuffle</span>
                    {shuffleMode === 'smart' && <span className="text-[10px] text-[var(--accent)]">Active</span>}
                  </div>
                  <div className="text-[10px] text-zinc-400 mt-0.5">
                    Mixes in familiar favorites and related picks
                  </div>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setShuffleMode('normal');
                    if (!isShuffle) toggleShuffle();
                    setShowShuffleMenu(false);
                  }}
                  className={`w-full text-left px-2.5 py-2 rounded-lg transition-colors cursor-pointer ${
                    shuffleMode === 'normal'
                      ? 'bg-white/10 text-white border border-white/25'
                      : 'text-zinc-300 hover:bg-white/5 border border-transparent'
                  }`}
                >
                  <div className="font-semibold flex items-center justify-between">
                    <span>Normal Shuffle</span>
                    {shuffleMode === 'normal' && <span className="text-[10px] text-zinc-200">Active</span>}
                  </div>
                  <div className="text-[10px] text-zinc-400 mt-0.5">
                    Pure random order within current playlist
                  </div>
                </button>
              </div>
            </Popover>
          </div>

          {/* Previous Track */}
          <button
            type="button"
            onClick={handlePrevTrack}
            disabled={isLiveRadio}
            className="text-[#b3b3b3] hover:text-white transition-colors cursor-pointer"
            title="Previous"
          >
            <svg className="w-5 h-5 fill-current" viewBox="0 0 24 24" xmlns="http://www.w3.org/2000/svg">
              <path d="M6 6h2v12H6zm3.5 6 8.5 6V6z" />
            </svg>
          </button>

          {/* Rewind 5s */}
          <button
            type="button"
            onClick={() => handleSeek(Math.max(0, currentTime - 5))}
            className="text-[#888888] hover:text-white transition-colors cursor-pointer text-xs font-mono font-bold hidden sm:block px-1"
            title="Rewind 5s"
          >
            -5s
          </button>

          {/* Play / Pause - Authentic Circular Button */}
          <button
            type="button"
            onClick={handleTogglePlay}
            className="w-8 h-8 rounded-full bg-white text-black flex items-center justify-center hover:scale-105 active:scale-95 transition-transform shadow cursor-pointer"
            title={effectiveIsPlaying ? 'Pause (Space)' : 'Play (Space)'}
          >
            {effectiveIsPlaying ? (
              <svg className="w-4 h-4 fill-current" viewBox="0 0 24 24" xmlns="http://www.w3.org/2000/svg">
                <path d="M6 19h4V5H6v14zm8-14v14h4V5h-4z" />
              </svg>
            ) : (
              <svg className="w-4 h-4 fill-current ml-0.5" viewBox="0 0 24 24" xmlns="http://www.w3.org/2000/svg">
                <path d="M8 5v14l11-7z" />
              </svg>
            )}
          </button>

          {/* Forward 5s */}
          <button
            type="button"
            onClick={() => handleSeek(Math.min(duration, currentTime + 5))}
            className="text-[#888888] hover:text-white transition-colors cursor-pointer text-xs font-mono font-bold hidden sm:block px-1"
            title="Forward 5s"
          >
            +5s
          </button>

          {/* Next Track */}
          <button
            type="button"
            onClick={handleNextTrack}
            disabled={isLiveRadio}
            className="text-[#b3b3b3] hover:text-white transition-colors cursor-pointer"
            title="Next"
          >
            <svg className="w-5 h-5 fill-current" viewBox="0 0 24 24" xmlns="http://www.w3.org/2000/svg">
              <path d="m6 18 8.5-6L6 6v12zM16 6v12h2V6h-2z" />
            </svg>
          </button>

          {/* Repeat */}
          <button
            type="button"
            onClick={toggleRepeat}
            className={`transition-colors cursor-pointer hidden sm:block ${
              isRepeat ? 'text-[#1d90f5]' : 'text-[#b3b3b3] hover:text-white'
            }`}
            title={isRepeat ? 'Repeat is ON (Click to turn OFF)' : 'Enable Repeat'}
          >
            <svg className="w-4 h-4 fill-current" viewBox="0 0 24 24" xmlns="http://www.w3.org/2000/svg">
              <path d="M7 7h10v3l4-4-4-4v3H5v6h2V7zm10 10H7v-3l-4 4 4 4v-3h12v-6h-2v4z" />
            </svg>
          </button>
        </div>

        {/* Scrubber Timeline */}
        {isLiveRadio && activeStation && (
          <div className="w-full flex items-center gap-2 text-[11px] font-mono text-[#b3b3b3]">
            <span className="w-9 text-right text-rose-400 font-bold">LIVE</span>
            <div className="relative flex-1 flex items-center h-3">
              <div className="w-full h-1 bg-[#4d4d4d] rounded-full overflow-hidden">
                <div className={`h-full w-full ${effectiveIsPlaying ? 'bg-rose-500/80' : 'bg-zinc-500'}`} />
              </div>
            </div>
            <span className="w-14 text-right truncate text-[10px]">
              {activeStation.bitrate ? `${activeStation.bitrate}k` : activeStation.codec || 'LIVE'}
            </span>
          </div>
        )}
        <div className={`w-full flex items-center gap-2 text-[11px] font-mono text-[#b3b3b3] ${isLiveRadio ? 'hidden' : ''}`}>
          <span className="w-9 text-right">{formatTime(displayTime)}</span>

          {/* Spotify Blue Range Scrubber */}
          <div className="relative flex-1 flex items-center group h-3 cursor-pointer">
            <div className="w-full h-1 group-hover:h-1.5 bg-[#4d4d4d] rounded-full overflow-hidden transition-all">
              <div
                className="h-full bg-white group-hover:bg-[#1d90f5] transition-colors"
                style={{ width: `${progressPercent}%` }}
              />
            </div>
            <input
              type="range"
              min="0"
              max={duration > 0 ? duration : 100}
              step="0.1"
              value={displayTime}
              onPointerDown={() => {
                setIsScrubbing(true);
                setScrubTime(currentTime);
              }}
              onChange={(e) => {
                setScrubTime(parseFloat(e.target.value));
              }}
              onPointerUp={(e) => {
                const targetSec = parseFloat((e.target as HTMLInputElement).value);
                handleSeek(targetSec);
                setIsScrubbing(false);
              }}
              className="absolute inset-0 w-full h-full opacity-0 cursor-pointer"
            />
          </div>

          <span className="w-9">{formatTime(duration)}</span>
        </div>
      </div>

      {/* 3. Right: FX Effects Popover, Miniplayer, Mixer shortcut, Now Playing, Volume */}
      <div className="flex items-center justify-end gap-2.5 w-1/3 min-w-[200px] sm:min-w-[260px]">
        {/* FX Audio Effects Popover Button */}
        <div className="relative">
          <button
            ref={fxButtonRef}
            type="button"
            onClick={() => setShowFxMenu(!showFxMenu)}
            aria-haspopup="true"
            aria-expanded={showFxMenu}
            className={`flex items-center gap-1.5 px-2.5 py-1 rounded-lg border text-xs font-bold font-mono tracking-wider transition-all cursor-pointer select-none ${
              hasActiveFx
                ? 'bg-white/15 text-white border-white/30 shadow-sm ring-1 ring-white/20'
                : 'text-[#888888] hover:text-white hover:bg-white/10 border-[#2a2a2a]'
            }`}
            title="Audio DSP Effects, Equalizer, Master & Profiles"
          >
            <span>FX</span>
            {hasActiveFx && (
              <span className="w-1.5 h-1.5 rounded-full bg-[var(--accent)] animate-pulse" />
            )}
          </button>

          <Popover
            triggerRef={fxButtonRef}
            isOpen={showFxMenu}
            onClose={() => setShowFxMenu(false)}
            placement="top"
            align="end"
            ariaLabel="Audio Effects Menu"
          >
            <FxMixerPanel
              isOpen={showFxMenu}
              onOpenLargeModal={() => {
                setShowFxMenu(false);
                setShowLargeMixer(true);
              }}
            />
          </Popover>

          {showLargeMixer && (
            <div
              className="fixed inset-0 z-[1000] flex items-center justify-center bg-black/75 backdrop-blur-sm p-4"
              role="dialog"
              aria-modal="true"
              aria-label="Audio Effects and Equalizer Mixer"
              onClick={(e) => {
                if (e.target === e.currentTarget) setShowLargeMixer(false);
              }}
            >
              <FxMixerPanel
                isOpen={showLargeMixer}
                isLargeModal
                onClose={() => setShowLargeMixer(false)}
              />
            </div>
          )}
        </div>

        {/* Miniplayer Option Button (Near FX Button) */}
        <button
          type="button"
          onClick={() => {
            if (onToggleMiniplayer) {
              onToggleMiniplayer();
            } else {
              window.dispatchEvent(new CustomEvent('myujiku_toggle_miniplayer'));
            }
          }}
          className={`p-1.5 rounded-lg border text-xs transition-colors cursor-pointer ${
            isMiniplayerOpen
              ? 'bg-white text-black border-white'
              : 'bg-[#181818] border-[#2e2e2e] text-[#888888] hover:text-white hover:bg-white/10'
          }`}
          title="Open Miniplayer"
          aria-label="Open Miniplayer"
        >
          <svg className="w-4 h-4 fill-current" viewBox="0 0 24 24">
            <path d="M19 11h-8v6h8v-6zm4 8V4.98C23 3.88 22.1 3 21 3H3c-1.1 0-2 .88-2 1.98V19c0 1.1.9 2 2 2h18c1.1 0 2-.9 2-2zm-2 .02H3V4.97h18v14.05z" />
          </svg>
        </button>

        {/* Ambient Mixer Shortcut Button */}
        <button
          type="button"
          onClick={() => setActiveView(activeView === 'ambience' || activeView === 'mixer' ? 'home' : 'ambience')}
          className={`relative p-1.5 rounded-full transition-colors cursor-pointer ${
            activeView === 'ambience' || activeView === 'mixer'
              ? 'text-[#1d90f5] bg-white/10'
              : 'text-[#b3b3b3] hover:text-white'
          }`}
          title="Ambient Sound Mixer"
        >
          <svg className="w-5 h-5 fill-current" viewBox="0 0 24 24" xmlns="http://www.w3.org/2000/svg">
            <path d="M3 5.75A.75.75 0 0 1 3.75 5h16.5a.75.75 0 0 1 0 1.5H3.75A.75.75 0 0 1 3 5.75zm0 6.25a.75.75 0 0 1 .75-.75h16.5a.75.75 0 0 1 0 1.5H3.75A.75.75 0 0 1 3 12zm0 6.25a.75.75 0 0 1 .75-.75h16.5a.75.75 0 0 1 0 1.5H3.75a.75.75 0 0 1-.75-.75z" />
          </svg>
          {activeCount > 0 && (
            <span className="absolute top-1 right-1 w-2 h-2 rounded-full bg-[#1d90f5] shadow-sm shadow-[#1d90f5]" />
          )}
        </button>

        {/* Now Playing View Toggle Button */}
        {onToggleNowPlaying && (
          <button
            type="button"
            onClick={onToggleNowPlaying}
            className={`p-1.5 rounded-full transition-colors cursor-pointer hidden md:flex ${
              isNowPlayingOpen ? 'text-[#1d90f5] bg-white/10' : 'text-[#b3b3b3] hover:text-white'
            }`}
            title="Now Playing View (Toggle Right Panel)"
          >
            <svg className="w-5 h-5 fill-current" viewBox="0 0 24 24">
              <path d="M19 3H5c-1.1 0-2 .9-2 2v14c0 1.1.9 2 2 2h14c1.1 0 2-.9 2-2V5c0-1.1-.9-2-2-2zm-5 14H5V5h9v12zm5 0h-3V5h3v12z" />
            </svg>
          </button>
        )}

        {/* Volume Mute & Slider */}
        <div className="flex items-center gap-2 group">
          <button
            type="button"
            onClick={toggleMute}
            className="text-[#b3b3b3] hover:text-white transition-colors cursor-pointer"
            title={isMuted ? 'Unmute' : 'Mute'}
          >
            {isMuted || volume === 0 ? (
              <svg className="w-5 h-5 fill-current" viewBox="0 0 24 24" xmlns="http://www.w3.org/2000/svg">
                <path d="M16.5 12c0-1.77-1.02-3.29-2.5-4.03v2.21l2.45 2.45c.03-.2.05-.41.05-.63zm2.5 0c0 .94-.2 1.82-.54 2.64l1.51 1.51C20.63 14.91 21 13.5 21 12c0-4.28-2.99-7.86-7-8.77v2.06c2.89.86 5 3.54 5 6.71zM4.27 3L3 4.27 7.73 9H3v6h4l5 5v-6.73l4.25 4.25c-.67.52-1.42.93-2.25 1.18v2.06c1.38-.31 2.63-.95 3.69-1.81L19.73 21 21 19.73l-9-9L4.27 3zM12 4L9.91 6.09 12 8.18V4z" />
              </svg>
            ) : volume < 0.5 ? (
              <svg className="w-5 h-5 fill-current" viewBox="0 0 24 24" xmlns="http://www.w3.org/2000/svg">
                <path d="M18.5 12c0-1.77-1.02-3.29-2.5-4.03v8.05c1.48-.73 2.5-2.25 2.5-4.02zM5 9v6h4l5 5V4L9 9H5z" />
              </svg>
            ) : (
              <svg className="w-5 h-5 fill-current" viewBox="0 0 24 24" xmlns="http://www.w3.org/2000/svg">
                <path d="M3 9v6h4l5 5V4L7 9H3zm13.5 3c0-1.77-1.02-3.29-2.5-4.03v8.05c1.48-.73 2.5-2.25 2.5-4.02zM14 3.23v2.06c2.89.86 5 3.54 5 6.71s-2.11 5.85-5 6.71v2.06c4.01-.91 7-4.49 7-8.77s-2.99-7.86-7-8.77z" />
              </svg>
            )}
          </button>

          <div className="relative w-20 sm:w-24 h-3 flex items-center cursor-pointer">
            <div className="w-full h-1 group-hover:h-1.5 bg-[#4d4d4d] rounded-full overflow-hidden transition-all">
              <div
                className="h-full bg-white group-hover:bg-[#1d90f5] transition-colors"
                style={{ width: `${volumePercent}%` }}
              />
            </div>
            <input
              type="range"
              min="0"
              max="1"
              step="0.01"
              value={isMuted ? 0 : volume}
              onChange={(e) => setVolume(parseFloat(e.target.value))}
              className="absolute inset-0 w-full h-full opacity-0 cursor-pointer"
            />
          </div>
        </div>
      </div>
      {/* end right column */}
      </div>
      {/* Confirmation Toast */}
      <Toast
        message={toastMessage}
        onDismiss={() => setToastMessage(null)}
      />
    </footer>
  );
}
