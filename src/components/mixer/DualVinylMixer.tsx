'use client';

import React, { useState, useEffect, useRef, useCallback } from 'react';
import { TrackInfo } from '@/types/playback';
import { SavedPlaylistItem } from '@/components/spotify/AddSourceModal';
import SongSelectorModal from './SongSelectorModal';
import DjDeckPanel, { HotCue, LoopState } from './DjDeckPanel';
import { YTPlayer } from '@/types/youtube';
import { MixerSlidersIcon } from '@/components/common/MinimalIcons';
import { volumeToGain } from '@/lib/audio/dsp-engine';
import {
  DjDeckChain,
  CrossfaderCurve,
  DeckEqState,
  DeckFxState,
  DEFAULT_DECK_EQ,
  DEFAULT_DECK_FX,
  SamplerPadId,
  analyzeAudioTrack,
  computeCrossfadeGains,
  getMasterVuLevel,
  setMasterOutputGain,
  triggerSamplerPad,
} from '@/lib/audio/dj-engine';

interface DualVinylMixerProps {
  savedPlaylists: SavedPlaylistItem[];
  className?: string;
}

const DEFAULT_LOOP: LoopState = { active: false, start: 0, end: 0, beats: 4 };
const CUE_COLORS = ['#38bdf8', '#f59e0b', '#10b981', '#ec4899'];

const SAMPLER_PADS: { id: SamplerPadId; label: string; color: string }[] = [
  { id: 'airhorn', label: 'Airhorn', color: '#f59e0b' },
  { id: 'siren', label: 'Siren', color: '#ef4444' },
  { id: 'subdrop', label: 'Sub Drop', color: '#8b5cf6' },
  { id: 'kick', label: '808 Kick', color: '#38bdf8' },
  { id: 'clap', label: 'Clap', color: '#10b981' },
  { id: 'hihat', label: 'Hi-Hat', color: '#06b6d4' },
  { id: 'riser', label: 'Riser', color: '#ec4899' },
  { id: 'scratch', label: 'Scratch', color: '#f97316' },
];

// Deterministic procedural waveform fallback when track cannot be decoded (e.g. YouTube)
function makeFallbackPeaks(seedStr: string): number[] {
  let h = 2166136261;
  for (let i = 0; i < seedStr.length; i++) {
    h ^= seedStr.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  const peaks: number[] = [];
  for (let i = 0; i < 80; i++) {
    h ^= i * 374761393;
    h = Math.imul(h, 668265263);
    const v = 0.25 + (((h >>> 0) % 75) / 100);
    peaks.push(v);
  }
  return peaks;
}

export default function DualVinylMixer({
  savedPlaylists,
  className = '',
}: DualVinylMixerProps) {
  // View & Master States
  const [viewMode, setViewMode] = useState<'pro' | 'performance' | 'compact'>('pro');
  const [showSampler, setShowSampler] = useState(false);
  const [samplerVolume, setSamplerVolume] = useState(0.75);
  const [masterVolume, setMasterVolume] = useState(1.0);
  const [crossfader, setCrossfader] = useState(0);
  const [cfCurve, setCfCurve] = useState<CrossfaderCurve>('smooth');
  const [autoMixing, setAutoMixing] = useState<'AtoB' | 'BtoA' | null>(null);

  // Live VU Meters
  const [vuA, setVuA] = useState(0);
  const [vuB, setVuB] = useState(0);
  const [vuMaster, setVuMaster] = useState(0);

  // Deck A States
  const [trackA, setTrackA] = useState<TrackInfo | null>(null);
  const [isPlayingA, setIsPlayingA] = useState(false);
  const [isLoadingA, setIsLoadingA] = useState(false);
  const [errorA, setErrorA] = useState<string | null>(null);
  const [currentTimeA, setCurrentTimeA] = useState(0);
  const [durationA, setDurationA] = useState(0);
  const [volumeA, setVolumeA] = useState(0.85);
  const [trimA, setTrimA] = useState(1.0);
  const [bpmA, setBpmA] = useState(120);
  const [rateA, setRateA] = useState(1.0);
  const [nudgeA, setNudgeA] = useState<number | null>(null);
  const [eqA, setEqA] = useState<DeckEqState>(DEFAULT_DECK_EQ);
  const [filterA, setFilterA] = useState(0);
  const [fxA, setFxA] = useState<DeckFxState>(DEFAULT_DECK_FX);
  const [mainCueA, setMainCueA] = useState<number | null>(null);
  const [hotCuesA, setHotCuesA] = useState<(HotCue | null)[]>([null, null, null, null]);
  const [loopA, setLoopA] = useState<LoopState>(DEFAULT_LOOP);
  const [peaksA, setPeaksA] = useState<number[]>(() => makeFallbackPeaks('deck-a'));

  // Deck B States
  const [trackB, setTrackB] = useState<TrackInfo | null>(null);
  const [isPlayingB, setIsPlayingB] = useState(false);
  const [isLoadingB, setIsLoadingB] = useState(false);
  const [errorB, setErrorB] = useState<string | null>(null);
  const [currentTimeB, setCurrentTimeB] = useState(0);
  const [durationB, setDurationB] = useState(0);
  const [volumeB, setVolumeB] = useState(0.85);
  const [trimB, setTrimB] = useState(1.0);
  const [bpmB, setBpmB] = useState(120);
  const [rateB, setRateB] = useState(1.0);
  const [nudgeB, setNudgeB] = useState<number | null>(null);
  const [eqB, setEqB] = useState<DeckEqState>(DEFAULT_DECK_EQ);
  const [filterB, setFilterB] = useState(0);
  const [fxB, setFxB] = useState<DeckFxState>(DEFAULT_DECK_FX);
  const [mainCueB, setMainCueB] = useState<number | null>(null);
  const [hotCuesB, setHotCuesB] = useState<(HotCue | null)[]>([null, null, null, null]);
  const [loopB, setLoopB] = useState<LoopState>(DEFAULT_LOOP);
  const [peaksB, setPeaksB] = useState<number[]>(() => makeFallbackPeaks('deck-b'));

  // Song Selector
  const [selectorDeck, setSelectorDeck] = useState<'Deck A' | 'Deck B' | null>(null);

  // Audio / YT / DSP Refs
  const localAudioRefA = useRef<HTMLAudioElement | null>(null);
  const localAudioRefB = useRef<HTMLAudioElement | null>(null);
  const chainRefA = useRef<DjDeckChain | null>(null);
  const chainRefB = useRef<DjDeckChain | null>(null);
  const ytPlayerA = useRef<YTPlayer | null>(null);
  const ytPlayerB = useRef<YTPlayer | null>(null);
  const [isYtApiReady, setIsYtApiReady] = useState(false);

  // Tap BPM timestamps
  const tapTimesA = useRef<number[]>([]);
  const tapTimesB = useRef<number[]>([]);

  // Load YouTube Iframe API
  useEffect(() => {
    if (typeof window === 'undefined') return;
    if (window.YT && window.YT.Player) {
      queueMicrotask(() => setIsYtApiReady(true));
      return;
    }
    const scriptTag = document.getElementById('youtube-iframe-api');
    if (!scriptTag) {
      const tag = document.createElement('script');
      tag.id = 'youtube-iframe-api';
      tag.src = 'https://www.youtube.com/iframe_api';
      const firstScript = document.getElementsByTagName('script')[0];
      firstScript?.parentNode?.insertBefore(tag, firstScript);
    }
    const prevOnReady = window.onYouTubeIframeAPIReady;
    window.onYouTubeIframeAPIReady = () => {
      if (prevOnReady) prevOnReady();
      setIsYtApiReady(true);
    };
  }, []);

  // Init YouTube Players
  useEffect(() => {
    if (!isYtApiReady || typeof window === 'undefined' || !window.YT) return;
    if (!ytPlayerA.current && document.getElementById('mixer-yt-deck-a')) {
      try {
        ytPlayerA.current = new window.YT.Player('mixer-yt-deck-a', {
          height: '1',
          width: '1',
          playerVars: { autoplay: 0, controls: 0, playsinline: 1, rel: 0, origin: window.location.origin },
          events: {
            onStateChange: (e: { data: number }) => {
              if (e.data === 1) setIsPlayingA(true);
              if (e.data === 2 || e.data === 0) setIsPlayingA(false);
            },
          },
        });
      } catch {}
    }
    if (!ytPlayerB.current && document.getElementById('mixer-yt-deck-b')) {
      try {
        ytPlayerB.current = new window.YT.Player('mixer-yt-deck-b', {
          height: '1',
          width: '1',
          playerVars: { autoplay: 0, controls: 0, playsinline: 1, rel: 0, origin: window.location.origin },
          events: {
            onStateChange: (e: { data: number }) => {
              if (e.data === 1) setIsPlayingB(true);
              if (e.data === 2 || e.data === 0) setIsPlayingB(false);
            },
          },
        });
      } catch {}
    }
  }, [isYtApiReady]);

  // Master Gain
  useEffect(() => {
    setMasterOutputGain(masterVolume);
  }, [masterVolume]);

  // Synchronize Channel Gains + Crossfader
  useEffect(() => {
    const { gainA, gainB } = computeCrossfadeGains(crossfader, cfCurve);
    const effA = Math.max(0, Math.min(1, volumeA * gainA));
    const effB = Math.max(0, Math.min(1, volumeB * gainB));
    const percA = volumeToGain(effA);
    const percB = volumeToGain(effB);

    if (chainRefA.current) {
      chainRefA.current.setOutputGain(percA);
    } else if (localAudioRefA.current) {
      localAudioRefA.current.volume = percA * masterVolume;
    }
    if (ytPlayerA.current && typeof ytPlayerA.current.setVolume === 'function') {
      try {
        ytPlayerA.current.setVolume(Math.round(percA * masterVolume * 100));
      } catch {}
    }

    if (chainRefB.current) {
      chainRefB.current.setOutputGain(percB);
    } else if (localAudioRefB.current) {
      localAudioRefB.current.volume = percB * masterVolume;
    }
    if (ytPlayerB.current && typeof ytPlayerB.current.setVolume === 'function') {
      try {
        ytPlayerB.current.setVolume(Math.round(percB * masterVolume * 100));
      } catch {}
    }
  }, [volumeA, volumeB, crossfader, cfCurve, masterVolume]);

  // Apply Web Audio DSP (Trim, EQ, Filter, FX) for Deck A & B
  useEffect(() => {
    if (!chainRefA.current) return;
    chainRefA.current.setTrim(trimA);
    chainRefA.current.setEq(eqA);
    chainRefA.current.setFilter(filterA);
    chainRefA.current.setFx(fxA, bpmA * rateA);
  }, [trimA, eqA, filterA, fxA, bpmA, rateA]);

  useEffect(() => {
    if (!chainRefB.current) return;
    chainRefB.current.setTrim(trimB);
    chainRefB.current.setEq(eqB);
    chainRefB.current.setFilter(filterB);
    chainRefB.current.setFx(fxB, bpmB * rateB);
  }, [trimB, eqB, filterB, fxB, bpmB, rateB]);

  // Apply PlaybackRate + Nudge
  useEffect(() => {
    const r = Math.max(0.5, Math.min(1.5, rateA + (nudgeA ?? 0)));
    if (localAudioRefA.current) {
      localAudioRefA.current.playbackRate = r;
    }
    if (ytPlayerA.current && typeof ytPlayerA.current.setPlaybackRate === 'function') {
      try {
        ytPlayerA.current.setPlaybackRate(r);
      } catch {}
    }
  }, [rateA, nudgeA]);

  useEffect(() => {
    const r = Math.max(0.5, Math.min(1.5, rateB + (nudgeB ?? 0)));
    if (localAudioRefB.current) {
      localAudioRefB.current.playbackRate = r;
    }
    if (ytPlayerB.current && typeof ytPlayerB.current.setPlaybackRate === 'function') {
      try {
        ytPlayerB.current.setPlaybackRate(r);
      } catch {}
    }
  }, [rateB, nudgeB]);

  // Auto-Mix Transition Loop
  useEffect(() => {
    if (!autoMixing) return;
    const stepMs = 50;
    const delta = (2 / (6000 / stepMs)) * (autoMixing === 'AtoB' ? 1 : -1);
    const id = window.setInterval(() => {
      setCrossfader((prev) => {
        const next = prev + delta;
        if (autoMixing === 'AtoB' && next >= 1) {
          setAutoMixing(null);
          return 1;
        }
        if (autoMixing === 'BtoA' && next <= -1) {
          setAutoMixing(null);
          return -1;
        }
        return next;
      });
    }, stepMs);
    return () => window.clearInterval(id);
  }, [autoMixing]);

  // Seek Helpers
  const seekA = useCallback(
    (secs: number) => {
      const clamped = Math.max(0, Math.min(durationA || 300, secs));
      setCurrentTimeA(clamped);
      if (trackA?.source === 'local' && localAudioRefA.current) {
        localAudioRefA.current.currentTime = clamped;
      } else if (ytPlayerA.current && typeof ytPlayerA.current.seekTo === 'function') {
        try {
          ytPlayerA.current.seekTo(clamped, true);
        } catch {}
      }
    },
    [durationA, trackA]
  );

  const seekB = useCallback(
    (secs: number) => {
      const clamped = Math.max(0, Math.min(durationB || 300, secs));
      setCurrentTimeB(clamped);
      if (trackB?.source === 'local' && localAudioRefB.current) {
        localAudioRefB.current.currentTime = clamped;
      } else if (ytPlayerB.current && typeof ytPlayerB.current.seekTo === 'function') {
        try {
          ytPlayerB.current.seekTo(clamped, true);
        } catch {}
      }
    },
    [durationB, trackB]
  );

  // Fast Polling for Time, Auto-Loops, & Live VU Meters
  useEffect(() => {
    const timer = window.setInterval(() => {
      // Deck A time & loop check
      if (isPlayingA) {
        let t = currentTimeA;
        if (trackA?.source === 'local' && localAudioRefA.current) {
          t = localAudioRefA.current.currentTime;
          setCurrentTimeA(t);
          if (localAudioRefA.current.duration) setDurationA(localAudioRefA.current.duration);
        } else if (ytPlayerA.current && typeof ytPlayerA.current.getCurrentTime === 'function') {
          try {
            const ytT = ytPlayerA.current.getCurrentTime();
            if (typeof ytT === 'number') {
              t = ytT;
              setCurrentTimeA(ytT);
            }
            const d = ytPlayerA.current.getDuration();
            if (typeof d === 'number' && d > 0) setDurationA(d);
          } catch {}
        }
        if (loopA.active && t >= loopA.end) {
          seekA(loopA.start);
        }
      }

      // Deck B time & loop check
      if (isPlayingB) {
        let t = currentTimeB;
        if (trackB?.source === 'local' && localAudioRefB.current) {
          t = localAudioRefB.current.currentTime;
          setCurrentTimeB(t);
          if (localAudioRefB.current.duration) setDurationB(localAudioRefB.current.duration);
        } else if (ytPlayerB.current && typeof ytPlayerB.current.getCurrentTime === 'function') {
          try {
            const ytT = ytPlayerB.current.getCurrentTime();
            if (typeof ytT === 'number') {
              t = ytT;
              setCurrentTimeB(ytT);
            }
            const d = ytPlayerB.current.getDuration();
            if (typeof d === 'number' && d > 0) setDurationB(d);
          } catch {}
        }
        if (loopB.active && t >= loopB.end) {
          seekB(loopB.start);
        }
      }

      // VU meters
      const levelA = chainRefA.current
        ? chainRefA.current.getVuLevel()
        : isPlayingA
        ? volumeA * 0.65
        : 0;
      const levelB = chainRefB.current
        ? chainRefB.current.getVuLevel()
        : isPlayingB
        ? volumeB * 0.65
        : 0;
      setVuA(levelA);
      setVuB(levelB);
      setVuMaster(
        chainRefA.current || chainRefB.current
          ? getMasterVuLevel()
          : Math.max(levelA, levelB)
      );
    }, 80);

    return () => window.clearInterval(timer);
  }, [
    isPlayingA,
    isPlayingB,
    trackA,
    trackB,
    loopA,
    loopB,
    seekA,
    seekB,
    currentTimeA,
    currentTimeB,
    volumeA,
    volumeB,
  ]);

  // Load Track A & B
  const loadTrackA = (newTrack: TrackInfo) => {
    setTrackA(newTrack);
    setCurrentTimeA(0);
    setErrorA(null);
    setIsLoadingA(false);
    setIsPlayingA(false);
    setMainCueA(0);
    setHotCuesA([null, null, null, null]);
    setLoopA(DEFAULT_LOOP);
    setPeaksA(makeFallbackPeaks(newTrack.id || newTrack.title));
    if (newTrack.duration && newTrack.duration > 0) setDurationA(newTrack.duration);

    if (newTrack.source === 'local' && newTrack.sourceUrl) {
      if (!localAudioRefA.current) {
        localAudioRefA.current = new Audio();
        localAudioRefA.current.crossOrigin = 'anonymous';
      }
      localAudioRefA.current.src = newTrack.sourceUrl;
      localAudioRefA.current.currentTime = 0;
      chainRefA.current = DjDeckChain.attach(localAudioRefA.current);
      analyzeAudioTrack(newTrack.sourceUrl).then((info) => {
        if (info) {
          setBpmA(info.bpm);
          setPeaksA(info.peaks);
        }
      });
    } else if (ytPlayerA.current && typeof ytPlayerA.current.cueVideoById === 'function') {
      try {
        ytPlayerA.current.cueVideoById({ videoId: newTrack.id, startSeconds: 0 });
      } catch {}
    }
  };

  const loadTrackB = (newTrack: TrackInfo) => {
    setTrackB(newTrack);
    setCurrentTimeB(0);
    setErrorB(null);
    setIsLoadingB(false);
    setIsPlayingB(false);
    setMainCueB(0);
    setHotCuesB([null, null, null, null]);
    setLoopB(DEFAULT_LOOP);
    setPeaksB(makeFallbackPeaks(newTrack.id || newTrack.title));
    if (newTrack.duration && newTrack.duration > 0) setDurationB(newTrack.duration);

    if (newTrack.source === 'local' && newTrack.sourceUrl) {
      if (!localAudioRefB.current) {
        localAudioRefB.current = new Audio();
        localAudioRefB.current.crossOrigin = 'anonymous';
      }
      localAudioRefB.current.src = newTrack.sourceUrl;
      localAudioRefB.current.currentTime = 0;
      chainRefB.current = DjDeckChain.attach(localAudioRefB.current);
      analyzeAudioTrack(newTrack.sourceUrl).then((info) => {
        if (info) {
          setBpmB(info.bpm);
          setPeaksB(info.peaks);
        }
      });
    } else if (ytPlayerB.current && typeof ytPlayerB.current.cueVideoById === 'function') {
      try {
        ytPlayerB.current.cueVideoById({ videoId: newTrack.id, startSeconds: 0 });
      } catch {}
    }
  };

  const togglePlayA = async () => {
    if (!trackA) {
      setSelectorDeck('Deck A');
      return;
    }
    try {
      if (isPlayingA) {
        if (trackA.source === 'local' && localAudioRefA.current) localAudioRefA.current.pause();
        else ytPlayerA.current?.pauseVideo?.();
        setIsPlayingA(false);
      } else {
        setIsLoadingA(true);
        if (trackA.source === 'local' && localAudioRefA.current) {
          if (!chainRefA.current) chainRefA.current = DjDeckChain.attach(localAudioRefA.current);
          await localAudioRefA.current.play();
          setIsPlayingA(true);
        } else {
          ytPlayerA.current?.playVideo?.();
          setIsPlayingA(true);
        }
        setIsLoadingA(false);
      }
    } catch {
      setIsLoadingA(false);
      setIsPlayingA(false);
      setErrorA('Click play to begin mixing');
    }
  };

  const togglePlayB = async () => {
    if (!trackB) {
      setSelectorDeck('Deck B');
      return;
    }
    try {
      if (isPlayingB) {
        if (trackB.source === 'local' && localAudioRefB.current) localAudioRefB.current.pause();
        else ytPlayerB.current?.pauseVideo?.();
        setIsPlayingB(false);
      } else {
        setIsLoadingB(true);
        if (trackB.source === 'local' && localAudioRefB.current) {
          if (!chainRefB.current) chainRefB.current = DjDeckChain.attach(localAudioRefB.current);
          await localAudioRefB.current.play();
          setIsPlayingB(true);
        } else {
          ytPlayerB.current?.playVideo?.();
          setIsPlayingB(true);
        }
        setIsLoadingB(false);
      }
    } catch {
      setIsLoadingB(false);
      setIsPlayingB(false);
      setErrorB('Click play to begin mixing');
    }
  };

  // Tap BPM Handlers
  const handleTapBpm = (deck: 'A' | 'B') => {
    const now = performance.now();
    const ref = deck === 'A' ? tapTimesA : tapTimesB;
    const prev = ref.current;
    if (prev.length > 0 && now - prev[prev.length - 1] > 2000) {
      ref.current = [now];
      return;
    }
    ref.current = [...prev.slice(-5), now];
    if (ref.current.length >= 2) {
      const intervals: number[] = [];
      for (let i = 1; i < ref.current.length; i++) {
        intervals.push(ref.current[i] - ref.current[i - 1]);
      }
      const avgMs = intervals.reduce((a, b) => a + b, 0) / intervals.length;
      const detected = Math.max(60, Math.min(200, Math.round(60000 / avgMs)));
      if (deck === 'A') setBpmA(detected);
      else setBpmB(detected);
    }
  };

  // Sync BPM
  const handleSync = (deck: 'A' | 'B') => {
    if (deck === 'A') {
      const targetBpm = bpmB * rateB;
      const nextRate = Math.max(0.84, Math.min(1.16, targetBpm / bpmA));
      setRateA(nextRate);
    } else {
      const targetBpm = bpmA * rateA;
      const nextRate = Math.max(0.84, Math.min(1.16, targetBpm / bpmB));
      setRateB(nextRate);
    }
  };

  // Hot Cue & Loop Helpers
  const handleHotCue = (deck: 'A' | 'B', idx: number) => {
    const cues = deck === 'A' ? hotCuesA : hotCuesB;
    const setCues = deck === 'A' ? setHotCuesA : setHotCuesB;
    const t = deck === 'A' ? currentTimeA : currentTimeB;
    const existing = cues[idx];
    if (!existing) {
      const next = [...cues];
      next[idx] = { time: t, color: CUE_COLORS[idx] };
      setCues(next);
    } else {
      if (deck === 'A') {
        seekA(existing.time);
        if (!isPlayingA) togglePlayA();
      } else {
        seekB(existing.time);
        if (!isPlayingB) togglePlayB();
      }
    }
  };

  const triggerLoop = (deck: 'A' | 'B', beats: number) => {
    const bpm = (deck === 'A' ? bpmA * rateA : bpmB * rateB) || 120;
    const t = deck === 'A' ? currentTimeA : currentTimeB;
    const dur = (60 / bpm) * beats;
    const nextLoop: LoopState = { active: true, start: t, end: t + dur, beats };
    if (deck === 'A') setLoopA(nextLoop);
    else setLoopB(nextLoop);
  };

  const scaleLoop = (deck: 'A' | 'B', factor: 0.5 | 2) => {
    const loop = deck === 'A' ? loopA : loopB;
    if (!loop.active) return;
    const nextBeats = Math.max(0.25, Math.min(16, loop.beats * factor));
    const nextEnd = loop.start + (loop.end - loop.start) * factor;
    const next = { ...loop, beats: nextBeats, end: nextEnd };
    if (deck === 'A') setLoopA(next);
    else setLoopB(next);
  };

  return (
    <div
      className={`rounded-2xl bg-[#101013] border border-[#24242b] p-3.5 sm:p-5 shadow-2xl flex flex-col gap-3.5 relative overflow-hidden ${className}`}
    >
      {/* Hidden YouTube Iframe Targets */}
      <div className="absolute -left-[9999px] -top-[9999px] pointer-events-none opacity-0">
        <div id="mixer-yt-deck-a" />
        <div id="mixer-yt-deck-b" />
      </div>

      {/* ============================================================= */}
      {/* PRO HEADER BAR                                                */}
      {/* ============================================================= */}
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#222229] pb-3 z-10">
        <div className="flex items-center gap-2.5">
          <div className="w-8 h-8 rounded-lg bg-[#1d1d24] border border-[#32323d] flex items-center justify-center text-sky-400 shadow-md">
            <MixerSlidersIcon className="w-4 h-4" />
          </div>
          <div>
            <div className="flex items-center gap-2">
              <h2 className="text-sm sm:text-base font-black tracking-tight text-white">
                Dual Vinyl Pro DJ
              </h2>
              <span className="px-1.5 py-0.5 rounded bg-sky-500/15 border border-sky-500/30 text-[9px] font-bold text-sky-300 uppercase">
                VirtualDJ Engine
              </span>
            </div>
            <p className="text-[11px] text-zinc-400">
              3-Band Isolator EQ • Sweep Filter • BPM Sync • Hot Cues • Loops • FX • 8-Pad Sampler
            </p>
          </div>
        </div>

        {/* View Mode + Master + Sampler */}
        <div className="flex flex-wrap items-center gap-2">
          <div className="flex bg-[#18181d] border border-[#2b2b34] rounded-lg p-0.5 text-[10px] font-bold">
            {(['pro', 'performance', 'compact'] as const).map((m) => (
              <button
                key={m}
                type="button"
                onClick={() => setViewMode(m)}
                className={`px-2.5 py-1 rounded-md capitalize cursor-pointer transition ${
                  viewMode === m ? 'bg-white text-black' : 'text-zinc-400 hover:text-white'
                }`}
              >
                {m}
              </button>
            ))}
          </div>

          <button
            type="button"
            onClick={() => setShowSampler((s) => !s)}
            className={`px-2.5 py-1.5 rounded-lg text-[10px] font-bold uppercase border cursor-pointer transition ${
              showSampler
                ? 'bg-amber-500/20 border-amber-400 text-amber-300'
                : 'bg-[#1a1a20] border-[#2e2e38] text-zinc-300 hover:text-white'
            }`}
          >
            Sampler
          </button>

          {/* Master Volume + Mini VU */}
          <div className="flex items-center gap-2 bg-[#18181d] border border-[#2b2b34] rounded-lg px-2.5 py-1">
            <span className="text-[9px] font-bold uppercase text-zinc-400">Master</span>
            <input
              type="range"
              min={0}
              max={1.2}
              step={0.02}
              value={masterVolume}
              onChange={(e) => setMasterVolume(Number(e.target.value))}
              className="w-16 accent-white"
              title="Master Output Volume"
            />
            <div className="w-10 h-2 bg-zinc-900 rounded-full overflow-hidden border border-zinc-800">
              <div
                className="h-full bg-gradient-to-r from-emerald-400 via-amber-400 to-rose-500 transition-all duration-75"
                style={{ width: `${Math.round(vuMaster * 100)}%` }}
              />
            </div>
          </div>
        </div>
      </div>

      {/* ============================================================= */}
      {/* DUAL STACKED WAVEFORM & CUE STRIP                             */}
      {/* ============================================================= */}
      {viewMode !== 'compact' && (
        <div className="bg-[#141418] border border-[#24242c] rounded-xl p-2.5 space-y-1.5 z-10">
          {/* Deck A Waveform */}
          <div
            onClick={(e) => {
              if (!trackA || !durationA) return;
              const rect = e.currentTarget.getBoundingClientRect();
              const pct = Math.max(0, Math.min(1, (e.clientX - rect.left) / rect.width));
              seekA(pct * durationA);
            }}
            className="relative h-8 bg-[#0c0c0f] rounded-lg overflow-hidden flex items-center gap-[2px] px-1 cursor-pointer border border-[#22222a]"
            title="Click to seek Deck A"
          >
            {peaksA.map((p, i) => {
              const pct = i / peaksA.length;
              const playPct = durationA > 0 ? currentTimeA / durationA : 0;
              const passed = pct <= playPct;
              return (
                <div
                  key={i}
                  className="flex-1 rounded-full transition-colors"
                  style={{
                    height: `${Math.max(14, p * 92)}%`,
                    backgroundColor: passed ? '#38bdf8' : '#26323d',
                  }}
                />
              );
            })}
            {loopA.active && durationA > 0 && (
              <div
                className="absolute top-0 bottom-0 bg-emerald-400/20 border-x border-emerald-400 pointer-events-none"
                style={{
                  left: `${(loopA.start / durationA) * 100}%`,
                  width: `${Math.max(1, ((loopA.end - loopA.start) / durationA) * 100)}%`,
                }}
              />
            )}
            {hotCuesA.map(
              (c, idx) =>
                c &&
                durationA > 0 && (
                  <div
                    key={idx}
                    className="absolute top-0 bottom-0 w-0.5 pointer-events-none"
                    style={{ left: `${(c.time / durationA) * 100}%`, backgroundColor: c.color }}
                  />
                )
            )}
          </div>

          {/* Deck B Waveform */}
          <div
            onClick={(e) => {
              if (!trackB || !durationB) return;
              const rect = e.currentTarget.getBoundingClientRect();
              const pct = Math.max(0, Math.min(1, (e.clientX - rect.left) / rect.width));
              seekB(pct * durationB);
            }}
            className="relative h-8 bg-[#0c0c0f] rounded-lg overflow-hidden flex items-center gap-[2px] px-1 cursor-pointer border border-[#22222a]"
            title="Click to seek Deck B"
          >
            {peaksB.map((p, i) => {
              const pct = i / peaksB.length;
              const playPct = durationB > 0 ? currentTimeB / durationB : 0;
              const passed = pct <= playPct;
              return (
                <div
                  key={i}
                  className="flex-1 rounded-full transition-colors"
                  style={{
                    height: `${Math.max(14, p * 92)}%`,
                    backgroundColor: passed ? '#fb7185' : '#3a262c',
                  }}
                />
              );
            })}
            {loopB.active && durationB > 0 && (
              <div
                className="absolute top-0 bottom-0 bg-emerald-400/20 border-x border-emerald-400 pointer-events-none"
                style={{
                  left: `${(loopB.start / durationB) * 100}%`,
                  width: `${Math.max(1, ((loopB.end - loopB.start) / durationB) * 100)}%`,
                }}
              />
            )}
            {hotCuesB.map(
              (c, idx) =>
                c &&
                durationB > 0 && (
                  <div
                    key={idx}
                    className="absolute top-0 bottom-0 w-0.5 pointer-events-none"
                    style={{ left: `${(c.time / durationB) * 100}%`, backgroundColor: c.color }}
                  />
                )
            )}
          </div>
        </div>
      )}

      {/* ============================================================= */}
      {/* 8-PAD DJ SAMPLER DRAWER                                       */}
      {/* ============================================================= */}
      {showSampler && (
        <div className="bg-[#15151a] border border-amber-500/25 rounded-xl p-3 space-y-2 z-10">
          <div className="flex items-center justify-between">
            <span className="text-[10px] font-black uppercase tracking-wider text-amber-300">
              8-Pad Pro DJ Sampler
            </span>
            <div className="flex items-center gap-2 text-[10px] text-zinc-400">
              <span>Vol</span>
              <input
                type="range"
                min={0}
                max={1}
                step={0.05}
                value={samplerVolume}
                onChange={(e) => setSamplerVolume(Number(e.target.value))}
                className="w-20 accent-amber-400"
              />
            </div>
          </div>
          <div className="grid grid-cols-4 sm:grid-cols-8 gap-1.5">
            {SAMPLER_PADS.map((pad) => (
              <button
                key={pad.id}
                type="button"
                onClick={() => triggerSamplerPad(pad.id, samplerVolume)}
                className="py-2 px-1 rounded-lg text-[10px] font-bold text-white border transition active:scale-95 cursor-pointer"
                style={{
                  backgroundColor: `${pad.color}22`,
                  borderColor: `${pad.color}66`,
                }}
              >
                {pad.label}
              </button>
            ))}
          </div>
        </div>
      )}

      {/* ============================================================= */}
      {/* MAIN CONSOLE: DECK A | CENTER MIXER | DECK B                  */}
      {/* ============================================================= */}
      <div
        className={`grid gap-3.5 z-10 ${
          viewMode === 'pro'
            ? 'grid-cols-1 lg:grid-cols-[1fr_250px_1fr]'
            : 'grid-cols-1 md:grid-cols-2'
        }`}
      >
        <DjDeckPanel
          deckId="A"
          accentColor="#38bdf8"
          track={trackA}
          isPlaying={isPlayingA}
          isLoading={isLoadingA}
          error={errorA}
          currentTime={currentTimeA}
          duration={durationA}
          bpm={bpmA}
          playbackRate={rateA}
          mainCue={mainCueA}
          hotCues={hotCuesA}
          loop={loopA}
          fx={fxA}
          viewMode={viewMode}
          onOpenSelector={() => setSelectorDeck('Deck A')}
          onTogglePlay={togglePlayA}
          onSeek={seekA}
          onRateChange={setRateA}
          onNudge={setNudgeA}
          onSyncBpm={() => handleSync('A')}
          onTapBpm={() => handleTapBpm('A')}
          onMainCue={() => {
            if (mainCueA !== null) seekA(mainCueA);
            else setMainCueA(currentTimeA);
          }}
          onSetMainCue={() => setMainCueA(currentTimeA)}
          onHotCueClick={(i) => handleHotCue('A', i)}
          onClearHotCue={(i) => {
            const next = [...hotCuesA];
            next[i] = null;
            setHotCuesA(next);
          }}
          onTriggerLoop={(b) => triggerLoop('A', b)}
          onToggleLoop={() => setLoopA((l) => ({ ...l, active: !l.active }))}
          onScaleLoop={(f) => scaleLoop('A', f)}
          onFxChange={setFxA}
        />

        {/* CENTER 2-CHANNEL PRO MIXER STRIP (visible in Pro mode) */}
        {viewMode === 'pro' && (
          <div className="bg-[#15151a] border border-[#26262f] rounded-2xl p-3 flex flex-col justify-between gap-3 shadow-xl">
            <div className="text-center text-[10px] font-black uppercase tracking-widest text-zinc-400 border-b border-[#24242c] pb-1.5">
              2-CH MIXER
            </div>

            {/* Dual Channel EQ + Filter */}
            <div className="grid grid-cols-2 gap-2.5">
              {/* Channel A Controls */}
              <div className="space-y-2 bg-[#111115] border border-[#222229] rounded-xl p-2">
                <div className="text-[9px] font-black text-sky-400 text-center">CH A</div>

                {/* Trim */}
                <div className="space-y-0.5">
                  <div className="flex justify-between text-[8px] text-zinc-500">
                    <span>GAIN</span>
                    <span>{Math.round(trimA * 100)}%</span>
                  </div>
                  <input
                    type="range"
                    min={0.3}
                    max={1.8}
                    step={0.05}
                    value={trimA}
                    onChange={(e) => setTrimA(Number(e.target.value))}
                    className="w-full accent-sky-400"
                  />
                </div>

                {/* 3-Band EQ + Kill */}
                {(['high', 'mid', 'low'] as const).map((band) => {
                  const killKey = band === 'high' ? 'killHigh' : band === 'mid' ? 'killMid' : 'killLow';
                  const killed = eqA[killKey];
                  return (
                    <div key={band} className="space-y-0.5">
                      <div className="flex items-center justify-between text-[8px]">
                        <span className="uppercase text-zinc-400 font-bold">{band}</span>
                        <button
                          type="button"
                          onClick={() => setEqA((s) => ({ ...s, [killKey]: !s[killKey] }))}
                          className={`px-1 rounded text-[7px] font-black cursor-pointer ${
                            killed ? 'bg-rose-500 text-white' : 'bg-zinc-800 text-zinc-400'
                          }`}
                          title={`Kill ${band}`}
                        >
                          K
                        </button>
                      </div>
                      <input
                        type="range"
                        min={-1}
                        max={1}
                        step={0.05}
                        value={eqA[band]}
                        onChange={(e) => setEqA((s) => ({ ...s, [band]: Number(e.target.value) }))}
                        onDoubleClick={() => setEqA((s) => ({ ...s, [band]: 0 }))}
                        className="w-full accent-sky-400"
                      />
                    </div>
                  );
                })}

                {/* Sweep Filter */}
                <div className="space-y-0.5 pt-1 border-t border-[#222229]">
                  <div className="flex justify-between text-[8px] text-zinc-400">
                    <span>FILTER</span>
                    <button
                      type="button"
                      onClick={() => setFilterA(0)}
                      className="text-sky-400 cursor-pointer"
                    >
                      {filterA === 0 ? 'OFF' : filterA < 0 ? 'LPF' : 'HPF'}
                    </button>
                  </div>
                  <input
                    type="range"
                    min={-1}
                    max={1}
                    step={0.05}
                    value={filterA}
                    onChange={(e) => setFilterA(Number(e.target.value))}
                    className="w-full accent-sky-400"
                  />
                </div>
              </div>

              {/* Channel B Controls */}
              <div className="space-y-2 bg-[#111115] border border-[#222229] rounded-xl p-2">
                <div className="text-[9px] font-black text-rose-400 text-center">CH B</div>

                {/* Trim */}
                <div className="space-y-0.5">
                  <div className="flex justify-between text-[8px] text-zinc-500">
                    <span>GAIN</span>
                    <span>{Math.round(trimB * 100)}%</span>
                  </div>
                  <input
                    type="range"
                    min={0.3}
                    max={1.8}
                    step={0.05}
                    value={trimB}
                    onChange={(e) => setTrimB(Number(e.target.value))}
                    className="w-full accent-rose-400"
                  />
                </div>

                {/* 3-Band EQ + Kill */}
                {(['high', 'mid', 'low'] as const).map((band) => {
                  const killKey = band === 'high' ? 'killHigh' : band === 'mid' ? 'killMid' : 'killLow';
                  const killed = eqB[killKey];
                  return (
                    <div key={band} className="space-y-0.5">
                      <div className="flex items-center justify-between text-[8px]">
                        <span className="uppercase text-zinc-400 font-bold">{band}</span>
                        <button
                          type="button"
                          onClick={() => setEqB((s) => ({ ...s, [killKey]: !s[killKey] }))}
                          className={`px-1 rounded text-[7px] font-black cursor-pointer ${
                            killed ? 'bg-rose-500 text-white' : 'bg-zinc-800 text-zinc-400'
                          }`}
                          title={`Kill ${band}`}
                        >
                          K
                        </button>
                      </div>
                      <input
                        type="range"
                        min={-1}
                        max={1}
                        step={0.05}
                        value={eqB[band]}
                        onChange={(e) => setEqB((s) => ({ ...s, [band]: Number(e.target.value) }))}
                        onDoubleClick={() => setEqB((s) => ({ ...s, [band]: 0 }))}
                        className="w-full accent-rose-400"
                      />
                    </div>
                  );
                })}

                {/* Sweep Filter */}
                <div className="space-y-0.5 pt-1 border-t border-[#222229]">
                  <div className="flex justify-between text-[8px] text-zinc-400">
                    <span>FILTER</span>
                    <button
                      type="button"
                      onClick={() => setFilterB(0)}
                      className="text-rose-400 cursor-pointer"
                    >
                      {filterB === 0 ? 'OFF' : filterB < 0 ? 'LPF' : 'HPF'}
                    </button>
                  </div>
                  <input
                    type="range"
                    min={-1}
                    max={1}
                    step={0.05}
                    value={filterB}
                    onChange={(e) => setFilterB(Number(e.target.value))}
                    className="w-full accent-rose-400"
                  />
                </div>
              </div>
            </div>

            {/* Vertical Channel Volume Faders + Live Dual VU */}
            <div className="flex items-center justify-around bg-[#111115] border border-[#222229] rounded-xl py-2.5 px-2">
              <div className="flex items-center gap-2">
                <input
                  type="range"
                  min={0}
                  max={1}
                  step={0.01}
                  value={volumeA}
                  onChange={(e) => setVolumeA(Number(e.target.value))}
                  className="h-24 w-2 accent-sky-400 cursor-pointer"
                  style={{ writingMode: 'vertical-lr', direction: 'rtl' }}
                  title={`Deck A Volume: ${Math.round(volumeA * 100)}%`}
                />
                <div className="w-2 h-24 bg-zinc-900 rounded-full overflow-hidden flex flex-col justify-end border border-zinc-800">
                  <div
                    className="w-full bg-gradient-to-t from-emerald-400 via-amber-400 to-rose-500 transition-all duration-75"
                    style={{ height: `${Math.round(vuA * 100)}%` }}
                  />
                </div>
              </div>

              <div className="flex flex-col items-center gap-1 text-[8px] font-mono text-zinc-500">
                <span>VOL</span>
                <span className="text-sky-400">{Math.round(volumeA * 100)}%</span>
                <span className="text-rose-400">{Math.round(volumeB * 100)}%</span>
              </div>

              <div className="flex items-center gap-2">
                <div className="w-2 h-24 bg-zinc-900 rounded-full overflow-hidden flex flex-col justify-end border border-zinc-800">
                  <div
                    className="w-full bg-gradient-to-t from-emerald-400 via-amber-400 to-rose-500 transition-all duration-75"
                    style={{ height: `${Math.round(vuB * 100)}%` }}
                  />
                </div>
                <input
                  type="range"
                  min={0}
                  max={1}
                  step={0.01}
                  value={volumeB}
                  onChange={(e) => setVolumeB(Number(e.target.value))}
                  className="h-24 w-2 accent-rose-400 cursor-pointer"
                  style={{ writingMode: 'vertical-lr', direction: 'rtl' }}
                  title={`Deck B Volume: ${Math.round(volumeB * 100)}%`}
                />
              </div>
            </div>
          </div>
        )}

        <DjDeckPanel
          deckId="B"
          accentColor="#fb7185"
          track={trackB}
          isPlaying={isPlayingB}
          isLoading={isLoadingB}
          error={errorB}
          currentTime={currentTimeB}
          duration={durationB}
          bpm={bpmB}
          playbackRate={rateB}
          mainCue={mainCueB}
          hotCues={hotCuesB}
          loop={loopB}
          fx={fxB}
          viewMode={viewMode}
          onOpenSelector={() => setSelectorDeck('Deck B')}
          onTogglePlay={togglePlayB}
          onSeek={seekB}
          onRateChange={setRateB}
          onNudge={setNudgeB}
          onSyncBpm={() => handleSync('B')}
          onTapBpm={() => handleTapBpm('B')}
          onMainCue={() => {
            if (mainCueB !== null) seekB(mainCueB);
            else setMainCueB(currentTimeB);
          }}
          onSetMainCue={() => setMainCueB(currentTimeB)}
          onHotCueClick={(i) => handleHotCue('B', i)}
          onClearHotCue={(i) => {
            const next = [...hotCuesB];
            next[i] = null;
            setHotCuesB(next);
          }}
          onTriggerLoop={(b) => triggerLoop('B', b)}
          onToggleLoop={() => setLoopB((l) => ({ ...l, active: !l.active }))}
          onScaleLoop={(f) => scaleLoop('B', f)}
          onFxChange={setFxB}
        />
      </div>

      {/* ============================================================= */}
      {/* MASTER CROSSFADER + CURVE + AUTO-MIX                          */}
      {/* ============================================================= */}
      <div className="bg-[#15151a] border border-[#25252e] rounded-xl p-3.5 flex flex-col gap-2.5 z-10 shadow-inner">
        <div className="flex flex-wrap items-center justify-between gap-2 text-[10px] font-bold uppercase tracking-wider">
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setCrossfader(-1)}
              className="px-2 py-0.5 rounded bg-sky-500/15 border border-sky-500/35 text-sky-300 cursor-pointer"
            >
              ← DECK A
            </button>
            <button
              type="button"
              onClick={() => setCrossfader(0)}
              className="px-2 py-0.5 rounded bg-[#222229] border border-[#34343f] text-zinc-300 hover:text-white cursor-pointer"
            >
              50 / 50
            </button>
            <button
              type="button"
              onClick={() => setCrossfader(1)}
              className="px-2 py-0.5 rounded bg-rose-500/15 border border-rose-500/35 text-rose-300 cursor-pointer"
            >
              DECK B →
            </button>
          </div>

          <div className="flex items-center gap-1.5">
            <span className="text-zinc-500 text-[9px]">Curve:</span>
            {(['smooth', 'linear', 'cut'] as const).map((c) => (
              <button
                key={c}
                type="button"
                onClick={() => setCfCurve(c)}
                className={`px-2 py-0.5 rounded text-[9px] capitalize border cursor-pointer ${
                  cfCurve === c
                    ? 'bg-white text-black border-white'
                    : 'bg-[#1c1c22] text-zinc-400 border-[#2e2e36] hover:text-white'
                }`}
              >
                {c}
              </button>
            ))}

            <button
              type="button"
              onClick={() => setAutoMixing(crossfader <= 0 ? 'AtoB' : 'BtoA')}
              className={`ml-1 px-2.5 py-0.5 rounded text-[9px] font-black border cursor-pointer transition ${
                autoMixing
                  ? 'bg-emerald-500 text-black border-emerald-400 animate-pulse'
                  : 'bg-[#1e1e26] text-emerald-400 border-emerald-500/35 hover:bg-emerald-500/15'
              }`}
              title="6-second smooth Auto-Mix transition"
            >
              {autoMixing ? 'MIXING...' : crossfader <= 0 ? 'AUTO MIX A→B' : 'AUTO MIX B→A'}
            </button>
          </div>
        </div>

        <input
          type="range"
          min={-1}
          max={1}
          step={0.01}
          value={crossfader}
          onChange={(e) => {
            setAutoMixing(null);
            setCrossfader(Number(e.target.value));
          }}
          className="w-full crossfader-slider"
          title="DJ Crossfader"
        />

        <div className="flex items-center justify-between text-[9px] text-zinc-500 font-mono">
          <span>100% DECK A</span>
          <span className="text-zinc-300">
            {crossfader === 0
              ? 'CENTER BLEND (50/50)'
              : crossfader < 0
              ? `DECK A +${Math.round(-crossfader * 100)}%`
              : `DECK B +${Math.round(crossfader * 100)}%`}
          </span>
          <span>100% DECK B</span>
        </div>
      </div>

      {/* Song Selector Modal */}
      {selectorDeck && (
        <SongSelectorModal
          isOpen={!!selectorDeck}
          onClose={() => setSelectorDeck(null)}
          deckName={selectorDeck}
          savedPlaylists={savedPlaylists}
          onSelectSong={(chosenTrack) => {
            if (selectorDeck === 'Deck A') loadTrackA(chosenTrack);
            else loadTrackB(chosenTrack);
          }}
        />
      )}
    </div>
  );
}
