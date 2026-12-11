'use client';

import React, { useRef, useState } from 'react';
import Image from 'next/image';
import type { TrackInfo } from '@/types/playback';
import type { DeckFxState, DjFxType } from '@/lib/audio/dj-engine';
import { FolderIcon, PlayIcon, PauseIcon } from '@/components/common/MinimalIcons';

export interface HotCue {
  time: number;
  color: string;
}

export interface LoopState {
  active: boolean;
  start: number;
  end: number;
  beats: number;
}

export interface DjDeckPanelProps {
  deckId: 'A' | 'B';
  accentColor: string;
  track: TrackInfo | null;
  isPlaying: boolean;
  isLoading: boolean;
  error: string | null;
  currentTime: number;
  duration: number;
  bpm: number;
  playbackRate: number;
  mainCue: number | null;
  hotCues: (HotCue | null)[];
  loop: LoopState;
  fx: DeckFxState;
  viewMode: 'pro' | 'performance' | 'compact';
  onOpenSelector: () => void;
  onTogglePlay: () => void;
  onSeek: (secs: number) => void;
  onRateChange: (rate: number) => void;
  onNudge: (deltaRate: number | null) => void;
  onSyncBpm: () => void;
  onTapBpm: () => void;
  onMainCue: () => void;
  onSetMainCue: () => void;
  onHotCueClick: (idx: number) => void;
  onClearHotCue: (idx: number) => void;
  onTriggerLoop: (beats: number) => void;
  onToggleLoop: () => void;
  onScaleLoop: (factor: 0.5 | 2) => void;
  onFxChange: (next: DeckFxState) => void;
}

const CUE_COLORS = ['#38bdf8', '#f59e0b', '#10b981', '#ec4899'];
const LOOP_BEATS = [0.25, 0.5, 1, 2, 4, 8];
const FX_TYPES: { id: DjFxType; label: string }[] = [
  { id: 'echo', label: 'Echo' },
  { id: 'reverb', label: 'Reverb' },
  { id: 'flanger', label: 'Flanger' },
  { id: 'crush', label: 'Crush' },
];

function formatTime(secs: number): string {
  if (isNaN(secs) || secs < 0) return '0:00';
  const m = Math.floor(secs / 60);
  const s = Math.floor(secs % 60);
  return `${m}:${s < 10 ? '0' : ''}${s}`;
}

export default function DjDeckPanel({
  deckId,
  accentColor,
  track,
  isPlaying,
  isLoading,
  error,
  currentTime,
  duration,
  bpm,
  playbackRate,
  mainCue,
  hotCues,
  loop,
  fx,
  viewMode,
  onOpenSelector,
  onTogglePlay,
  onSeek,
  onRateChange,
  onNudge,
  onSyncBpm,
  onTapBpm,
  onMainCue,
  onSetMainCue,
  onHotCueClick,
  onClearHotCue,
  onTriggerLoop,
  onToggleLoop,
  onScaleLoop,
  onFxChange,
}: DjDeckPanelProps) {
  const isYoutube = track && track.source !== 'local';
  const effectiveBpm = (bpm * playbackRate).toFixed(1);
  const pitchPct = ((playbackRate - 1) * 100).toFixed(1);

  // Interactive vinyl jog scratch/scrub
  const jogRef = useRef<HTMLDivElement | null>(null);
  const dragStartX = useRef<number | null>(null);
  const dragStartTime = useRef<number>(0);
  const [isJogging, setIsJogging] = useState(false);

  const handleJogDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!track) return;
    dragStartX.current = e.clientX;
    dragStartTime.current = currentTime;
    setIsJogging(true);
    e.currentTarget.setPointerCapture(e.pointerId);
  };

  const handleJogMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (dragStartX.current === null || !track) return;
    const dx = e.clientX - dragStartX.current;
    onSeek(dragStartTime.current + dx * 0.05);
  };

  const handleJogUp = () => {
    dragStartX.current = null;
    setIsJogging(false);
  };

  return (
    <div className="flex flex-col bg-[#161619] border border-[#26262b] hover:border-[#36363e] rounded-2xl p-3.5 sm:p-4 transition-all shadow-xl relative overflow-hidden">
      {/* Top Bar: Deck Badge, BPM, Sync, Load */}
      <div className="flex items-center justify-between gap-2 mb-3">
        <div className="flex items-center gap-2">
          <span
            className="px-2.5 py-0.5 rounded-full text-[10px] font-black tracking-wider uppercase border"
            style={{
              backgroundColor: `${accentColor}18`,
              borderColor: `${accentColor}55`,
              color: accentColor,
            }}
          >
            DECK {deckId}
          </span>
          <div className="flex items-center gap-1 bg-[#1e1e23] border border-[#2e2e36] rounded-lg px-2 py-0.5">
            <span className="text-[11px] font-mono font-bold text-white">{effectiveBpm}</span>
            <span className="text-[9px] text-zinc-500 font-semibold">BPM</span>
          </div>
          <button
            type="button"
            onClick={onTapBpm}
            className="px-1.5 py-0.5 rounded bg-[#222228] hover:bg-[#2c2c34] text-[9px] font-bold text-zinc-300 border border-[#34343e] cursor-pointer"
            title="Tap to set BPM"
          >
            TAP
          </button>
          <button
            type="button"
            onClick={onSyncBpm}
            disabled={!track}
            className="px-2 py-0.5 rounded text-[9px] font-black tracking-wider uppercase border transition cursor-pointer disabled:opacity-40"
            style={{
              backgroundColor: `${accentColor}22`,
              borderColor: `${accentColor}66`,
              color: accentColor,
            }}
            title="Sync tempo to opposite deck"
          >
            SYNC
          </button>
        </div>

        <button
          type="button"
          onClick={onOpenSelector}
          className="flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-[#222228] hover:bg-[#2d2d35] text-zinc-300 hover:text-white border border-[#34343e] text-[11px] font-semibold transition-all cursor-pointer shrink-0"
        >
          <FolderIcon className="w-3.5 h-3.5" />
          <span>{track ? 'Swap' : 'Load'}</span>
        </button>
      </div>

      {/* Turntable + Pitch Fader Row */}
      <div className="flex items-center justify-center gap-3 sm:gap-4 my-1">
        {/* Vinyl Platter (Interactive Jog) */}
        <div
          ref={jogRef}
          onPointerDown={handleJogDown}
          onPointerMove={handleJogMove}
          onPointerUp={handleJogUp}
          onPointerCancel={handleJogUp}
          title={track ? 'Drag platter to scrub / scratch' : undefined}
          className={`relative select-none ${track ? 'cursor-grab active:cursor-grabbing' : ''}`}
        >
          <div
            className={`w-32 h-32 sm:w-40 sm:h-40 rounded-full relative flex items-center justify-center vinyl-grooves transition-shadow duration-300 ${
              isPlaying && !isJogging
                ? 'vinyl-rotating shadow-2xl shadow-black'
                : 'vinyl-paused'
            }`}
            style={{
              boxShadow: isPlaying
                ? `0 0 0 2px ${accentColor}66, 0 18px 36px rgba(0,0,0,0.75)`
                : '0 0 0 1px #2a2a30',
            }}
          >
            <div className="absolute inset-0 rounded-full vinyl-sheen-overlay pointer-events-none" />
            <div className="w-12 h-12 sm:w-14 sm:h-14 rounded-full relative overflow-hidden bg-gradient-to-br from-[#1a1a1a] to-[#0e0e0e] border-2 border-[#333333] flex items-center justify-center shadow-inner">
              {track?.artworkUrl ? (
                <Image
                  src={track.artworkUrl}
                  alt={track.title}
                  fill
                  className="object-cover"
                  unoptimized
                />
              ) : (
                <div className="flex flex-col items-center justify-center text-center p-1 pointer-events-none">
                  <span className="text-[9px] font-black tracking-wider uppercase leading-none" style={{ color: accentColor }}>
                    DECK {deckId}
                  </span>
                  <span className="text-[7px] text-[#666666] mt-0.5 font-mono">33 RPM</span>
                </div>
              )}
              <div className="absolute w-3 h-3 rounded-full bg-[#080808] border border-[#3a3a3a] z-20 pointer-events-none" />
            </div>
          </div>

          {/* Tone Arm */}
          <div
            className={`absolute top-0 right-1.5 w-1.5 h-14 bg-gradient-to-b from-[#666666] to-[#d4d4d8] rounded-full origin-top transition-transform duration-500 shadow-md pointer-events-none ${
              isPlaying ? 'rotate-16' : '-rotate-12'
            }`}
          />
        </div>

        {/* Vertical Tempo / Pitch Fader */}
        <div className="flex flex-col items-center gap-1.5 bg-[#121215] border border-[#26262c] rounded-xl px-2 py-2.5">
          <span className="text-[8px] font-bold uppercase tracking-wider text-zinc-500">PITCH</span>
          <input
            type="range"
            min={0.84}
            max={1.16}
            step={0.005}
            value={playbackRate}
            onChange={(e) => onRateChange(Number(e.target.value))}
            disabled={!track}
            className="h-24 w-2 accent-white cursor-pointer"
            style={{ writingMode: 'vertical-lr', direction: 'rtl' }}
            title="Tempo / Pitch Fader (±16%)"
          />
          <button
            type="button"
            onClick={() => onRateChange(1)}
            disabled={!track}
            className="text-[9px] font-mono font-bold px-1.5 py-0.5 rounded bg-[#1f1f25] hover:bg-[#2a2a32] text-zinc-300 cursor-pointer disabled:opacity-40"
            title="Reset pitch to 0%"
          >
            {Number(pitchPct) > 0 ? `+${pitchPct}%` : `${pitchPct}%`}
          </button>
          <div className="flex gap-1">
            <button
              type="button"
              onPointerDown={() => onNudge(-0.03)}
              onPointerUp={() => onNudge(null)}
              onPointerLeave={() => onNudge(null)}
              disabled={!track}
              className="px-1.5 py-0.5 rounded bg-[#222228] hover:bg-[#2e2e36] text-[9px] font-bold text-zinc-300 cursor-pointer disabled:opacity-40"
              title="Hold to nudge slower"
            >
              -
            </button>
            <button
              type="button"
              onPointerDown={() => onNudge(0.03)}
              onPointerUp={() => onNudge(null)}
              onPointerLeave={() => onNudge(null)}
              disabled={!track}
              className="px-1.5 py-0.5 rounded bg-[#222228] hover:bg-[#2e2e36] text-[9px] font-bold text-zinc-300 cursor-pointer disabled:opacity-40"
              title="Hold to nudge faster"
            >
              +
            </button>
          </div>
        </div>
      </div>

      {/* Track Info */}
      <div className="w-full text-center mt-1 px-1">
        <p className="text-xs font-bold text-white truncate">
          {track ? track.title : `Ready to Mix • Deck ${deckId}`}
        </p>
        <p className="text-[11px] text-zinc-400 truncate mt-0.5">
          {track ? track.artist : 'Click "Load" to choose a track'}
        </p>
      </div>

      {/* Progress / Seek */}
      <div className="w-full mt-2.5 space-y-1">
        <div className="flex items-center justify-between text-[10px] text-zinc-400 font-mono">
          <span>{formatTime(currentTime)}</span>
          <span className="text-zinc-500">-{formatTime(Math.max(0, duration - currentTime))}</span>
        </div>
        <input
          type="range"
          min={0}
          max={duration || 100}
          step={0.25}
          value={currentTime}
          onChange={(e) => onSeek(Number(e.target.value))}
          disabled={!track}
          className="w-full spotify-slider"
          title="Seek track"
        />
      </div>

      {/* Main Transport: CUE, -5s, PLAY/PAUSE, +5s */}
      <div className="flex items-center justify-center gap-2 mt-3">
        <button
          type="button"
          onClick={onMainCue}
          onContextMenu={(e) => {
            e.preventDefault();
            onSetMainCue();
          }}
          disabled={!track}
          className="px-2.5 h-8 rounded-lg bg-[#222228] hover:bg-[#2d2d35] text-amber-400 border border-amber-500/30 text-[10px] font-black tracking-wider uppercase cursor-pointer disabled:opacity-40"
          title="Click: Jump to Cue | Right-click: Set Cue here"
        >
          CUE {mainCue !== null ? formatTime(mainCue) : ''}
        </button>

        <button
          type="button"
          onClick={() => onSeek(currentTime - 5)}
          disabled={!track}
          className="w-8 h-8 rounded-lg bg-[#222228] hover:bg-[#2d2d35] text-zinc-300 border border-[#34343e] text-[10px] font-semibold cursor-pointer disabled:opacity-40"
        >
          -5s
        </button>

        <button
          type="button"
          onClick={onTogglePlay}
          className="w-11 h-11 rounded-full bg-white hover:bg-zinc-200 text-black font-bold flex items-center justify-center transition-transform hover:scale-105 active:scale-95 cursor-pointer shadow-lg"
          title={isPlaying ? `Pause Deck ${deckId}` : `Play Deck ${deckId}`}
        >
          {isLoading ? (
            <span className="w-4 h-4 border-2 border-black border-t-transparent rounded-full animate-spin" />
          ) : isPlaying ? (
            <PauseIcon className="w-4 h-4 fill-current" />
          ) : (
            <PlayIcon className="w-4 h-4 fill-current ml-0.5" />
          )}
        </button>

        <button
          type="button"
          onClick={() => onSeek(currentTime + 5)}
          disabled={!track}
          className="w-8 h-8 rounded-lg bg-[#222228] hover:bg-[#2d2d35] text-zinc-300 border border-[#34343e] text-[10px] font-semibold cursor-pointer disabled:opacity-40"
        >
          +5s
        </button>

        <button
          type="button"
          onClick={onSetMainCue}
          disabled={!track}
          className="px-2 h-8 rounded-lg bg-[#222228] hover:bg-[#2d2d35] text-zinc-300 border border-[#34343e] text-[9px] font-bold uppercase cursor-pointer disabled:opacity-40"
          title="Set main cue at current position"
        >
          SET
        </button>
      </div>

      {/* Hot Cues & Auto-Loop (Pro + Performance modes) */}
      {viewMode !== 'compact' && (
        <div className="mt-3 pt-3 border-t border-[#24242b] space-y-2.5">
          {/* 4 Hot Cue Pads */}
          <div>
            <div className="flex items-center justify-between text-[9px] font-bold uppercase tracking-wider text-zinc-500 mb-1">
              <span>Hot Cues</span>
              <span>Click to Set / Jump</span>
            </div>
            <div className="grid grid-cols-4 gap-1.5">
              {hotCues.map((cue, idx) => (
                <div key={idx} className="relative group">
                  <button
                    type="button"
                    disabled={!track}
                    onClick={() => onHotCueClick(idx)}
                    className="w-full py-1.5 rounded-lg text-[10px] font-bold border transition cursor-pointer disabled:opacity-35"
                    style={
                      cue
                        ? {
                            backgroundColor: `${CUE_COLORS[idx]}25`,
                            borderColor: CUE_COLORS[idx],
                            color: '#ffffff',
                          }
                        : {
                            backgroundColor: '#1d1d22',
                            borderColor: '#2e2e36',
                            color: '#71717a',
                          }
                    }
                  >
                    {cue ? formatTime(cue.time) : `CUE ${idx + 1}`}
                  </button>
                  {cue && (
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        onClearHotCue(idx);
                      }}
                      className="absolute -top-1 -right-1 w-3.5 h-3.5 rounded-full bg-zinc-900 border border-zinc-600 text-[8px] text-zinc-300 hidden group-hover:flex items-center justify-center cursor-pointer"
                      title="Clear Hot Cue"
                    >
                      ×
                    </button>
                  )}
                </div>
              ))}
            </div>
          </div>

          {/* Auto-Loop Section */}
          <div>
            <div className="flex items-center justify-between text-[9px] font-bold uppercase tracking-wider text-zinc-500 mb-1">
              <span>Auto Loop</span>
              <div className="flex items-center gap-1">
                <button
                  type="button"
                  disabled={!loop.active}
                  onClick={() => onScaleLoop(0.5)}
                  className="px-1.5 py-0.5 rounded bg-[#222228] text-zinc-300 hover:text-white disabled:opacity-35 cursor-pointer"
                >
                  /2
                </button>
                <button
                  type="button"
                  disabled={!loop.active}
                  onClick={() => onScaleLoop(2)}
                  className="px-1.5 py-0.5 rounded bg-[#222228] text-zinc-300 hover:text-white disabled:opacity-35 cursor-pointer"
                >
                  x2
                </button>
                <button
                  type="button"
                  disabled={!track}
                  onClick={onToggleLoop}
                  className={`px-2 py-0.5 rounded font-black cursor-pointer disabled:opacity-35 ${
                    loop.active
                      ? 'bg-emerald-500 text-black'
                      : 'bg-[#222228] text-zinc-400 hover:text-white'
                  }`}
                >
                  {loop.active ? 'LOOP ON' : 'LOOP'}
                </button>
              </div>
            </div>
            <div className="grid grid-cols-6 gap-1">
              {LOOP_BEATS.map((b) => (
                <button
                  key={b}
                  type="button"
                  disabled={!track}
                  onClick={() => onTriggerLoop(b)}
                  className={`py-1 rounded text-[10px] font-mono font-bold border transition cursor-pointer disabled:opacity-35 ${
                    loop.active && loop.beats === b
                      ? 'bg-emerald-500/25 border-emerald-400 text-emerald-300'
                      : 'bg-[#1d1d22] border-[#2e2e36] text-zinc-300 hover:border-zinc-500'
                  }`}
                >
                  {b < 1 ? `1/${1 / b}` : b}
                </button>
              ))}
            </div>
          </div>

          {/* Per-Deck FX Unit */}
          <div className="bg-[#121215] border border-[#24242b] rounded-xl p-2.5 space-y-2">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-1 flex-wrap">
                {FX_TYPES.map((item) => (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => onFxChange({ ...fx, type: item.id })}
                    className={`px-2 py-0.5 rounded text-[9px] font-bold uppercase cursor-pointer border transition ${
                      fx.type === item.id
                        ? 'bg-white/15 border-white/40 text-white'
                        : 'bg-[#1c1c22] border-[#2c2c34] text-zinc-400 hover:text-white'
                    }`}
                  >
                    {item.label}
                  </button>
                ))}
              </div>
              <button
                type="button"
                onClick={() => onFxChange({ ...fx, enabled: !fx.enabled })}
                className={`px-2.5 py-0.5 rounded text-[9px] font-black uppercase cursor-pointer border transition ${
                  fx.enabled
                    ? 'bg-amber-500 text-black border-amber-400'
                    : 'bg-[#222228] text-zinc-400 border-[#34343e]'
                }`}
              >
                {fx.enabled ? 'FX ON' : 'FX OFF'}
              </button>
            </div>
            <div className="grid grid-cols-2 gap-2 text-[9px] text-zinc-400">
              <label className="flex items-center gap-1.5">
                <span className="w-7">WET</span>
                <input
                  type="range"
                  min={0}
                  max={1}
                  step={0.02}
                  value={fx.wet}
                  onChange={(e) => onFxChange({ ...fx, wet: Number(e.target.value) })}
                  className="flex-1 accent-amber-400"
                />
              </label>
              <label className="flex items-center gap-1.5">
                <span className="w-7">PRM</span>
                <input
                  type="range"
                  min={0}
                  max={1}
                  step={0.02}
                  value={fx.param}
                  onChange={(e) => onFxChange({ ...fx, param: Number(e.target.value) })}
                  className="flex-1 accent-amber-400"
                />
              </label>
            </div>
            {isYoutube && (
              <p className="text-[9px] text-zinc-500">
                Note: Web Audio EQ/FX applies to local/direct audio tracks; YouTube decks support pitch, cues, loops, sync &amp; crossfader.
              </p>
            )}
          </div>
        </div>
      )}

      {error && <p className="text-[10px] text-rose-400 mt-1.5 text-center font-semibold">{error}</p>}
    </div>
  );
}

