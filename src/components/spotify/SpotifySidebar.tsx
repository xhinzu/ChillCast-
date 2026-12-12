'use client';

import React, { useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { usePlayback } from '@/context/PlaybackContext';
import { useAmbient } from '@/context/AmbientContext';
import { useRoom } from '@/context/RoomContext';
import { useSettings } from '@/lib/settings/useSettings';
import AddSourceModal, { SavedPlaylistItem } from './AddSourceModal';
import { DEFAULT_STARTER_PLAYLISTS } from '@/lib/music-data';
import {
  getSavedPlaylists,
  addOrUpdatePlaylist,
  deletePlaylist,
  PLAYLISTS_UPDATED_EVENT,
} from '@/lib/playlist-storage';
import {
  HeartIcon,
  PlaylistCoverIcon,
  FolderIcon,
} from '@/components/common/MinimalIcons';
import { getPublicPlaylistShareUrl } from '@/lib/playlist-share';

interface SpotifySidebarProps {
  activeView: string;
  setActiveView: (view: string) => void;
  setSearchQuery?: (query: string) => void;
}

export default function SpotifySidebar({
  activeView,
  setActiveView,
  setSearchQuery,
}: SpotifySidebarProps) {
  const { loadPlaylist, switchAdapter, loadCustomLocalFile } = usePlayback();
  const { activeCount } = useAmbient();
  const { room } = useRoom();
  const { settings: appSettings } = useSettings();
  const showBetaDualVinyl = Boolean(appSettings.beta?.betaModeEnabled);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const [savedPlaylists, setSavedPlaylists] = useState<SavedPlaylistItem[]>([]);
  const [menuPlaylistId, setMenuPlaylistId] = useState<string | null>(null);
  const [toastMessage, setToastMessage] = useState<string | null>(null);

  // Close 3-dots playlist popover on outside click
  useEffect(() => {
    if (!menuPlaylistId) return;
    const handleOutside = () => setMenuPlaylistId(null);
    window.addEventListener('click', handleOutside);
    return () => window.removeEventListener('click', handleOutside);
  }, [menuPlaylistId]);
  const [isAddModalOpen, setIsAddModalOpen] = useState<boolean>(false);

  // Load saved playlists from localStorage and sync across events
  useEffect(() => {
    const syncPlaylists = () => {
      setSavedPlaylists(getSavedPlaylists());
    };

    syncPlaylists();
    window.addEventListener('storage', syncPlaylists);
    window.addEventListener(PLAYLISTS_UPDATED_EVENT, syncPlaylists);
    return () => {
      window.removeEventListener('storage', syncPlaylists);
      window.removeEventListener(PLAYLISTS_UPDATED_EVENT, syncPlaylists);
    };
  }, []);

  const handleSavePlaylist = (item: SavedPlaylistItem) => {
    const updated = addOrUpdatePlaylist(item);
    setSavedPlaylists(updated);

    if (item.type === 'custom') {
      setActiveView(`playlist:${item.id}`);
    } else {
      loadPlaylist(item.targetUrl, item.type);
    }
  };

  const handleRemovePlaylist = (id: string, e: React.MouseEvent) => {
    e.stopPropagation();
    const updated = deletePlaylist(id);
    setSavedPlaylists(updated);

    if (activeView === `playlist:${id}`) {
      setActiveView('home');
    }
    setMenuPlaylistId(null);
  };

  const handleSharePlaylist = (item: SavedPlaylistItem, e: React.MouseEvent) => {
    e.stopPropagation();
    const url = getPublicPlaylistShareUrl(item);
    if (typeof navigator !== 'undefined' && navigator.clipboard) {
      navigator.clipboard.writeText(url).then(() => {
        setToastMessage(`Copied share link for "${item.title}"`);
        setTimeout(() => setToastMessage(null), 3000);
      }).catch(() => {});
    }
    setMenuPlaylistId(null);
  };

  const handleSelectPlaylist = (item: SavedPlaylistItem) => {
    if (item.type === 'custom') {
      setActiveView(`playlist:${item.id}`);
    } else {
      loadPlaylist(item.targetUrl, item.type);
    }
  };

  const handleFileUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) {
      switchAdapter('local');
      loadCustomLocalFile(file);
    }
  };

  return (
    <>
      <aside className="hidden md:flex w-64 lg:w-72 xl:w-80 h-full flex-col gap-2 shrink-0 select-none pb-2">
        {/* Top Navigation Block (Black & Grey Theme) */}
        <nav className="bg-[#121212] border border-[#202020] rounded-xl p-3 sm:p-3.5 flex flex-col gap-1 shrink-0">
          <button
            type="button"
            onClick={() => {
              setActiveView('home');
              setSearchQuery?.('');
            }}
            className={`flex items-center gap-4 px-3 py-2.5 rounded-lg font-bold text-sm transition-all cursor-pointer ${
              activeView === 'home'
                ? 'text-white bg-[#222222] border border-[#333333]'
                : 'text-[#888888] hover:text-white hover:bg-[#1a1a1a]'
            }`}
          >
            <svg className="w-5 h-5 fill-current" viewBox="0 0 24 24">
              <path d="M12.5 3.247a1 1 0 0 0-1 0L4 7.577V20h5v-6a1 1 0 0 1 1-1h4a1 1 0 0 1 1 1v6h5V7.577l-7.5-4.33z" />
            </svg>
            <span>Home</span>
          </button>

          <button
            type="button"
            onClick={() => {
              setActiveView('ambience');
              setSearchQuery?.('');
            }}
            className={`flex items-center justify-between px-3 py-2.5 rounded-lg font-bold text-sm transition-all cursor-pointer ${
              activeView === 'ambience' || activeView === 'mixer'
                ? 'text-white bg-[#222222] border border-[#333333]'
                : 'text-[#888888] hover:text-white hover:bg-[#1a1a1a]'
            }`}
          >
            <div className="flex items-center gap-4">
              <svg className="w-5 h-5 fill-current" viewBox="0 0 24 24">
                <path d="M3 17v2h6v-2H3zM3 5v2h10V5H3zm10 16v-2h8v-2h-8v-2h-2v6h2zM7 9v2H3v2h4v2h2V9H7zm14 4v-2H11v2h10zm-6-4h2V7h4V5h-4V3h-2v6z" />
              </svg>
              <span>Ambience</span>
            </div>
            {activeCount > 0 && (
              <span className="w-2 h-2 rounded-full bg-white shadow-sm" />
            )}
          </button>

          {showBetaDualVinyl && (
            <button
              type="button"
              onClick={() => {
                setActiveView('vinyl');
                setSearchQuery?.('');
              }}
              className={`flex items-center gap-4 px-3 py-2.5 rounded-lg font-bold text-sm transition-all cursor-pointer ${
                activeView === 'vinyl'
                  ? 'text-white bg-[#222222] border border-[#333333]'
                  : 'text-[#888888] hover:text-white hover:bg-[#1a1a1a]'
              }`}
            >
              <svg className="w-5 h-5 fill-current" viewBox="0 0 24 24">
                <path d="M12 2C6.48 2 2 6.48 2 12s4.48 10 10 10 10-4.48 10-10S17.52 2 12 2zm0 14.5c-2.49 0-4.5-2.01-4.5-4.5S9.51 7.5 12 7.5s4.5 2.01 4.5 4.5-2.01 4.5-4.5 4.5zm0-5.5c-.55 0-1 .45-1 1s.45 1 1 1 1-.45 1-1-.45-1-1-1z" />
              </svg>
              <span>Dual Vinyl</span>
            </button>
          )}

          <button
            type="button"
            onClick={() => {
              setActiveView('lyrics');
              setSearchQuery?.('');
            }}
            className={`flex items-center gap-4 px-3 py-2.5 rounded-lg font-bold text-sm transition-all cursor-pointer ${
              activeView === 'lyrics'
                ? 'text-white bg-[#222222] border border-[#333333]'
                : 'text-[#888888] hover:text-white hover:bg-[#1a1a1a]'
            }`}
          >
            <svg className="w-5 h-5 fill-current" viewBox="0 0 24 24">
              <path d="M12 14c1.66 0 3-1.34 3-3V5c0-1.66-1.34-3-3-3S9 3.34 9 5v6c0 1.66 1.34 3 3 3zm5-3c0 2.76-2.24 5-5 5s-5-2.24-5-5H5c0 3.53 2.61 6.43 6 6.92V21h2v-3.08c3.39-.49 6-3.39 6-6.92h-2z" />
            </svg>
            <span>Lyrics</span>
          </button>

          {/* Listen Together */}
          <button
            type="button"
            onClick={() => {
              setActiveView('together');
              if (typeof window !== 'undefined') {
                window.history.pushState(null, '', room ? `/together/${room.code}` : '/together');
              }
            }}
            className={`flex items-center gap-4 px-3 py-2.5 rounded-lg font-bold text-sm transition-all cursor-pointer ${
              activeView === 'together'
                ? 'text-white bg-[#222222] border border-[#333333]'
                : 'text-[#888888] hover:text-white hover:bg-[#1a1a1a]'
            }`}
          >
            <svg className="w-5 h-5 fill-current" viewBox="0 0 24 24">
              <path d="M12 3a9 9 0 0 0-9 9v7a3 3 0 0 0 3 3h1a1 1 0 0 0 1-1v-6a1 1 0 0 0-1-1H5v-3a7 7 0 1 1 14 0v3h-2a1 1 0 0 0-1 1v6a1 1 0 0 0 1 1h1a3 3 0 0 0 3-3v-7a9 9 0 0 0-9-9z" />
            </svg>
            <div className="flex items-center justify-between w-full">
              <span>Together</span>
              {room && (
                <span className="w-2 h-2 rounded-full bg-emerald-500 animate-pulse" title="Connected to room" />
              )}
            </div>
          </button>

          {/* Radio */}
          <button
            type="button"
            onClick={() => {
              setActiveView('radio');
              if (typeof window !== 'undefined') {
                window.history.pushState(null, '', '/radio');
              }
            }}
            className={`flex items-center gap-4 px-3 py-2.5 rounded-lg font-bold text-sm transition-all cursor-pointer ${
              activeView === 'radio'
                ? 'text-white bg-[#222222] border border-[#333333]'
                : 'text-[#888888] hover:text-white hover:bg-[#1a1a1a]'
            }`}
          >
            <svg className="w-5 h-5 fill-none stroke-current" strokeWidth="2" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" d="M4.9 19.1C1 15.2 1 8.8 4.9 4.9M7.8 16.2c-2.3-2.3-2.3-6.1 0-8.5M19.1 4.9c3.9 3.9 3.9 10.3 0 14.2M16.2 7.8c2.3 2.3 2.3 6.1 0 8.5" />
              <circle cx="12" cy="12" r="2" fill="currentColor" />
            </svg>
            <span>Radio</span>
          </button>
        </nav>

        {/* "Your Library" Block */}
        <section className="bg-[#121212] border border-[#202020] rounded-xl p-3 sm:p-4 flex-1 flex flex-col overflow-hidden">
          {/* Library Header with + Button */}
          <div className="flex items-center justify-between text-[#888888] mb-3">
            <div className="flex items-center gap-2.5 font-bold text-sm hover:text-white transition-colors">
              <svg className="w-5 h-5 fill-current" viewBox="0 0 24 24">
                <path d="M14.5 2.134a1 1 0 0 1 1 0l6 3.464a1 1 0 0 1 .5.866V18a1 1 0 0 1-.5.866l-6 3.464a1 1 0 0 1-1 0l-6-3.464a1 1 0 0 1-.5-.866V6.464a1 1 0 0 1 .5-.866l6-3.464zM4.75 5a.75.75 0 0 0-.75.75v12.5c0 .414.336.75.75.75h1.5a.75.75 0 0 0 .75-.75V5.75A.75.75 0 0 0 6.25 5h-1.5z" />
              </svg>
              <div className="flex items-center gap-1.5">
                <span>Playlists</span>
                <span className="w-1.5 h-1.5 rounded-full bg-emerald-400/90" title="Local-first synced library" />
              </div>
            </div>

            {/* "+" Button */}
            <button
              type="button"
              onClick={() => setIsAddModalOpen(true)}
              className="w-8 h-8 rounded-full bg-[#1c1c1c] hover:bg-[#282828] text-white flex items-center justify-center text-lg transition-colors cursor-pointer border border-[#2a2a2a]"
              title="Add YouTube, Spotify, or Local playlist"
            >
              +
            </button>
          </div>

          {/* Playlists List */}
          <div className="flex-1 overflow-y-auto space-y-1 pr-1">
            {(() => {
              const visiblePlaylists = [...savedPlaylists]
                .filter((item) => {
                  const isLiked = item.id === 'liked-songs' || (item as { kind?: string }).kind === 'liked' || item.title === 'Liked Songs';
                  if (isLiked) {
                    return Boolean(item.tracks && item.tracks.length > 0);
                  }
                  return true;
                })
                .sort((a, b) => {
                  if (a.id === 'liked-songs') return -1;
                  if (b.id === 'liked-songs') return 1;
                  return 0;
                });

              if (visiblePlaylists.length === 0) {
                return (
                  <div className="p-4 bg-[#181818] rounded-lg text-center space-y-2 border border-[#242424]">
                    <p className="text-xs font-semibold text-white">Your library is empty</p>
                    <p className="text-[11px] text-[#888888]">
                      Like any song or click the <strong className="text-white">+</strong> button above to create playlists.
                    </p>
                    <button
                      type="button"
                      onClick={() => setIsAddModalOpen(true)}
                      className="mt-2 px-3 py-1.5 bg-white hover:bg-zinc-200 text-black text-xs font-bold rounded-full transition-colors cursor-pointer"
                    >
                      + Add Playlist
                    </button>
                  </div>
                );
              }

              return visiblePlaylists.map((item) => {
                  const isActive = activeView === `playlist:${item.id}`;
                  const isLikedPlaylist = item.id === 'liked-songs';
                  const trackCount = item.tracks ? item.tracks.length : null;
                  const displaySubtitle = trackCount !== null
                    ? `${trackCount} ${trackCount === 1 ? 'song' : 'songs'}`
                    : item.subtitle;

                  return (
                    <div
                      key={item.id}
                      onClick={() => handleSelectPlaylist(item)}
                      className={`flex items-center justify-between p-2 rounded-lg cursor-pointer group transition-colors ${
                        isActive
                          ? 'bg-[#222222] border border-[#383838] text-white'
                          : 'hover:bg-[#1a1a1a] border border-transparent'
                      }`}
                    >
                      <div className="flex items-center gap-3 min-w-0 flex-1">
                        {isLikedPlaylist ? (
                          <div className="w-10 h-10 rounded-lg bg-gradient-to-br from-[#2a2a2a] to-[#161616] border border-[#3a3a3a] flex items-center justify-center text-white shrink-0 shadow-md">
                            <HeartIcon filled className="w-5 h-5 text-zinc-200" />
                          </div>
                        ) : item.coverUrl ? (
                          <div className="w-10 h-10 rounded-lg overflow-hidden shrink-0 shadow border border-[#2a2a2a] relative">
                            {/* eslint-disable-next-line @next/next/no-img-element */}
                            <img src={item.coverUrl} alt={item.title} className="w-full h-full object-cover" />
                          </div>
                        ) : item.tracks && item.tracks.length > 0 && item.tracks[0].thumbnail ? (
                          <div className="w-10 h-10 rounded-lg overflow-hidden shrink-0 shadow border border-[#2a2a2a] relative">
                            {/* eslint-disable-next-line @next/next/no-img-element */}
                            <img src={item.tracks[0].thumbnail} alt={item.title} className="w-full h-full object-cover" />
                          </div>
                        ) : (
                          <div
                            className={`w-10 h-10 rounded-lg flex items-center justify-center shrink-0 shadow border ${
                              isActive
                                ? 'bg-[#2a2a2a] border-[#444444] text-white'
                                : 'bg-[#1e1e1e] border-[#2a2a2a] text-zinc-400'
                            }`}
                          >
                            <PlaylistCoverIcon iconKey={item.icon} className="w-5 h-5" />
                          </div>
                        )}
                        <div className="flex-1 min-w-0">
                          <p
                            className={`text-xs font-semibold truncate transition-colors ${
                              isActive ? 'text-white' : 'text-zinc-200 group-hover:text-white'
                            }`}
                          >
                            {item.title}
                          </p>
                          <p className="text-[10px] text-[#888888] truncate mt-0.5">
                            {displaySubtitle}
                          </p>
                        </div>
                      </div>

                      {/* 3-dots playlist options menu (Share & Delete) */}
                      <div className="relative shrink-0">
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            setMenuPlaylistId((prev) => (prev === item.id ? null : item.id));
                          }}
                          className={`text-[#888888] hover:text-white p-1 rounded-md hover:bg-white/10 transition-all cursor-pointer ${
                            menuPlaylistId === item.id ? 'opacity-100 bg-white/10 text-white' : 'opacity-0 group-hover:opacity-100'
                          }`}
                          title="Playlist options"
                          aria-label="Playlist options"
                        >
                          <svg className="w-3.5 h-3.5 fill-current" viewBox="0 0 24 24">
                            <circle cx="12" cy="5" r="2" />
                            <circle cx="12" cy="12" r="2" />
                            <circle cx="12" cy="19" r="2" />
                          </svg>
                        </button>

                        {menuPlaylistId === item.id && (
                          <div
                            onClick={(e) => e.stopPropagation()}
                            className="absolute right-0 top-7 z-50 w-44 bg-[#18181f] border border-[#2c2c36] rounded-xl shadow-2xl p-1.5 space-y-0.5 text-xs animate-in fade-in zoom-in-95 duration-100"
                          >
                            <button
                              type="button"
                              onClick={(e) => handleSharePlaylist(item, e)}
                              className="w-full flex items-center gap-2 px-2.5 py-1.5 rounded-lg text-zinc-300 hover:text-white hover:bg-white/10 transition-colors cursor-pointer text-left font-medium"
                            >
                              <svg className="w-3.5 h-3.5 fill-none stroke-current" strokeWidth="2" viewBox="0 0 24 24">
                                <path strokeLinecap="round" strokeLinejoin="round" d="M8.684 13.342C8.886 12.938 9 12.482 9 12c0-.482-.114-.938-.316-1.342m0 2.684a3 3 0 110-2.684m0 2.684l6.632 3.316m-6.632-6l6.632-3.316m0 0a3 3 0 105.367-2.684 3 3 0 00-5.367 2.684zm0 9.316a3 3 0 105.368 2.684 3 3 0 00-5.368-2.684z" />
                              </svg>
                              <span>Share Playlist</span>
                            </button>

                            {!isLikedPlaylist && (
                              <button
                                type="button"
                                onClick={(e) => handleRemovePlaylist(item.id, e)}
                                className="w-full flex items-center gap-2 px-2.5 py-1.5 rounded-lg text-rose-400 hover:text-rose-300 hover:bg-rose-950/40 transition-colors cursor-pointer text-left font-medium"
                              >
                                <svg className="w-3.5 h-3.5 fill-none stroke-current" strokeWidth="2" viewBox="0 0 24 24">
                                  <path strokeLinecap="round" strokeLinejoin="round" d="M19 7l-.867 12.142A2 2 0 0116.138 21H7.862a2 2 0 01-1.995-1.858L5 7m5 4v6m4-6v6m1-10V4a1 1 0 00-1-1h-4a1 1 0 00-1 1v3M4 7h16" />
                                </svg>
                                <span>Delete Playlist</span>
                              </button>
                            )}
                          </div>
                        )}
                      </div>
                    </div>
                  );
                });
            })()}
          </div>

          {/* Upload Local Audio Button (Always available at bottom) */}
          <div className="pt-2 border-t border-[#202020] shrink-0">
            <input
              ref={fileInputRef}
              type="file"
              accept="audio/*"
              className="hidden"
              onChange={handleFileUpload}
            />
            <div
              onClick={() => fileInputRef.current?.click()}
              className="flex items-center gap-3 p-2 rounded-lg hover:bg-[#1a1a1a] cursor-pointer group transition-colors"
            >
              <div className="w-10 h-10 rounded-lg bg-[#1e1e1e] border border-[#2a2a2a] flex items-center justify-center text-zinc-400 shrink-0 shadow">
                <FolderIcon className="w-5 h-5" />
              </div>
              <div className="flex-1 min-w-0">
                <p className="text-xs font-semibold text-zinc-200 truncate group-hover:text-white transition-colors">
                  Upload Custom Audio
                </p>
                <p className="text-[10px] text-[#888888] truncate">Local File • .mp3, .wav, .flac</p>
              </div>
            </div>
          </div>

          {/* Legal / Policy Footer Links */}
          <div className="pt-2 px-2 flex items-center justify-center gap-2 text-[10px] text-zinc-500 shrink-0">
            <Link href="/privacy" className="hover:text-zinc-300 transition-colors">
              Privacy
            </Link>
            <span>•</span>
            <Link href="/terms" className="hover:text-zinc-300 transition-colors">
              Terms
            </Link>
            <span>•</span>
            <Link href="/credits" className="hover:text-zinc-300 transition-colors">
              Credits
            </Link>
          </div>
        </section>
      </aside>

      {/* Add Playlist Modal */}
      <AddSourceModal
        isOpen={isAddModalOpen}
        onClose={() => setIsAddModalOpen(false)}
        onSavePlaylist={handleSavePlaylist}
        onUploadLocalFile={(file) => {
          switchAdapter('local');
          loadCustomLocalFile(file);
        }}
      />

      {/* Share Toast Notification */}
      {toastMessage && (
        <div className="fixed bottom-24 left-1/2 -translate-x-1/2 z-[9999] px-4 py-2 rounded-xl bg-[#1e1e28] border border-white/20 text-white text-xs font-medium shadow-2xl flex items-center gap-2 animate-in fade-in slide-in-from-bottom-2 duration-150">
          <svg className="w-4 h-4 text-[var(--accent)]" viewBox="0 0 20 20" fill="currentColor">
            <path fillRule="evenodd" d="M16.707 5.293a1 1 0 010 1.414l-8 8a1 1 0 01-1.414 0l-4-4a1 1 0 011.414-1.414L8 12.586l7.293-7.293a1 1 0 011.414 0z" clipRule="evenodd" />
          </svg>
          <span>{toastMessage}</span>
        </div>
      )}
    </>
  );
}
