'use client';

import React, { useEffect, useState } from 'react';
import dynamic from 'next/dynamic';
import { useRadio } from '@/context/RadioContext';
import { useRoom } from '@/context/RoomContext';
import { usePlayback } from '@/context/PlaybackContext';
import { useSettings } from '@/lib/settings/useSettings';
import { AM_MAX, AM_MIN, AM_STEP, FM_MAX, FM_MIN, FM_STEP } from '@/lib/radio/stations';
import { isMetadataLyricsEligible, lookupLiveRadioLyrics, type LiveRadioLyricLine } from '@/lib/radio/live-lyrics';
import RadioStationsDrawer from './RadioStationsDrawer';
import PlacesExplorer from './PlacesExplorer';

const RadioStage3D = dynamic(() => import('./RadioStage3D'), {
  ssr: false,
  loading: () => (
    <div className="w-full h-[380px] sm:h-[440px] rounded-2xl bg-black border border-white/10 flex items-center justify-center text-xs text-zinc-400">
      Loading 3D Radio...
    </div>
  ),
});

export default function RadioView() {
  const {
    powerOn,
    band,
    frequency,
    reception,
    activeStation,
    weakSignal,
    presets,
    countries,
    popularDots,
    selectedPlace,
    streamStatus,
    icyMeta,
    liveNotice,
    rjCaption,
    isRjSpeaking,
    lastAnnouncement,
    setRadioActive,
    togglePower,
    setBand,
    selectPlace,
    searchStationsByName,
    tuneToFrequency,
    scanNext,
    scanWorld,
    toggleLiveMuteOrPause,
    savePreset,
    recallPreset,
  } = useRadio();

  const { settings, updateSettings } = useSettings();
  const playback = usePlayback();
  const roomContext = useRoom();
  const isInRoom = Boolean(roomContext?.room && roomContext?.roomStatus === 'connected');

  const [drawerOpen, setDrawerOpen] = useState(true);
  const [viewMode, setViewMode] = useState<'split' | 'globe' | 'radio'>('split');
  const [logoErrorUrl, setLogoErrorUrl] = useState<string | null>(null);
  const [showLiveLyrics, setShowLiveLyrics] = useState(false);
  const [liveLyricsLoading, setLiveLyricsLoading] = useState(false);
  const [liveLyricsLines, setLiveLyricsLines] = useState<LiveRadioLyricLine[]>([]);
  const [liveLyricsSynced, setLiveLyricsSynced] = useState(false);
  const [liveLyricsPlain, setLiveLyricsPlain] = useState<string | null>(null);
  const [liveLyricsOffset, setLiveLyricsOffset] = useState(0);
  const [liveLyricsSpeed, setLiveLyricsSpeed] = useState(1.0);
  const [liveLyricsElapsed, setLiveLyricsElapsed] = useState(0);
  const simpleControls = settings.radio.simpleControls;

  const currentSongEligible = Boolean(
    activeStation?.isReal && isMetadataLyricsEligible(icyMeta?.title, icyMeta?.artist)
  );

  // Fetch LRCLIB lyrics when live radio lyrics toggle is ON and ICY metadata updates
  useEffect(() => {
    if (!showLiveLyrics || !activeStation?.isReal || !icyMeta?.title || !currentSongEligible) {
      queueMicrotask(() => {
        setLiveLyricsLines([]);
        setLiveLyricsPlain(null);
        setLiveLyricsElapsed(0);
      });
      return;
    }
    let cancelled = false;
    queueMicrotask(() => {
      if (cancelled) return;
      setLiveLyricsLoading(true);
      setLiveLyricsElapsed(0);
    });
    void lookupLiveRadioLyrics(icyMeta.title, icyMeta.artist).then((res) => {
      if (cancelled) return;
      setLiveLyricsLoading(false);
      if (!res) {
        setLiveLyricsLines([]);
        setLiveLyricsSynced(false);
        setLiveLyricsPlain(null);
        return;
      }
      setLiveLyricsLines(res.lines);
      setLiveLyricsSynced(res.synced);
      setLiveLyricsPlain(res.plainText);
    });
    return () => {
      cancelled = true;
    };
  }, [showLiveLyrics, activeStation?.id, activeStation?.isReal, icyMeta?.title, icyMeta?.artist, currentSongEligible]);

  // Approximate elapsed timer for synced live-radio lyrics
  useEffect(() => {
    if (!showLiveLyrics || !liveLyricsSynced || liveLyricsLines.length === 0) return;
    const interval = setInterval(() => {
      setLiveLyricsElapsed((prev) => prev + 0.5 * liveLyricsSpeed);
    }, 500);
    return () => clearInterval(interval);
  }, [showLiveLyrics, liveLyricsSynced, liveLyricsLines.length, liveLyricsSpeed]);

  useEffect(() => {
    setRadioActive(true);
    return () => setRadioActive(false);
  }, [setRadioActive]);

  // Keyboard support for radio tuning & power
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement || e.target instanceof HTMLSelectElement) {
        return;
      }
      const step = band === 'FM' ? (e.shiftKey ? 0.1 : 0.2) : (e.shiftKey ? 10 : 20);
      if (e.key === 'ArrowRight') {
        e.preventDefault();
        tuneToFrequency(frequency + step, { snap: !e.shiftKey });
      } else if (e.key === 'ArrowLeft') {
        e.preventDefault();
        tuneToFrequency(frequency - step, { snap: !e.shiftKey });
      } else if (e.key === 'Home') {
        e.preventDefault();
        tuneToFrequency(band === 'FM' ? FM_MIN : AM_MIN);
      } else if (e.key === 'End') {
        e.preventDefault();
        tuneToFrequency(band === 'FM' ? FM_MAX : AM_MAX);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [band, frequency, tuneToFrequency]);

  if (isInRoom) {
    return (
      <section className="w-full min-h-[460px] bg-black rounded-2xl border border-white/10 flex flex-col items-center justify-center p-8 text-center gap-3">
        <span className="px-2.5 py-1 rounded-full bg-amber-500/15 border border-amber-500/30 text-amber-300 text-xs font-bold uppercase tracking-wider">
          Listen Together Active
        </span>
        <h2 className="text-lg font-bold text-white">Radio is disabled inside Listen Together rooms</h2>
        <p className="text-xs text-zinc-400 max-w-md">
          Leave your current Listen Together room to tune into live FM/AM stations.
        </p>
      </section>
    );
  }

  return (
    <section
      aria-label="Interactive Radio"
      className="w-full flex-1 bg-black rounded-2xl border border-[#1f1f27] p-4 sm:p-6 flex flex-col gap-4"
    >
      {/* Screen-reader live region */}
      <div className="sr-only" aria-live="polite">
        {lastAnnouncement}
      </div>

      {/* Top Bar */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2.5">
          <span
            className={`px-2 py-0.5 rounded-full text-[10px] font-bold uppercase tracking-wider border ${
              powerOn
                ? 'bg-red-500/15 text-red-300 border-red-500/40'
                : 'bg-zinc-800 text-zinc-400 border-zinc-700'
            }`}
          >
            {powerOn ? 'On Air' : 'Standby'}
          </span>
          <span className="font-mono text-sm font-bold text-white">
            {band === 'FM' ? `${frequency.toFixed(1)} MHz` : `${frequency} kHz`}
          </span>
          <span className="text-xs text-zinc-400 truncate max-w-[220px]">
            {activeStation ? activeStation.name : 'Between stations (static)'}
          </span>
          {weakSignal && (
            <span className="px-2 py-0.5 rounded bg-amber-500/15 text-amber-300 text-[10px] font-semibold">
              Weak signal
            </span>
          )}
        </div>

        <div className="flex items-center gap-2">
          <div className="inline-flex rounded-lg bg-white/5 border border-white/10 p-0.5 text-[11px]">
            {([
              { id: 'globe', label: 'Globe' },
              { id: 'radio', label: 'Radio' },
              { id: 'split', label: 'Split' },
            ] as const).map((m) => (
              <button
                key={m.id}
                type="button"
                onClick={() => setViewMode(m.id)}
                className={`px-2.5 py-0.5 rounded font-semibold cursor-pointer ${
                  viewMode === m.id
                    ? 'bg-[var(--accent)] text-[var(--accent-contrast)]'
                    : 'text-zinc-300 hover:text-white'
                }`}
              >
                {m.label}
              </button>
            ))}
          </div>
          <button
            type="button"
            onClick={() => updateSettings('radio', { simpleControls: !simpleControls })}
            className={`px-2.5 py-1 rounded-lg text-[11px] font-semibold border cursor-pointer ${
              simpleControls
                ? 'bg-[var(--accent)] text-black border-[var(--accent)]'
                : 'bg-white/5 text-zinc-300 border-white/10 hover:bg-white/10'
            }`}
          >
            Simple controls
          </button>
          <button
            type="button"
            onClick={() => setDrawerOpen((v) => !v)}
            className="px-2.5 py-1 rounded-lg text-[11px] font-semibold bg-white/5 text-zinc-300 border border-white/10 hover:bg-white/10 cursor-pointer"
          >
            {drawerOpen ? 'Hide Stations' : 'Stations'}
          </button>
        </div>
      </div>

      {/* Main Stage + Stations Drawer */}
      <div className="flex flex-col lg:flex-row gap-4 items-stretch">
        <div className="flex-1 flex flex-col gap-3 min-w-0">
          {(viewMode === 'globe' || viewMode === 'split') && (
            <PlacesExplorer
              countries={countries}
              stations={popularDots}
              selectedPlace={selectedPlace}
              quality3d={settings.radio.quality3d}
              onSelectPlace={(place, tuneNow) => {
                selectPlace(place, Boolean(tuneNow));
                setDrawerOpen(true);
              }}
              onTuneToPlace={(place) => {
                selectPlace(place, true);
                if (viewMode === 'globe') setViewMode('radio');
              }}
              onSearchStationName={(name) => {
                void searchStationsByName(name);
                setDrawerOpen(true);
              }}
            />
          )}

          {(viewMode === 'radio' || viewMode === 'split') && (
            <RadioStage3D />
          )}

          {/* Slim On-Air Card & Live Status */}
          <div className="p-3.5 rounded-xl bg-[#0e0e12] border border-[#22222b] flex flex-col gap-3">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
            <div className="flex items-start gap-3 min-w-0 flex-1">
              {activeStation?.isReal && (
                <div className="w-11 h-11 rounded-lg bg-[#16161d] border border-white/10 shrink-0 overflow-hidden flex items-center justify-center">
                  {activeStation.favicon && logoErrorUrl !== activeStation.favicon ? (
                    <img
                      src={activeStation.favicon}
                      alt={activeStation.name}
                      className="w-full h-full object-cover"
                      onError={() => setLogoErrorUrl(activeStation.favicon || null)}
                    />
                  ) : (
                    <svg className="w-5 h-5 text-zinc-400" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8">
                      <circle cx="12" cy="12" r="2" />
                      <path d="M16.24 7.76a6 6 0 0 1 0 8.49m-8.48-.01a6 6 0 0 1 0-8.49m11.31-2.82a10 10 0 0 1 0 14.14m-14.14 0a10 10 0 0 1 0-14.14" />
                    </svg>
                  )}
                </div>
              )}
              <div className="min-w-0 flex-1">
              <div className="flex flex-wrap items-center gap-2">
                <span className="text-[10px] font-bold uppercase tracking-wider text-[var(--accent)]">
                  {activeStation ? `${activeStation.name} (${activeStation.tag})` : 'Static'}
                </span>
                {activeStation?.isReal && (
                  <span className="px-1.5 py-0.5 rounded bg-emerald-500/15 border border-emerald-500/35 text-emerald-300 text-[9px] font-bold uppercase">
                    Real station
                  </span>
                )}
                {activeStation?.isReal && (
                  <span className="px-1.5 py-0.5 rounded bg-white/10 text-zinc-200 text-[9px] font-mono uppercase">
                    {streamStatus}
                  </span>
                )}
                {activeStation?.bitrate ? (
                  <span className="px-1.5 py-0.5 rounded bg-white/5 text-zinc-300 text-[9px] font-mono">
                    {activeStation.bitrate} kbps{activeStation.codec ? ` · ${activeStation.codec}` : ''}
                  </span>
                ) : null}
                <span className="text-[10px] text-zinc-500 font-mono">
                  Signal {Math.round(reception.signal * 100)}%
                </span>
                {activeStation?.isPersonal && isRjSpeaking && (
                  <span className="px-1.5 py-0.5 rounded bg-amber-500/20 text-amber-300 text-[9px] font-bold uppercase">
                    RJ Live
                  </span>
                )}
              </div>
              <p className="text-xs font-semibold text-white truncate mt-0.5">
                {activeStation?.isReal
                  ? icyMeta?.title
                    ? `${icyMeta.artist ? `${icyMeta.artist} — ` : ''}${icyMeta.title}`
                    : `${activeStation.name}${activeStation.countryCode ? ` · ${activeStation.countryCode}` : ''}`
                  : playback.currentTrack
                  ? `${playback.currentTrack.title} — ${playback.currentTrack.artist}`
                  : 'Tune to a station to listen'}
              </p>
              {activeStation?.isReal && activeStation.tags && activeStation.tags.length > 0 && (
                <div className="flex flex-wrap gap-1 mt-1">
                  {activeStation.tags.slice(0, 4).map((tag) => (
                    <span key={tag} className="px-1.5 py-0.5 rounded bg-white/5 text-[9px] text-zinc-400">
                      {tag}
                    </span>
                  ))}
                </div>
              )}
              {liveNotice && (
                <p className="text-[11px] text-amber-300 mt-1">{liveNotice}</p>
              )}
              {activeStation?.isPersonal && settings.radio.rjCaptions && rjCaption && (
                <p className="text-[11px] text-amber-200/90 mt-1 italic">{rjCaption}</p>
              )}
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-1.5 shrink-0">
              {activeStation?.isReal && icyMeta?.title && (
                <button
                  type="button"
                  onClick={() => {
                    const query = `${icyMeta.artist ? `${icyMeta.artist} ` : ''}${icyMeta.title}`;
                    window.dispatchEvent(new CustomEvent('myujiku:search', { detail: { query } }));
                  }}
                  className="px-2.5 py-1 rounded-lg bg-white/5 hover:bg-white/15 border border-white/10 text-xs font-semibold text-zinc-200 cursor-pointer"
                >
                  Find this song
                </button>
              )}
              {activeStation?.isReal && (
                <button
                  type="button"
                  onClick={() => setShowLiveLyrics((v) => !v)}
                  className={`px-2.5 py-1 rounded-lg border text-xs font-semibold cursor-pointer ${
                    showLiveLyrics
                      ? 'bg-[var(--accent)]/20 border-[var(--accent)]/50 text-white'
                      : 'bg-white/5 border-white/10 text-zinc-300 hover:bg-white/10'
                  }`}
                >
                  {showLiveLyrics ? 'Hide lyrics' : 'Lyrics'}
                </button>
              )}
              {activeStation?.isReal && (
                <button
                  type="button"
                  onClick={toggleLiveMuteOrPause}
                  className="px-2.5 py-1 rounded-lg bg-white/10 hover:bg-white/15 text-xs font-semibold text-white cursor-pointer"
                >
                  {playback.isMuted ? 'Unmute' : 'Mute'}
                </button>
              )}
              <button
                type="button"
                onClick={scanWorld}
                className="px-2.5 py-1 rounded-lg bg-cyan-500/15 hover:bg-cyan-500/25 border border-cyan-400/30 text-xs font-semibold text-cyan-200 cursor-pointer"
              >
                Scan the world
              </button>
            </div>
          </div>

          {showLiveLyrics && activeStation?.isReal && (
            <div className="pt-2.5 border-t border-white/10 space-y-2">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <span className="text-[11px] font-semibold text-zinc-200">
                    Lyrics for current song
                  </span>
                  <span className="px-1.5 py-0.5 rounded bg-amber-500/15 border border-amber-500/30 text-amber-300 text-[9px] font-bold uppercase">
                    Approximate
                  </span>
                </div>
                <div className="flex items-center gap-1.5 text-[10px] font-mono text-zinc-300">
                  <button
                    type="button"
                    onClick={() => setLiveLyricsOffset((o) => Number((o - 0.5).toFixed(1)))}
                    className="px-1.5 py-0.5 rounded bg-white/5 hover:bg-white/10 cursor-pointer"
                  >
                    -0.5s
                  </button>
                  <span>{liveLyricsOffset >= 0 ? `+${liveLyricsOffset.toFixed(1)}s` : `${liveLyricsOffset.toFixed(1)}s`}</span>
                  <button
                    type="button"
                    onClick={() => setLiveLyricsOffset((o) => Number((o + 0.5).toFixed(1)))}
                    className="px-1.5 py-0.5 rounded bg-white/5 hover:bg-white/10 cursor-pointer"
                  >
                    +0.5s
                  </button>
                  <button
                    type="button"
                    onClick={() => setLiveLyricsSpeed((s) => (s === 1 ? 1.1 : s === 1.1 ? 0.9 : 1))}
                    className="px-1.5 py-0.5 rounded bg-white/5 hover:bg-white/10 cursor-pointer"
                  >
                    {liveLyricsSpeed.toFixed(1)}x
                  </button>
                </div>
              </div>

              {!currentSongEligible ? (
                <p className="text-[11px] text-zinc-400">
                  Waiting for song metadata (station title or talk segments are skipped).
                </p>
              ) : liveLyricsLoading ? (
                <p className="text-[11px] text-zinc-400">Searching LRCLIB...</p>
              ) : liveLyricsLines.length > 0 ? (
                <div className="max-h-36 overflow-y-auto space-y-1 pr-1 text-xs">
                  {liveLyricsLines.map((line, idx) => {
                    const effectiveTime = liveLyricsElapsed + liveLyricsOffset;
                    const nextTime = liveLyricsLines[idx + 1]?.time ?? Infinity;
                    const isCurrent = liveLyricsSynced && effectiveTime >= line.time && effectiveTime < nextTime;
                    return (
                      <p
                        key={`${line.time}-${idx}`}
                        className={isCurrent ? 'text-white font-semibold' : 'text-zinc-400'}
                      >
                        {line.text || '...'}
                      </p>
                    );
                  })}
                </div>
              ) : liveLyricsPlain ? (
                <p className="max-h-36 overflow-y-auto text-xs text-zinc-300 whitespace-pre-line">
                  {liveLyricsPlain}
                </p>
              ) : (
                <p className="text-[11px] text-zinc-400">No lyrics found on LRCLIB for this track.</p>
              )}
            </div>
          )}
          </div>

          {/* Simple Accessible Controls */}
          {simpleControls && (
            <div className="p-3.5 rounded-xl bg-[#111116] border border-[#24242e] space-y-3">
              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={togglePower}
                  aria-label="Power toggle"
                  className={`px-3 py-1.5 rounded-lg text-xs font-bold cursor-pointer border ${
                    powerOn
                      ? 'bg-emerald-500/20 text-emerald-300 border-emerald-500/40'
                      : 'bg-zinc-800 text-zinc-300 border-zinc-700'
                  }`}
                >
                  {powerOn ? 'Power ON' : 'Power OFF'}
                </button>
                <button
                  type="button"
                  onClick={() => setBand(band === 'FM' ? 'AM' : 'FM')}
                  className="px-3 py-1.5 rounded-lg text-xs font-bold bg-white/5 text-white border border-white/10 cursor-pointer"
                >
                  Band: {band}
                </button>
                <button
                  type="button"
                  onClick={() => scanNext(-1)}
                  className="px-3 py-1.5 rounded-lg text-xs font-semibold bg-white/5 text-zinc-200 border border-white/10 cursor-pointer"
                >
                  Scan Back
                </button>
                <button
                  type="button"
                  onClick={() => scanNext(1)}
                  className="px-3 py-1.5 rounded-lg text-xs font-semibold bg-white/5 text-zinc-200 border border-white/10 cursor-pointer"
                >
                  Scan Forward
                </button>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <label className="space-y-1 text-[11px] text-zinc-300">
                  <span>Tuning ({band === 'FM' ? `${frequency.toFixed(1)} MHz` : `${frequency} kHz`})</span>
                  <input
                    type="range"
                    min={band === 'FM' ? FM_MIN : AM_MIN}
                    max={band === 'FM' ? FM_MAX : AM_MAX}
                    step={band === 'FM' ? FM_STEP : AM_STEP}
                    value={frequency}
                    onChange={(e) => tuneToFrequency(parseFloat(e.target.value), { snap: true })}
                    aria-label="Tuning frequency"
                    className="w-full accent-[var(--accent)] cursor-pointer"
                  />
                </label>
                <label className="space-y-1 text-[11px] text-zinc-300">
                  <span>Volume ({Math.round(playback.volume * 100)}%)</span>
                  <input
                    type="range"
                    min={0}
                    max={1}
                    step={0.01}
                    value={playback.volume}
                    onChange={(e) => playback.setVolume(parseFloat(e.target.value))}
                    aria-label="Radio volume"
                    className="w-full accent-[var(--accent)] cursor-pointer"
                  />
                </label>
              </div>

              <div className="flex flex-wrap items-center gap-1.5">
                {[1, 2, 3, 4, 5, 6].map((slot) => {
                  const p = presets.find((x) => x.slot === slot);
                  return (
                    <button
                      key={slot}
                      type="button"
                      onClick={() => (p ? recallPreset(slot) : savePreset(slot))}
                      onContextMenu={(e) => {
                        e.preventDefault();
                        savePreset(slot);
                      }}
                      className={`px-2.5 py-1 rounded-md text-[11px] font-semibold border cursor-pointer ${
                        p
                          ? 'bg-[var(--accent)]/15 text-white border-[var(--accent)]/40'
                          : 'bg-white/5 text-zinc-400 border-white/10'
                      }`}
                      title={p ? `${p.name} (Right-click to overwrite)` : `Save current station to Preset ${slot}`}
                    >
                      P{slot}{p ? `: ${p.frequency}` : ''}
                    </button>
                  );
                })}
              </div>
            </div>
          )}
        </div>

        <RadioStationsDrawer isOpen={drawerOpen} />
      </div>
    </section>
  );
}

