'use client';

import React, { useState, useEffect } from 'react';
import Image from 'next/image';
import { usePlayback } from '@/context/PlaybackContext';
import { useRoom } from '@/context/RoomContext';
import { useAmbient } from '@/context/AmbientContext';
import { useSettings } from '@/lib/settings/useSettings';
import {
  SavedPlaylistItem,
  PLAYLISTS_UPDATED_EVENT,
  getSavedPlaylists,
  addTrackToPlaylist,
  removeTrackFromPlaylist,
  deletePlaylist,
} from '@/lib/playlist-storage';
import type { YouTubeSearchResult } from '@/app/api/youtube/search/route';
import type { TrackInfo } from '@/types/playback';
import { MusicNoteIcon, PlaylistCoverIcon } from '@/components/common/MinimalIcons';
import UserMenu from '@/components/auth/UserMenu';
import SettingsModal from '@/components/settings/SettingsModal';
import AddSourceModal from '@/components/spotify/AddSourceModal';
import FxMixerPanel from '@/components/audio/FxMixerPanel';
import LyricsPage from '@/components/lyrics/LyricsPage';
import DualVinylMixer from '@/components/mixer/DualVinylMixer';
import AmbientSoundMixer from '@/components/AmbientSoundMixer';
import RoomLobbyView from '@/components/rooms/RoomLobbyView';
import RoomMainView from '@/components/rooms/RoomMainView';
import MobileNowPlayingSheet from './MobileNowPlayingSheet';
import MobileWorldRadioView from './MobileWorldRadioView';

interface MobileShellProps {
  activeView: string;
  setActiveView: (view: string) => void;
  searchQuery: string;
  setSearchQuery: (q: string) => void;
  onToggleMiniplayer?: () => void;
}

export default function MobileShell({
  activeView,
  setActiveView,
  searchQuery,
  setSearchQuery,
}: MobileShellProps) {
  const {
    currentTrack,
    isPlaying,
    currentTime,
    duration,
    togglePlay,
    nextTrack,
    playCustomTrackList,
    loadPlaylist,
    loadCustomLocalFile,
  } = usePlayback();
  const { room, roomStatus, canAdd, addToQueue } = useRoom();
  const { activeCount } = useAmbient();
  const { settings: appSettings } = useSettings();
  const showBetaDualVinyl = Boolean(appSettings.beta?.betaModeEnabled);

  const [savedPlaylists, setSavedPlaylists] = useState<SavedPlaylistItem[]>(() =>
    typeof window !== 'undefined' ? getSavedPlaylists() : []
  );
  const [searchResults, setSearchResults] = useState<YouTubeSearchResult[]>([]);
  const [searchSortMode, setSearchSortMode] = useState<'smart' | 'all'>('smart');
  const [isSearching, setIsSearching] = useState(false);
  const [playlistFilter, setPlaylistFilter] = useState('');
  const [addTargetVideo, setAddTargetVideo] = useState<YouTubeSearchResult | null>(null);
  const [isAddSourceOpen, setIsAddSourceOpen] = useState(false);
  const [isSettingsOpen, setIsSettingsOpen] = useState(false);
  const [isFxOpen, setIsFxOpen] = useState(false);
  const [isNowPlayingOpen, setIsNowPlayingOpen] = useState(false);
  const [toast, setToast] = useState<string | null>(null);

  const showToast = (msg: string) => {
    setToast(msg);
    setTimeout(() => setToast(null), 2400);
  };

  useEffect(() => {
    const sync = () => setSavedPlaylists(getSavedPlaylists());
    queueMicrotask(sync);
    window.addEventListener('storage', sync);
    window.addEventListener(PLAYLISTS_UPDATED_EVENT, sync);
    return () => {
      window.removeEventListener('storage', sync);
      window.removeEventListener(PLAYLISTS_UPDATED_EVENT, sync);
    };
  }, []);

  useEffect(() => {
    const q = searchQuery.trim();
    if (!q) {
      queueMicrotask(() => {
        setSearchResults([]);
        setIsSearching(false);
      });
      return;
    }
    queueMicrotask(() => setIsSearching(true));
    const timer = setTimeout(() => {
      fetch(`/api/youtube/search?q=${encodeURIComponent(q)}&mode=${searchSortMode}`)
        .then((r) => r.json())
        .then((data) => {
          setSearchResults(Array.isArray(data?.results) ? data.results : []);
        })
        .catch(() => setSearchResults([]))
        .finally(() => setIsSearching(false));
    }, 350);
    return () => clearTimeout(timer);
  }, [searchQuery, searchSortMode]);

  const visiblePlaylists = savedPlaylists.filter((pl) => {
    const isLiked = pl.id === 'liked-songs' || pl.title === 'Liked Songs';
    return isLiked ? Boolean(pl.tracks && pl.tracks.length > 0) : true;
  });

  const isPlaylistDetail = activeView.startsWith('playlist:');
  const activePlaylistId = isPlaylistDetail ? activeView.replace('playlist:', '') : null;
  const activePlaylist = activePlaylistId
    ? savedPlaylists.find((p) => p.id === activePlaylistId) || null
    : null;

  const isStudioSubView =
    activeView === 'lyrics' ||
    activeView === 'vinyl' ||
    activeView === 'ambience' ||
    activeView === 'mixer' ||
    activeView === 'together' ||
    activeView === 'radio';

  const activeTab: 'home' | 'search' | 'library' | 'studio' =
    activeView === 'search'
      ? 'search'
      : activeView === 'playlists' || isPlaylistDetail
      ? 'library'
      : activeView === 'studio' || isStudioSubView
      ? 'studio'
      : 'home';

  const toTrackInfo = (v: YouTubeSearchResult): TrackInfo => ({
    id: v.id,
    title: v.title,
    artist: v.channel || 'YouTube Artist',
    album: 'Search',
    duration: 210,
    source: 'youtube',
    sourceUrl: `https://www.youtube.com/watch?v=${v.id}`,
    artworkUrl: v.thumbnail,
  });

  const playSavedPlaylist = (pl: SavedPlaylistItem, startIdx = 0, shuffle = false) => {
    const tracks: TrackInfo[] = (pl.tracks || []).map((t) => ({
      id: t.id,
      title: t.title,
      artist: t.artist,
      album: pl.title,
      duration: 210,
      source: 'youtube',
      sourceUrl: `https://www.youtube.com/watch?v=${t.id}`,
      artworkUrl: t.thumbnail,
    }));
    if (tracks.length === 0) return;
    if (shuffle) {
      const shuffled = [...tracks].sort(() => Math.random() - 0.5);
      playCustomTrackList(shuffled, 0);
    } else {
      playCustomTrackList(tracks, startIdx);
    }
  };

  const progressPct = duration > 0 ? Math.min(100, (currentTime / duration) * 100) : 0;

  return (
    <div className="md:hidden fixed inset-0 flex flex-col bg-[var(--bg-base)] text-[var(--text)] select-none overflow-hidden">
      {/* ============================================================= */}
      {/* TOP TITLE BAR (MyuJiku icon + title like desktop)             */}
      {/* ============================================================= */}
      <header className="shrink-0 flex items-center justify-between px-4 py-2.5 bg-[var(--bg-base)]/90 backdrop-blur-xl border-b border-[var(--border)] z-30">
        <button
          type="button"
          onClick={() => setActiveView('home')}
          className="flex items-center gap-2 cursor-pointer"
        >
          <div className="w-7 h-7 rounded-lg overflow-hidden bg-[var(--surface)] border border-[var(--border)] flex items-center justify-center p-1 shrink-0">
            <Image src="/myujiku-logo.png" alt="MyuJiku" width={24} height={24} className="w-full h-full object-contain" unoptimized />
          </div>
          <span className="text-sm font-extrabold tracking-tight">MyuJiku</span>
        </button>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => setIsSettingsOpen(true)}
            className="w-8 h-8 rounded-full bg-[var(--surface)] border border-[var(--border)] flex items-center justify-center text-[var(--muted)] cursor-pointer"
            aria-label="Settings"
          >
            <svg className="w-4 h-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
              <circle cx="12" cy="12" r="3" />
              <path d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 1 1-2.83 2.83l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 0 1-4 0v-.09A1.65 1.65 0 0 0 9 19.4a1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 1 1-2.83-2.83l.06-.06a1.65 1.65 0 0 0 .33-1.82 1.65 1.65 0 0 0-1.51-1H3a2 2 0 0 1 0-4h.09A1.65 1.65 0 0 0 4.6 9a1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 1 1 2.83-2.83l.06.06a1.65 1.65 0 0 0 1.82.33H9a1.65 1.65 0 0 0 1-1.51V3a2 2 0 0 1 4 0v.09a1.65 1.65 0 0 0 1 1.51 1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 1 1 2.83 2.83l-.06.06a1.65 1.65 0 0 0-.33 1.82V9c.26.604.852.997 1.51 1H21a2 2 0 0 1 0 4h-.09a1.65 1.65 0 0 0-1.51 1z" />
            </svg>
          </button>
          <UserMenu onOpenSettings={() => setIsSettingsOpen(true)} />
        </div>
      </header>

      {/* ============================================================= */}
      {/* SCROLLABLE VIEWPORT                                           */}
      {/* ============================================================= */}
      <div
        className={`flex-1 overflow-y-auto min-h-0 ${
          currentTrack ? 'pb-[142px]' : 'pb-[82px]'
        }`}
      >
        {/* ----------------------------------------------------------- */}
        {/* SUB-VIEW TOP BAR (Lyrics / Vinyl / Ambience / Together)     */}
        {/* ----------------------------------------------------------- */}
        {isStudioSubView && (
          <div className="sticky top-0 z-30 flex items-center justify-between px-4 py-3 bg-[var(--bg-base)]/90 backdrop-blur-xl border-b border-[var(--border)]">
            <button
              type="button"
              onClick={() => setActiveView('studio')}
              className="flex items-center gap-1 text-sm font-semibold text-[var(--accent)] cursor-pointer"
            >
              <svg className="w-4 h-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5">
                <path d="m15 18-6-6 6-6" />
              </svg>
              <span>Studio</span>
            </button>
            <span className="text-sm font-bold tracking-tight capitalize">
              {activeView === 'mixer'
                ? 'Ambience'
                : activeView === 'vinyl'
                ? 'Dual Vinyl DJ'
                : activeView === 'radio'
                ? 'World Radio'
                : activeView}
            </span>
            <button
              type="button"
              onClick={() => setIsSettingsOpen(true)}
              className="text-xs font-semibold text-[var(--muted)] cursor-pointer"
            >
              Settings
            </button>
          </div>
        )}

        {/* 1. LYRICS STAGE */}
        {activeView === 'lyrics' && (
          <div className="h-full min-h-[72dvh]">
            <LyricsPage />
          </div>
        )}

        {/* 2. DUAL VINYL DJ */}
        {activeView === 'vinyl' && (
          <div className="p-3">
            <DualVinylMixer savedPlaylists={savedPlaylists} />
          </div>
        )}

        {/* 3. AMBIENCE MIXER */}
        {(activeView === 'ambience' || activeView === 'mixer') && (
          <div className="p-4">
            <AmbientSoundMixer />
          </div>
        )}

        {/* 4. LISTEN TOGETHER */}
        {activeView === 'together' && (
          <div className="p-4">
            {room && roomStatus === 'connected' ? <RoomMainView /> : <RoomLobbyView />}
          </div>
        )}

        {/* 4b. WORLD RADIO */}
        {activeView === 'radio' && <MobileWorldRadioView />}

        {/* 5. HOME TAB (Apple Music Listen Now) */}
        {activeTab === 'home' && !isStudioSubView && (
          <div className="px-5 pt-5 space-y-7">
            {/* Large Apple Music Header */}
            <div className="flex items-center justify-between">
              <h1 className="text-3xl font-extrabold tracking-tight">Listen Now</h1>
              <div className="flex items-center gap-2.5">
                <button
                  type="button"
                  onClick={() => setIsSettingsOpen(true)}
                  className="w-9 h-9 rounded-full bg-[var(--surface)] border border-[var(--border)] flex items-center justify-center text-[var(--muted)] cursor-pointer"
                  aria-label="Settings"
                >
                  <svg className="w-4 h-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                    <circle cx="12" cy="12" r="3" />
                    <path d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 1 1-2.83 2.83l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 0 1-4 0v-.09A1.65 1.65 0 0 0 9 19.4a1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 1 1-2.83-2.83l.06-.06a1.65 1.65 0 0 0 .33-1.82 1.65 1.65 0 0 0-1.51-1H3a2 2 0 0 1 0-4h.09A1.65 1.65 0 0 0 4.6 9a1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 1 1 2.83-2.83l.06.06a1.65 1.65 0 0 0 1.82.33H9a1.65 1.65 0 0 0 1-1.51V3a2 2 0 0 1 4 0v.09a1.65 1.65 0 0 0 1 1.51 1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 1 1 2.83 2.83l-.06.06a1.65 1.65 0 0 0-.33 1.82V9c.26.604.852.997 1.51 1H21a2 2 0 0 1 0 4h-.09a1.65 1.65 0 0 0-1.51 1z" />
                  </svg>
                </button>
                <UserMenu onOpenSettings={() => setIsSettingsOpen(true)} />
              </div>
            </div>

            {/* Horizontal Playlists Carousel */}
            <section className="space-y-3">
              <div className="flex items-center justify-between">
                <h2 className="text-lg font-bold tracking-tight">Your Playlists</h2>
                <button
                  type="button"
                  onClick={() => setActiveView('playlists')}
                  className="text-xs font-semibold text-[var(--accent)] cursor-pointer"
                >
                  See All
                </button>
              </div>
              <div className="flex gap-3.5 overflow-x-auto pb-1 -mx-5 px-5 snap-x">
                {visiblePlaylists.map((pl) => {
                  const thumb = pl.coverUrl || pl.tracks?.[0]?.thumbnail;
                  return (
                    <button
                      key={pl.id}
                      type="button"
                      onClick={() => setActiveView(`playlist:${pl.id}`)}
                      className="w-36 shrink-0 text-left snap-start cursor-pointer group"
                    >
                      <div className="w-36 h-36 rounded-2xl overflow-hidden bg-[var(--surface)] border border-[var(--border)] relative shadow-md mb-2">
                        {thumb ? (
                          <Image src={thumb} alt={pl.title} fill className="object-cover" unoptimized />
                        ) : (
                          <div className="w-full h-full flex items-center justify-center">
                            <PlaylistCoverIcon icon={pl.icon} isLiked={pl.id === 'liked-songs'} size="lg" />
                          </div>
                        )}
                      </div>
                      <p className="text-sm font-semibold truncate">{pl.title}</p>
                      <p className="text-xs text-[var(--muted)] truncate">
                        {pl.tracks?.length || 0} songs
                      </p>
                    </button>
                  );
                })}
              </div>
            </section>

            {/* Quick Feature Grid */}
            <section className="space-y-3">
              <h2 className="text-lg font-bold tracking-tight">Features</h2>
              <div className="grid grid-cols-2 gap-3">
                <button
                  type="button"
                  onClick={() => setActiveView('lyrics')}
                  className="p-4 rounded-2xl bg-[var(--surface)] border border-[var(--border)] text-left space-y-2 cursor-pointer active:scale-[0.98] transition"
                >
                  <svg className="w-5 h-5 text-[var(--accent)]" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                    <path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z" />
                  </svg>
                  <div>
                    <p className="text-sm font-bold">Live Lyrics</p>
                    <p className="text-[11px] text-[var(--muted)]">Synced stages &amp; themes</p>
                  </div>
                </button>

                {showBetaDualVinyl && (
                  <button
                    type="button"
                    onClick={() => setActiveView('vinyl')}
                    className="p-4 rounded-2xl bg-[var(--surface)] border border-[var(--border)] text-left space-y-2 cursor-pointer active:scale-[0.98] transition"
                  >
                    <svg className="w-5 h-5 text-[var(--accent)]" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                      <circle cx="12" cy="12" r="9" />
                      <circle cx="12" cy="12" r="2.5" />
                    </svg>
                    <div>
                      <p className="text-sm font-bold">Dual Vinyl DJ</p>
                      <p className="text-[11px] text-[var(--muted)]">EQ, loops, cues &amp; FX</p>
                    </div>
                  </button>
                )}

                <button
                  type="button"
                  onClick={() => setActiveView('ambience')}
                  className="p-4 rounded-2xl bg-[var(--surface)] border border-[var(--border)] text-left space-y-2 cursor-pointer active:scale-[0.98] transition"
                >
                  <svg className="w-5 h-5 text-[var(--accent)]" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                    <path d="M12 3v18M8 7v10M16 7v10M4 11v2M20 11v2" />
                  </svg>
                  <div>
                    <p className="text-sm font-bold">Ambience</p>
                    <p className="text-[11px] text-[var(--muted)]">
                      {activeCount > 0 ? `${activeCount} active layers` : 'Rain, cafe & lo-fi'}
                    </p>
                  </div>
                </button>

                <button
                  type="button"
                  onClick={() => setActiveView('together')}
                  className="p-4 rounded-2xl bg-[var(--surface)] border border-[var(--border)] text-left space-y-2 cursor-pointer active:scale-[0.98] transition"
                >
                  <svg className="w-5 h-5 text-[var(--accent)]" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                    <path d="M17 21v-2a4 4 0 0 0-4-4H5a4 4 0 0 0-4 4v2" />
                    <circle cx="9" cy="7" r="4" />
                    <path d="M23 21v-2a4 4 0 0 0-3-3.87M16 3.13a4 4 0 0 1 0 7.75" />
                  </svg>
                  <div>
                    <p className="text-sm font-bold">Listen Together</p>
                    <p className="text-[11px] text-[var(--muted)]">
                      {room ? `Room ${room.code}` : 'Sync with friends'}
                    </p>
                  </div>
                </button>

                <button
                  type="button"
                  onClick={() => setActiveView('radio')}
                  className="p-4 rounded-2xl bg-[var(--surface)] border border-[var(--border)] text-left space-y-2 active:scale-[0.98] transition cursor-pointer"
                >
                  <svg className="w-5 h-5 text-[var(--accent)]" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                    <circle cx="12" cy="12" r="2" />
                    <path d="M16.24 7.76a6 6 0 0 1 0 8.49m-8.48-.01a6 6 0 0 1 0-8.49m11.31-2.82a10 10 0 0 1 0 14.14m-14.14 0a10 10 0 0 1 0-14.14" />
                  </svg>
                  <div>
                    <p className="text-sm font-bold">World Radio</p>
                    <p className="text-[11px] text-[var(--muted)]">Global FM &amp; live stations</p>
                  </div>
                </button>

                <button
                  type="button"
                  onClick={() => setIsFxOpen(true)}
                  className="p-4 rounded-2xl bg-[var(--surface)] border border-[var(--border)] text-left space-y-2 cursor-pointer active:scale-[0.98] transition"
                >
                  <svg className="w-5 h-5 text-[var(--accent)]" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                    <path d="M4 21v-7M4 10V3M12 21v-9M12 8V3M20 21v-5M20 12V3M1 14h6M9 8h6M17 16h6" />
                  </svg>
                  <div>
                    <p className="text-sm font-bold">Audio FX &amp; EQ</p>
                    <p className="text-[11px] text-[var(--muted)]">10-band EQ &amp; 8D audio</p>
                  </div>
                </button>
              </div>
            </section>
          </div>
        )}

        {/* 6. SEARCH TAB (Apple Music Search) */}
        {activeTab === 'search' && (
          <div className="px-5 pt-5 space-y-4">
            <h1 className="text-3xl font-extrabold tracking-tight">Search</h1>

            {/* Search Input */}
            <div className="relative">
              <svg
                className="w-4 h-4 text-[var(--muted)] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="2"
              >
                <circle cx="11" cy="11" r="8" />
                <path d="m21 21-4.3-4.3" />
              </svg>
              <input
                type="search"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Artists, songs, or lyrics"
                className="w-full pl-10 pr-4 py-2.5 rounded-xl bg-[var(--surface-2)] border border-[var(--border)] text-sm text-[var(--text)] placeholder:text-[var(--muted)] focus:outline-none focus:border-[var(--accent)]"
              />
            </div>

            {/* Smart Sort / Show All Filter */}
            <div className="flex items-center justify-between">
              <span className="text-xs text-[var(--muted)] font-medium">
                {isSearching ? 'Searching...' : searchResults.length > 0 ? `${searchResults.length} results` : 'Ready'}
              </span>
              <div className="inline-flex rounded-lg bg-[var(--surface)] border border-[var(--border)] p-0.5 text-[11px] font-semibold">
                <button
                  type="button"
                  onClick={() => setSearchSortMode('smart')}
                  className={`px-2.5 py-1 rounded-md cursor-pointer transition ${
                    searchSortMode === 'smart'
                      ? 'bg-[var(--accent)] text-[var(--accent-contrast)]'
                      : 'text-[var(--muted)]'
                  }`}
                >
                  Smart Sort
                </button>
                <button
                  type="button"
                  onClick={() => setSearchSortMode('all')}
                  className={`px-2.5 py-1 rounded-md cursor-pointer transition ${
                    searchSortMode === 'all'
                      ? 'bg-[var(--accent)] text-[var(--accent-contrast)]'
                      : 'text-[var(--muted)]'
                  }`}
                >
                  Show All
                </button>
              </div>
            </div>

            {/* Results List */}
            <div className="divide-y divide-[var(--border)]">
              {searchResults.map((video) => (
                <div key={video.id} className="flex items-center gap-3 py-2.5">
                  <button
                    type="button"
                    onClick={() => playCustomTrackList([toTrackInfo(video)], 0)}
                    className="flex items-center gap-3 flex-1 min-w-0 text-left cursor-pointer"
                  >
                    <div className="w-12 h-12 rounded-xl overflow-hidden bg-[var(--surface-2)] relative shrink-0 border border-[var(--border)]">
                      {video.thumbnail ? (
                        <Image src={video.thumbnail} alt={video.title} fill className="object-cover" unoptimized />
                      ) : (
                        <div className="w-full h-full flex items-center justify-center text-[var(--muted)]">
                          <MusicNoteIcon className="w-4 h-4" />
                        </div>
                      )}
                    </div>
                    <div className="min-w-0 flex-1">
                      <p className="text-sm font-semibold truncate">{video.title}</p>
                      <p className="text-xs text-[var(--muted)] truncate">
                        {video.channel} • {video.duration}
                      </p>
                    </div>
                  </button>

                  {room && canAdd && (
                    <button
                      type="button"
                      onClick={() => {
                        addToQueue(
                          {
                            videoId: video.id,
                            title: video.title,
                            artist: video.channel || 'YouTube Artist',
                            thumbnail: video.thumbnail,
                            durationSec: 210,
                          },
                          false
                        );
                        showToast(`Added to room`);
                      }}
                      className="px-2 py-1 rounded-lg bg-[var(--surface-2)] border border-[var(--border)] text-[10px] font-semibold cursor-pointer shrink-0"
                    >
                      Room
                    </button>
                  )}

                  <button
                    type="button"
                    onClick={() => setAddTargetVideo(video)}
                    className="w-8 h-8 rounded-full bg-[var(--surface)] border border-[var(--border)] flex items-center justify-center text-[var(--text)] cursor-pointer shrink-0"
                    aria-label="Add to Playlist"
                  >
                    <svg className="w-4 h-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2">
                      <path d="M12 5v14M5 12h14" />
                    </svg>
                  </button>
                </div>
              ))}
            </div>
          </div>
        )}

        {/* 7. LIBRARY TAB (Playlists & Detail View) */}
        {activeTab === 'library' && (
          <div className="px-5 pt-5 space-y-5">
            {activePlaylist ? (
              /* Playlist Detail View */
              <div className="space-y-5">
                <button
                  type="button"
                  onClick={() => {
                    setPlaylistFilter('');
                    setActiveView('playlists');
                  }}
                  className="flex items-center gap-1 text-sm font-semibold text-[var(--accent)] cursor-pointer"
                >
                  <svg className="w-4 h-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5">
                    <path d="m15 18-6-6 6-6" />
                  </svg>
                  <span>Library</span>
                </button>

                <div className="flex flex-col items-center text-center space-y-3">
                  <div className="w-48 h-48 rounded-2xl overflow-hidden bg-[var(--surface)] border border-[var(--border)] relative shadow-xl">
                    {activePlaylist.coverUrl || activePlaylist.tracks?.[0]?.thumbnail ? (
                      <Image
                        src={activePlaylist.coverUrl || activePlaylist.tracks?.[0]?.thumbnail || ''}
                        alt={activePlaylist.title}
                        fill
                        className="object-cover"
                        unoptimized
                      />
                    ) : (
                      <div className="w-full h-full flex items-center justify-center">
                        <PlaylistCoverIcon
                          icon={activePlaylist.icon}
                          isLiked={activePlaylist.id === 'liked-songs'}
                          size="lg"
                        />
                      </div>
                    )}
                  </div>
                  <div>
                    <h2 className="text-xl font-extrabold tracking-tight">{activePlaylist.title}</h2>
                    <p className="text-xs text-[var(--muted)] mt-0.5">
                      {activePlaylist.tracks?.length || 0} songs
                    </p>
                  </div>

                  <div className="flex items-center gap-2.5 w-full pt-1">
                    <button
                      type="button"
                      onClick={() => playSavedPlaylist(activePlaylist, 0, false)}
                      className="flex-1 py-2.5 rounded-xl bg-[var(--accent)] text-[var(--accent-contrast)] text-sm font-bold cursor-pointer"
                    >
                      Play
                    </button>
                    <button
                      type="button"
                      onClick={() => playSavedPlaylist(activePlaylist, 0, true)}
                      className="flex-1 py-2.5 rounded-xl bg-[var(--surface-2)] border border-[var(--border)] text-sm font-bold cursor-pointer"
                    >
                      Shuffle
                    </button>
                    {activePlaylist.id !== 'liked-songs' && (
                      <button
                        type="button"
                        onClick={() => {
                          deletePlaylist(activePlaylist.id);
                          setActiveView('playlists');
                          showToast(`Deleted "${activePlaylist.title}"`);
                        }}
                        className="px-3.5 py-2.5 rounded-xl bg-rose-500/15 border border-rose-500/30 text-rose-400 text-xs font-bold cursor-pointer shrink-0"
                        aria-label="Delete playlist"
                      >
                        Delete
                      </button>
                    )}
                  </div>
                </div>

                {/* Filter inside playlist */}
                <input
                  type="search"
                  value={playlistFilter}
                  onChange={(e) => setPlaylistFilter(e.target.value)}
                  placeholder="Find in playlist"
                  className="w-full px-3.5 py-2 rounded-xl bg-[var(--surface-2)] border border-[var(--border)] text-xs text-[var(--text)] placeholder:text-[var(--muted)] focus:outline-none"
                />

                <div className="divide-y divide-[var(--border)]">
                  {(activePlaylist.tracks || [])
                    .filter(
                      (t) =>
                        !playlistFilter.trim() ||
                        t.title.toLowerCase().includes(playlistFilter.toLowerCase()) ||
                        t.artist.toLowerCase().includes(playlistFilter.toLowerCase())
                    )
                    .map((t, idx) => (
                      <div key={`${t.id}-${idx}`} className="flex items-center gap-3 py-2.5">
                        <button
                          type="button"
                          onClick={() => playSavedPlaylist(activePlaylist, idx, false)}
                          className="flex items-center gap-3 flex-1 min-w-0 text-left cursor-pointer"
                        >
                          <div className="w-11 h-11 rounded-lg overflow-hidden bg-[var(--surface-2)] relative shrink-0 border border-[var(--border)]">
                            {t.thumbnail ? (
                              <Image src={t.thumbnail} alt={t.title} fill className="object-cover" unoptimized />
                            ) : (
                              <div className="w-full h-full flex items-center justify-center text-[var(--muted)]">
                                <MusicNoteIcon className="w-4 h-4" />
                              </div>
                            )}
                          </div>
                          <div className="min-w-0 flex-1">
                            <p className="text-sm font-semibold truncate">{t.title}</p>
                            <p className="text-xs text-[var(--muted)] truncate">{t.artist}</p>
                          </div>
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            removeTrackFromPlaylist(activePlaylist.id, t.id);
                            showToast('Removed track');
                          }}
                          className="p-2 text-[var(--muted)] hover:text-[var(--text)] cursor-pointer text-xs"
                          aria-label="Remove track"
                        >
                          ×
                        </button>
                      </div>
                    ))}
                </div>
              </div>
            ) : (
              /* Library List */
              <>
                <div className="flex items-center justify-between">
                  <h1 className="text-3xl font-extrabold tracking-tight">Library</h1>
                  <button
                    type="button"
                    onClick={() => setIsAddSourceOpen(true)}
                    className="px-3 py-1.5 rounded-full bg-[var(--surface)] border border-[var(--border)] text-xs font-bold text-[var(--accent)] cursor-pointer"
                  >
                    + New
                  </button>
                </div>

                <div className="divide-y divide-[var(--border)]">
                  {visiblePlaylists.map((pl) => {
                    const thumb = pl.coverUrl || pl.tracks?.[0]?.thumbnail;
                    return (
                      <div key={pl.id} className="flex items-center gap-2 py-3">
                        <button
                          type="button"
                          onClick={() => setActiveView(`playlist:${pl.id}`)}
                          className="flex items-center gap-3.5 flex-1 min-w-0 text-left cursor-pointer"
                        >
                          <div className="w-14 h-14 rounded-xl overflow-hidden bg-[var(--surface)] border border-[var(--border)] relative shrink-0">
                            {thumb ? (
                              <Image src={thumb} alt={pl.title} fill className="object-cover" unoptimized />
                            ) : (
                              <div className="w-full h-full flex items-center justify-center">
                                <PlaylistCoverIcon icon={pl.icon} isLiked={pl.id === 'liked-songs'} size="md" />
                              </div>
                            )}
                          </div>
                          <div className="min-w-0 flex-1">
                            <p className="text-sm font-bold truncate">{pl.title}</p>
                            <p className="text-xs text-[var(--muted)] truncate">
                              {pl.tracks?.length || 0} songs
                            </p>
                          </div>
                        </button>
                        {pl.id !== 'liked-songs' && (
                          <button
                            type="button"
                            onClick={() => {
                              deletePlaylist(pl.id);
                              showToast(`Deleted "${pl.title}"`);
                            }}
                            className="px-2.5 py-1.5 rounded-lg bg-[var(--surface)] border border-[var(--border)] text-[11px] font-semibold text-rose-400 cursor-pointer shrink-0"
                            aria-label={`Delete ${pl.title}`}
                          >
                            Delete
                          </button>
                        )}
                      </div>
                    );
                  })}
                </div>
              </>
            )}
          </div>
        )}

        {/* 8. STUDIO HUB TAB */}
        {activeView === 'studio' && (
          <div className="px-5 pt-5 space-y-5">
            <h1 className="text-3xl font-extrabold tracking-tight">Studio</h1>

            <div className="rounded-2xl bg-[var(--surface)] border border-[var(--border)] divide-y divide-[var(--border)] overflow-hidden">
              {[
                { id: 'lyrics', title: 'Live Lyrics Stage', sub: 'Synced lyrics, styles & custom LRC' },
                ...(showBetaDualVinyl
                  ? [{ id: 'vinyl', title: 'Dual Vinyl Pro DJ', sub: 'Two-deck mixer, EQ, loops, cues & sampler' }]
                  : []),
                { id: 'ambience', title: 'Ambience Mixer', sub: 'Layer rain, cafe & environmental audio' },
                { id: 'together', title: 'Listen Together', sub: 'Real-time synchronized rooms' },
              ].map((item) => (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => setActiveView(item.id)}
                  className="w-full flex items-center justify-between px-4 py-3.5 text-left cursor-pointer active:bg-[var(--surface-2)]"
                >
                  <div>
                    <p className="text-sm font-bold">{item.title}</p>
                    <p className="text-xs text-[var(--muted)]">{item.sub}</p>
                  </div>
                  <svg className="w-4 h-4 text-[var(--muted)] shrink-0" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                    <path d="m9 18 6-6-6-6" />
                  </svg>
                </button>
              ))}

              <button
                type="button"
                onClick={() => setActiveView('radio')}
                className="w-full flex items-center justify-between px-4 py-3.5 text-left cursor-pointer active:bg-[var(--surface-2)]"
              >
                <div>
                  <p className="text-sm font-bold">World Radio</p>
                  <p className="text-xs text-[var(--muted)]">Global FM &amp; live internet stations</p>
                </div>
                <svg className="w-4 h-4 text-[var(--muted)] shrink-0" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                  <path d="m9 18 6-6-6-6" />
                </svg>
              </button>

              <button
                type="button"
                onClick={() => setIsFxOpen(true)}
                className="w-full flex items-center justify-between px-4 py-3.5 text-left cursor-pointer active:bg-[var(--surface-2)]"
              >
                <div>
                  <p className="text-sm font-bold">Audio FX &amp; Equalizer</p>
                  <p className="text-xs text-[var(--muted)]">10-band EQ, 8D spatial, reverb &amp; presets</p>
                </div>
                <svg className="w-4 h-4 text-[var(--muted)] shrink-0" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                  <path d="m9 18 6-6-6-6" />
                </svg>
              </button>

              <button
                type="button"
                onClick={() => setIsSettingsOpen(true)}
                className="w-full flex items-center justify-between px-4 py-3.5 text-left cursor-pointer active:bg-[var(--surface-2)]"
              >
                <div>
                  <p className="text-sm font-bold">App Settings &amp; Themes</p>
                  <p className="text-xs text-[var(--muted)]">Skins, colors, playback &amp; miniplayer</p>
                </div>
                <svg className="w-4 h-4 text-[var(--muted)] shrink-0" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                  <path d="m9 18 6-6-6-6" />
                </svg>
              </button>
            </div>
          </div>
        )}
      </div>

      {/* ============================================================= */}
      {/* FLOATING APPLE MUSIC MINI-PLAYER BAR                          */}
      {/* ============================================================= */}
      {currentTrack && (
        <div
          onClick={() => setIsNowPlayingOpen(true)}
          role="button"
          tabIndex={0}
          onKeyDown={(e) => {
            if (e.key === 'Enter' || e.key === ' ') setIsNowPlayingOpen(true);
          }}
          className="fixed left-3 right-3 bottom-[calc(4.1rem+env(safe-area-inset-bottom))] z-40 rounded-2xl bg-[var(--surface)]/92 backdrop-blur-2xl border border-[var(--border)] shadow-2xl px-3 py-2 flex items-center gap-3 overflow-hidden cursor-pointer"
        >
          <div className="w-10 h-10 rounded-xl overflow-hidden bg-[var(--surface-2)] relative shrink-0 border border-[var(--border)]">
            {currentTrack.artworkUrl ? (
              <Image src={currentTrack.artworkUrl} alt={currentTrack.title} fill className="object-cover" unoptimized />
            ) : (
              <div className="w-full h-full flex items-center justify-center text-[var(--muted)]">
                <MusicNoteIcon className="w-4 h-4" />
              </div>
            )}
          </div>

          <div className="min-w-0 flex-1">
            <p className="text-xs font-bold truncate">{currentTrack.title}</p>
            <p className="text-[11px] text-[var(--muted)] truncate">{currentTrack.artist}</p>
          </div>

          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              togglePlay();
            }}
            className="w-8 h-8 rounded-full flex items-center justify-center text-[var(--text)] cursor-pointer"
            aria-label={isPlaying ? 'Pause' : 'Play'}
          >
            {isPlaying ? (
              <svg className="w-5 h-5 fill-current" viewBox="0 0 24 24">
                <path d="M6 19h4V5H6v14zm8-14v14h4V5h-4z" />
              </svg>
            ) : (
              <svg className="w-5 h-5 fill-current ml-0.5" viewBox="0 0 24 24">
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
            className="w-8 h-8 rounded-full flex items-center justify-center text-[var(--text)] cursor-pointer"
            aria-label="Next Track"
          >
            <svg className="w-5 h-5 fill-current" viewBox="0 0 24 24">
              <path d="M6 18l8.5-6L6 6v12zM16 6v12h2V6h-2z" />
            </svg>
          </button>

          {/* Thin Progress Strip */}
          <div className="absolute bottom-0 left-0 right-0 h-[2px] bg-[var(--surface-2)]">
            <div className="h-full bg-[var(--accent)]" style={{ width: `${progressPct}%` }} />
          </div>
        </div>
      )}

      {/* ============================================================= */}
      {/* APPLE MUSIC FROSTED BOTTOM TAB BAR                            */}
      {/* ============================================================= */}
      <nav className="fixed bottom-0 left-0 right-0 z-50 pb-[env(safe-area-inset-bottom)] bg-[var(--bg-base)]/90 backdrop-blur-2xl border-t border-[var(--border)] flex items-center justify-around h-[60px]">
        <button
          type="button"
          onClick={() => setActiveView('home')}
          className={`flex flex-col items-center justify-center gap-0.5 flex-1 h-full cursor-pointer ${
            activeTab === 'home' ? 'text-[var(--accent)]' : 'text-[var(--muted)]'
          }`}
        >
          <svg className="w-5 h-5" viewBox="0 0 24 24" fill={activeTab === 'home' ? 'currentColor' : 'none'} stroke="currentColor" strokeWidth="2">
            <path d="M3 9.5 12 3l9 6.5V20a1 1 0 0 1-1 1h-5v-6H9v6H4a1 1 0 0 1-1-1V9.5z" />
          </svg>
          <span className="text-[10px] font-semibold">Home</span>
        </button>

        <button
          type="button"
          onClick={() => setActiveView('search')}
          className={`flex flex-col items-center justify-center gap-0.5 flex-1 h-full cursor-pointer ${
            activeTab === 'search' ? 'text-[var(--accent)]' : 'text-[var(--muted)]'
          }`}
        >
          <svg className="w-5 h-5" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2">
            <circle cx="11" cy="11" r="7.5" />
            <path d="m20.5 20.5-4-4" />
          </svg>
          <span className="text-[10px] font-semibold">Search</span>
        </button>

        <button
          type="button"
          onClick={() => setActiveView('playlists')}
          className={`flex flex-col items-center justify-center gap-0.5 flex-1 h-full cursor-pointer ${
            activeTab === 'library' ? 'text-[var(--accent)]' : 'text-[var(--muted)]'
          }`}
        >
          <svg className="w-5 h-5" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
            <rect x="4" y="5" width="16" height="15" rx="2" />
            <path d="M8 2h8M9 11l6 3.5L9 18v-7z" />
          </svg>
          <span className="text-[10px] font-semibold">Library</span>
        </button>

        <button
          type="button"
          onClick={() => setActiveView('studio')}
          className={`flex flex-col items-center justify-center gap-0.5 flex-1 h-full cursor-pointer ${
            activeTab === 'studio' ? 'text-[var(--accent)]' : 'text-[var(--muted)]'
          }`}
        >
          <svg className="w-5 h-5" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
            <circle cx="12" cy="12" r="9" />
            <circle cx="12" cy="12" r="2.5" />
          </svg>
          <span className="text-[10px] font-semibold">Studio</span>
        </button>
      </nav>

      {/* ============================================================= */}
      {/* MODALS & SHEETS                                               */}
      {/* ============================================================= */}
      <MobileNowPlayingSheet
        isOpen={isNowPlayingOpen}
        onClose={() => setIsNowPlayingOpen(false)}
        onOpenLyrics={() => setActiveView('lyrics')}
        onOpenAmbience={() => setActiveView('ambience')}
      />

      {addTargetVideo && (
        <div className="fixed inset-0 z-[110] bg-black/60 backdrop-blur-sm flex items-end justify-center p-4">
          <div className="w-full max-w-md rounded-2xl bg-[var(--surface)] border border-[var(--border)] p-4 space-y-3">
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-bold truncate">Add &ldquo;{addTargetVideo.title}&rdquo;</h3>
              <button
                type="button"
                onClick={() => setAddTargetVideo(null)}
                className="text-xs font-semibold text-[var(--muted)] cursor-pointer"
              >
                Cancel
              </button>
            </div>
            <div className="max-h-60 overflow-y-auto divide-y divide-[var(--border)]">
              {savedPlaylists.map((pl) => (
                <button
                  key={pl.id}
                  type="button"
                  onClick={() => {
                    addTrackToPlaylist(pl.id, {
                      id: addTargetVideo.id,
                      title: addTargetVideo.title,
                      artist: addTargetVideo.channel,
                      duration: addTargetVideo.duration,
                      thumbnail: addTargetVideo.thumbnail,
                      addedAt: new Date().getTime(),
                    });
                    showToast(`Added to ${pl.title}`);
                    setAddTargetVideo(null);
                  }}
                  className="w-full text-left py-2.5 text-sm font-medium cursor-pointer"
                >
                  {pl.title}
                </button>
              ))}
            </div>
          </div>
        </div>
      )}

      {isFxOpen && (
        <div className="fixed inset-0 z-[110] bg-[var(--bg-base)] p-4 overflow-y-auto">
          <div className="flex items-center justify-between mb-3">
            <h3 className="text-base font-bold">Audio FX &amp; Equalizer</h3>
            <button
              type="button"
              onClick={() => setIsFxOpen(false)}
              className="text-xs font-bold text-[var(--accent)] cursor-pointer"
            >
              Done
            </button>
          </div>
          <FxMixerPanel isOpen={true} isLargeModal={true} onClose={() => setIsFxOpen(false)} />
        </div>
      )}

      <AddSourceModal
        isOpen={isAddSourceOpen}
        onClose={() => setIsAddSourceOpen(false)}
        onSavePlaylist={(item: SavedPlaylistItem) => {
          setSavedPlaylists((prev) => [...prev, item]);
          setIsAddSourceOpen(false);
          if (item.targetUrl) {
            loadPlaylist(item.targetUrl, item.type === 'spotify' ? 'spotify' : 'youtube');
          }
        }}
        onUploadLocalFile={(file: File) => {
          setIsAddSourceOpen(false);
          loadCustomLocalFile(file);
        }}
      />

      {isSettingsOpen && (
        <SettingsModal isOpen={isSettingsOpen} onClose={() => setIsSettingsOpen(false)} />
      )}

      {toast && (
        <div className="fixed top-12 left-1/2 -translate-x-1/2 z-[120] px-4 py-2 rounded-full bg-[var(--surface-2)] border border-[var(--border)] text-xs font-semibold shadow-xl">
          {toast}
        </div>
      )}
    </div>
  );
}

