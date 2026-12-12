'use client';

import React, { useEffect, useState, Suspense } from 'react';
import { useSearchParams } from 'next/navigation';
import {
  listenMiniplayerState,
  sendMiniplayerCmd,
  type MiniplayerSyncState,
} from '@/lib/desktop';

function formatTime(secs: number): string {
  if (!secs || isNaN(secs) || secs < 0) return '0:00';
  const m = Math.floor(secs / 60);
  const s = Math.floor(secs % 60);
  return `${m}:${s < 10 ? '0' : ''}${s}`;
}

function MiniplayerContent() {
  const searchParams = useSearchParams();
  const initialStyle = searchParams.get('style') || 'normal';

  const [state, setState] = useState<MiniplayerSyncState>({
    title: 'MyuJiku',
    artist: 'Ready to play',
    artworkUrl: '',
    isPlaying: false,
    currentTime: 0,
    duration: 0,
    style: initialStyle,
  });

  useEffect(() => {
    document.documentElement.classList.add('miniplayer-transparent');
    document.documentElement.style.setProperty('background', 'transparent', 'important');
    document.body.style.setProperty('background', 'transparent', 'important');

    let unlisten: (() => void) | undefined;
    listenMiniplayerState((next) => {
      setState(next);
    }).then((fn) => {
      unlisten = fn;
      void sendMiniplayerCmd({ cmd: 'ready' });
    });

    return () => {
      if (unlisten) unlisten();
    };
  }, []);

  const mode = state.style || initialStyle;
  const pct = state.duration > 0 ? Math.min(100, (state.currentTime / state.duration) * 100) : 0;

  if (mode === 'dynamic_island') {
    return (
      <div className="w-screen h-screen bg-transparent flex items-start justify-center pt-2 px-2 select-none">
        <div
          data-tauri-drag-region
          className="group relative flex items-center gap-3 px-3.5 py-2 rounded-full bg-zinc-950/92 border border-white/15 shadow-2xl backdrop-blur-xl text-white min-w-[270px] max-w-[390px] transition-all"
        >
          <div className="w-8 h-8 rounded-full overflow-hidden bg-zinc-800 shrink-0 pointer-events-none">
            {state.artworkUrl ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img src={state.artworkUrl} alt={state.title} className="w-full h-full object-cover" />
            ) : null}
          </div>
          <div className="min-w-0 flex-1 pointer-events-none">
            <p className="text-xs font-bold truncate">{state.title}</p>
            <p className="text-[10px] text-zinc-400 truncate">{state.artist}</p>
          </div>
          <div className="flex items-center gap-1.5 shrink-0" data-no-drag>
            <button
              type="button"
              onClick={() => void sendMiniplayerCmd({ cmd: 'previous' })}
              className="w-7 h-7 rounded-full hover:bg-white/10 flex items-center justify-center cursor-pointer"
              aria-label="Previous"
            >
              <svg className="w-3.5 h-3.5" viewBox="0 0 24 24" fill="currentColor">
                <path d="M6 6h2v12H6zm3.5 6l8.5 6V6z" />
              </svg>
            </button>
            <button
              type="button"
              onClick={() => void sendMiniplayerCmd({ cmd: 'togglePlay' })}
              className="w-7 h-7 rounded-full bg-white text-black flex items-center justify-center cursor-pointer"
              aria-label={state.isPlaying ? 'Pause' : 'Play'}
            >
              {state.isPlaying ? (
                <svg className="w-3.5 h-3.5" viewBox="0 0 24 24" fill="currentColor">
                  <path d="M6 5h4v14H6zm8 0h4v14h-4z" />
                </svg>
              ) : (
                <svg className="w-3.5 h-3.5 ml-0.5" viewBox="0 0 24 24" fill="currentColor">
                  <path d="M8 5v14l11-7z" />
                </svg>
              )}
            </button>
            <button
              type="button"
              onClick={() => void sendMiniplayerCmd({ cmd: 'next' })}
              className="w-7 h-7 rounded-full hover:bg-white/10 flex items-center justify-center cursor-pointer"
              aria-label="Next"
            >
              <svg className="w-3.5 h-3.5" viewBox="0 0 24 24" fill="currentColor">
                <path d="M6 18l8.5-6L6 6v12zM16 6v12h2V6h-2z" />
              </svg>
            </button>
            <button
              type="button"
              onClick={() => void sendMiniplayerCmd({ cmd: 'expand' })}
              className="w-7 h-7 rounded-full hover:bg-white/10 flex items-center justify-center text-zinc-400 hover:text-white cursor-pointer"
              aria-label="Restore"
              title="Restore full window"
            >
              <svg className="w-3.5 h-3.5" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                <polyline points="15 3 21 3 21 9" />
                <polyline points="9 21 3 21 3 15" />
                <line x1="21" y1="3" x2="14" y2="10" />
                <line x1="3" y1="21" x2="10" y2="14" />
              </svg>
            </button>
          </div>
        </div>
      </div>
    );
  }

  if (mode === 'scroll_wheel') {
    return (
      <div className="w-screen h-screen bg-transparent flex items-center gap-3 px-2 select-none">
        <div
          data-tauri-drag-region
          className="w-24 h-24 rounded-full bg-zinc-950/92 border border-white/15 shadow-2xl flex items-center justify-center relative shrink-0"
        >
          <button
            type="button"
            onClick={() => void sendMiniplayerCmd({ cmd: 'togglePlay' })}
            className="w-12 h-12 rounded-full overflow-hidden bg-zinc-800 border border-white/20 flex items-center justify-center cursor-pointer relative"
            title={state.isPlaying ? 'Pause' : 'Play'}
          >
            {state.artworkUrl ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img src={state.artworkUrl} alt={state.title} className="w-full h-full object-cover opacity-80" />
            ) : null}
            <span className="absolute inset-0 flex items-center justify-center bg-black/35 text-white">
              {state.isPlaying ? (
                <svg className="w-4 h-4" viewBox="0 0 24 24" fill="currentColor">
                  <path d="M6 5h4v14H6zm8 0h4v14h-4z" />
                </svg>
              ) : (
                <svg className="w-4 h-4 ml-0.5" viewBox="0 0 24 24" fill="currentColor">
                  <path d="M8 5v14l11-7z" />
                </svg>
              )}
            </span>
          </button>
          <button
            type="button"
            onClick={() => void sendMiniplayerCmd({ cmd: 'next' })}
            className="absolute right-1 top-1/2 -translate-y-1/2 w-5 h-5 rounded-full bg-white/10 text-white flex items-center justify-center text-[10px] cursor-pointer"
            title="Next"
          >
            ›
          </button>
          <button
            type="button"
            onClick={() => void sendMiniplayerCmd({ cmd: 'previous' })}
            className="absolute left-1 top-1/2 -translate-y-1/2 w-5 h-5 rounded-full bg-white/10 text-white flex items-center justify-center text-[10px] cursor-pointer"
            title="Previous"
          >
            ‹
          </button>
        </div>

        <div
          data-tauri-drag-region
          className="flex-1 min-w-0 px-3 py-2 rounded-2xl bg-zinc-950/90 border border-white/15 text-white flex items-center justify-between gap-2 shadow-xl"
        >
          <div className="min-w-0 pointer-events-none">
            <p className="text-xs font-bold truncate">{state.title}</p>
            <p className="text-[10px] text-zinc-400 truncate">{state.artist}</p>
          </div>
          <button
            type="button"
            onClick={() => void sendMiniplayerCmd({ cmd: 'expand' })}
            className="w-6 h-6 rounded-full hover:bg-white/10 flex items-center justify-center text-zinc-400 hover:text-white shrink-0 cursor-pointer"
            title="Restore"
          >
            ✕
          </button>
        </div>
      </div>
    );
  }

  if (mode === 'subtle_lyrics') {
    return (
      <div className="w-screen h-screen bg-transparent flex items-center justify-center px-2 select-none">
        <div
          data-tauri-drag-region
          className="w-full px-4 py-2.5 rounded-2xl bg-zinc-950/88 border border-white/15 backdrop-blur-xl text-white flex items-center gap-3 shadow-2xl"
        >
          <div className="w-9 h-9 rounded-lg overflow-hidden bg-zinc-800 shrink-0 pointer-events-none">
            {state.artworkUrl ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img src={state.artworkUrl} alt={state.title} className="w-full h-full object-cover" />
            ) : null}
          </div>
          <div className="min-w-0 flex-1 pointer-events-none">
            <p className="text-xs font-bold truncate">{state.title}</p>
            <p className="text-[11px] text-zinc-400 truncate">{state.artist}</p>
          </div>
          <button
            type="button"
            onClick={() => void sendMiniplayerCmd({ cmd: 'togglePlay' })}
            className="w-8 h-8 rounded-full bg-white text-black flex items-center justify-center shrink-0 cursor-pointer"
          >
            {state.isPlaying ? '❚❚' : '▶'}
          </button>
          <button
            type="button"
            onClick={() => void sendMiniplayerCmd({ cmd: 'expand' })}
            className="w-7 h-7 rounded-full hover:bg-white/10 text-zinc-400 hover:text-white flex items-center justify-center shrink-0 cursor-pointer"
          >
            ↗
          </button>
        </div>
      </div>
    );
  }

  // Default: Normal Card
  return (
    <div className="w-screen h-screen bg-transparent p-2 select-none">
      <div
        data-tauri-drag-region
        className="w-full h-full rounded-2xl bg-zinc-950/95 border border-white/15 shadow-2xl text-white p-4 flex flex-col justify-between"
      >
        <div className="flex items-center gap-3">
          <div className="w-14 h-14 rounded-xl overflow-hidden bg-zinc-800 shrink-0 pointer-events-none">
            {state.artworkUrl ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img src={state.artworkUrl} alt={state.title} className="w-full h-full object-cover" />
            ) : null}
          </div>
          <div className="min-w-0 flex-1 pointer-events-none">
            <p className="text-sm font-bold truncate">{state.title}</p>
            <p className="text-xs text-zinc-400 truncate">{state.artist}</p>
          </div>
          <button
            type="button"
            onClick={() => void sendMiniplayerCmd({ cmd: 'expand' })}
            className="px-2.5 py-1 rounded-lg bg-white/10 hover:bg-white/20 text-xs font-semibold cursor-pointer shrink-0"
          >
            Expand
          </button>
        </div>

        <div className="space-y-2">
          <div className="w-full h-1 bg-white/15 rounded-full overflow-hidden">
            <div className="h-full bg-white rounded-full transition-all" style={{ width: `${pct}%` }} />
          </div>
          <div className="flex items-center justify-between text-[10px] text-zinc-400">
            <span>{formatTime(state.currentTime)}</span>
            <div className="flex items-center gap-3 text-white">
              <button
                type="button"
                onClick={() => void sendMiniplayerCmd({ cmd: 'previous' })}
                className="p-1.5 rounded-full hover:bg-white/10 cursor-pointer"
              >
                ⏮
              </button>
              <button
                type="button"
                onClick={() => void sendMiniplayerCmd({ cmd: 'togglePlay' })}
                className="w-8 h-8 rounded-full bg-white text-black font-bold flex items-center justify-center cursor-pointer"
              >
                {state.isPlaying ? '❚❚' : '▶'}
              </button>
              <button
                type="button"
                onClick={() => void sendMiniplayerCmd({ cmd: 'next' })}
                className="p-1.5 rounded-full hover:bg-white/10 cursor-pointer"
              >
                ⏭
              </button>
            </div>
            <span>{formatTime(state.duration)}</span>
          </div>
        </div>
      </div>
    </div>
  );
}

export default function MiniplayerPage() {
  return (
    <Suspense fallback={null}>
      <MiniplayerContent />
    </Suspense>
  );
}

