'use client';

import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useRef,
  useState,
} from 'react';
import {
  AdapterType,
  PlaybackAdapter,
  PlaybackState,
  TrackInfo,
} from '@/types/playback';
import { createAdapter, LocalAudioAdapter } from '@/lib/adapters';
import { resolveNextAutoplayTrack, resolveAutoplayQueue, type AutoplayResult } from '@/lib/playback/autoplay';
import { getSettings, updateSettings, SETTINGS_CHANGED_EVENT, type ShuffleMode } from '@/lib/settings/settings-store';
import { getDspEngine } from '@/lib/audio/dsp-engine';
import { getBackgroundAudioPlugin } from '@/lib/mobile/background-audio';
import { selectSmartPicks, type SmartPickResult } from '@/lib/smartPicks';
import { buildLocalSmartCandidates, fetchNewSuggestionCandidates } from '@/lib/playback/smart-pool';
import {
  getListeningHistory,
  recordPlayStart,
  recordPlayComplete,
  recordPlaySkip,
  recordTransition,
} from '@/lib/playback/listening-history';

interface PlaybackContextValue {
  activeAdapterType: AdapterType;
  activeAdapter: PlaybackAdapter | null;
  currentTrack: TrackInfo | null;
  playbackState: PlaybackState;
  isPlaying: boolean;
  currentTime: number;
  duration: number;
  volume: number;
  isMuted: boolean;
  errorMessage: string | null;
  isSpatial8D: boolean;
  isMuffled: boolean;
  isReverb: boolean;
  isChorus: boolean;
  isNoiseGate: boolean;
  isShuffle: boolean;
  shuffleMode: ShuffleMode;
  setShuffleMode: (mode: ShuffleMode) => void;
  isRepeat: boolean;
  isRawAudioAvailable: boolean;
  nextTrackInQueue: TrackInfo | null;

  upcomingAutoplay: AutoplayResult | null;
  upcomingAutoplayQueue: AutoplayResult[];
  skipUpcomingAutoplay: () => void;
  removeUpcomingAutoplayItem: (trackId: string) => void;
  reorderUpcomingAutoplayItem: (fromIdx: number, toIdx: number) => void;
  isAutoplayTrack: boolean;
  autoplayReason: string;

  upcomingSmartPick: SmartPickResult | null;
  skipUpcomingSmartPick: () => void;
  removeUpcomingSmartPick: (trackId?: string) => void;
  isSmartPickTrack: boolean;
  smartPickReason: string;

  switchAdapter: (type: AdapterType) => Promise<PlaybackAdapter>;
  play: () => Promise<void>;
  pause: () => void;
  togglePlay: () => Promise<void>;
  seek: (seconds: number) => void;
  setVolume: (volume: number) => void;
  toggleMute: () => void;
  nextTrack: () => void;
  previousTrack: () => void;
  toggleShuffle: () => void;
  toggleRepeat: () => void;
  loadPlaylist: (urlOrId: string, preferredType?: AdapterType, trackHint?: Partial<TrackInfo>) => Promise<void>;
  loadCustomLocalFile: (file: File) => Promise<void>;
  toggleSpatial8D: () => void;
  toggleMuffled: () => void;
  toggleReverb: () => void;
  toggleChorus: () => void;
  toggleNoiseGate: () => void;
  playCustomTrackList: (tracks: TrackInfo[], startIndex?: number) => Promise<void>;
  getAudioAnalyser: () => AnalyserNode | null;
  getAudioElement: () => HTMLAudioElement | null;
  getCurrentTime: () => number;
  getPlaybackRate: () => number;
  getQueueSnapshot: () => { tracks: TrackInfo[]; currentIndex: number };
  playQueueIndex: (index: number) => void;
}

const PlaybackContext = createContext<PlaybackContextValue | null>(null);

export function PlaybackProvider({ children }: { children: React.ReactNode }) {
  const [activeAdapterType, setActiveAdapterType] = useState<AdapterType>('local');
  const [activeAdapter, setActiveAdapter] = useState<PlaybackAdapter | null>(null);
  const adapterRef = useRef<PlaybackAdapter | null>(null);

  const [currentTrack, setCurrentTrack] = useState<TrackInfo | null>(null);
  const [playbackState, setPlaybackState] = useState<PlaybackState>('idle');
  const [currentTime, setCurrentTime] = useState<number>(0);
  const currentTimeRef = useRef<number>(0);
  const playlistQueueRef = useRef<{ tracks: TrackInfo[]; currentIndex: number }>({
    tracks: [],
    currentIndex: 0,
  });
  const [duration, setDuration] = useState<number>(0);
  const [nextTrackInQueue, setNextTrackInQueue] = useState<TrackInfo | null>(null);
  const [volume, setVolumeState] = useState<number>(0.8);
  const [isMuted, setIsMuted] = useState<boolean>(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const [isSpatial8D, setIsSpatial8D] = useState<boolean>(false);
  const [isMuffled, setIsMuffled] = useState<boolean>(false);
  const [isReverb, setIsReverb] = useState<boolean>(false);
  const [isChorus, setIsChorus] = useState<boolean>(false);
  const [isNoiseGate, setIsNoiseGate] = useState<boolean>(false);
  const [isRawAudioAvailable, setIsRawAudioAvailable] = useState<boolean>(true);

  // Sync full audio DSP settings (EQ, FX, Master) from settings store into DspEngine
  useEffect(() => {
    const syncDspFromSettings = () => {
      const s = getSettings().audio;
      const dsp = getDspEngine();
      if (s.eq) dsp.applyEq(s.eq);
      if (s.effects) {
        dsp.applyEffects(s.effects);
        setIsSpatial8D(s.effects.spatial8D.enabled);
        setIsMuffled(s.effects.muffled.enabled);
        setIsReverb(s.effects.reverb.enabled);
        setIsChorus(s.effects.chorus.enabled);
        setIsNoiseGate(s.effects.noiseGate.enabled);
      }
      if (s.master) dsp.applyMaster(s.master);

      const adapter = adapterRef.current as unknown as {
        syncAudioSettings?: () => void;
        hasRawAudioAccess?: () => boolean;
      } | null;
      if (adapter && typeof adapter.syncAudioSettings === 'function') {
        adapter.syncAudioSettings();
      }
      if (adapter && typeof adapter.hasRawAudioAccess === 'function') {
        setIsRawAudioAvailable(adapter.hasRawAudioAccess());
      } else {
        setIsRawAudioAvailable(true);
      }
    };

    syncDspFromSettings();
    const onRawAudioChanged = (e: Event) => {
      const ce = e as CustomEvent<boolean>;
      if (typeof ce.detail === 'boolean') {
        setIsRawAudioAvailable(ce.detail);
      }
    };
    window.addEventListener(SETTINGS_CHANGED_EVENT, syncDspFromSettings);
    window.addEventListener('myujiku_raw_audio_changed', onRawAudioChanged);
    return () => {
      window.removeEventListener(SETTINGS_CHANGED_EVENT, syncDspFromSettings);
      window.removeEventListener('myujiku_raw_audio_changed', onRawAudioChanged);
    };
  }, []);

  const [isShuffle, setIsShuffle] = useState<boolean>(false);
  const isShuffleRef = useRef<boolean>(false);
  const [shuffleMode, setShuffleModeState] = useState<ShuffleMode>('smart');
  const shuffleModeRef = useRef<ShuffleMode>('smart');
  const toggleShuffle = useCallback(() => {
    setIsShuffle((prev) => {
      const next = !prev;
      isShuffleRef.current = next;
      return next;
    });
  }, []);
  const setShuffleMode = useCallback((mode: ShuffleMode) => {
    setShuffleModeState(mode);
    shuffleModeRef.current = mode;
    updateSettings('playback', { shuffleMode: mode });
  }, []);

  useEffect(() => {
    const syncPlaybackMode = () => {
      const mode = getSettings().playback.shuffleMode || 'smart';
      setShuffleModeState(mode);
      shuffleModeRef.current = mode;
    };
    syncPlaybackMode();
    window.addEventListener(SETTINGS_CHANGED_EVENT, syncPlaybackMode);
    return () => window.removeEventListener(SETTINGS_CHANGED_EVENT, syncPlaybackMode);
  }, []);

  const [isRepeat, setIsRepeat] = useState<boolean>(false);
  const isRepeatRef = useRef<boolean>(false);
  const toggleRepeat = useCallback(() => {
    setIsRepeat((prev) => {
      const next = !prev;
      isRepeatRef.current = next;
      return next;
    });
  }, []);

  // Autoplay State & Queue (stocks 2-3 upcoming picks)
  const [upcomingAutoplay, setUpcomingAutoplay] = useState<AutoplayResult | null>(null);
  const upcomingAutoplayRef = useRef<AutoplayResult | null>(null);
  const [upcomingAutoplayQueue, setUpcomingAutoplayQueue] = useState<AutoplayResult[]>([]);
  const upcomingAutoplayQueueRef = useRef<AutoplayResult[]>([]);
  const [isAutoplayTrack, setIsAutoplayTrack] = useState<boolean>(false);
  const [autoplayReason, setAutoplayReason] = useState<string>('');
  const manuallyPausedRef = useRef<boolean>(false);
  const historyTrackIdsRef = useRef<Set<string>>(new Set());
  const recentArtistsRef = useRef<string[]>([]);
  const isResolvingAutoplayRef = useRef<boolean>(false);

  // Smart Shuffle State
  const [upcomingSmartPick, setUpcomingSmartPick] = useState<SmartPickResult | null>(null);
  const upcomingSmartPickRef = useRef<SmartPickResult | null>(null);
  const [isSmartPickTrack, setIsSmartPickTrack] = useState<boolean>(false);
  const [smartPickReason, setSmartPickReason] = useState<string>('');
  const sessionRemovedPickIdsRef = useRef<Set<string>>(new Set());
  const shuffledTracksSinceSmartPickRef = useRef<number>(0);
  const isResolvingSmartPickRef = useRef<boolean>(false);
  const lastPlayedTrackRef = useRef<TrackInfo | null>(null);

  const isInListenTogetherRoom = (): boolean =>
    typeof window !== 'undefined' && window.location.pathname.startsWith('/together/');

  const triggerSmartPickPrefetch = useCallback(async (track: TrackInfo) => {
    if (
      !isShuffleRef.current ||
      shuffleModeRef.current !== 'smart' ||
      isInListenTogetherRoom() ||
      isResolvingSmartPickRef.current ||
      upcomingSmartPickRef.current
    ) {
      return;
    }
    const settings = getSettings();
    isResolvingSmartPickRef.current = true;
    try {
      const localCands = buildLocalSmartCandidates();
      let allCands = localCands;
      const newPct = settings.playback.smartIncludeNewPct ?? 20;
      if (newPct > 0) {
        const extra = await fetchNewSuggestionCandidates(
          track,
          historyTrackIdsRef.current,
          recentArtistsRef.current
        );
        if (extra.length > 0) allCands = [...localCands, ...extra];
      }
      const history = getListeningHistory();
      const queueIds = new Set(playlistQueueRef.current.tracks.map((t) => t.id));
      const picks = selectSmartPicks({
        currentTrack: track,
        candidates: allCands,
        historyTracks: history.tracks,
        transitions: history.transitions,
        recentTrackIds: historyTrackIdsRef.current,
        queueTrackIds: queueIds,
        sessionRemovedIds: sessionRemovedPickIdsRef.current,
        recentArtists: recentArtistsRef.current,
        includeNewPct: newPct,
        count: 1,
        seed: Date.now() & 0xfffffff,
      });
      if (picks[0]) {
        upcomingSmartPickRef.current = picks[0];
        setUpcomingSmartPick(picks[0]);
      }
    } catch {}
    isResolvingSmartPickRef.current = false;
  }, []);

  const removeUpcomingSmartPick = useCallback(
    (trackId?: string) => {
      const idToRemove = trackId || upcomingSmartPickRef.current?.track.id;
      if (idToRemove) {
        sessionRemovedPickIdsRef.current.add(idToRemove);
      }
      upcomingSmartPickRef.current = null;
      setUpcomingSmartPick(null);
      if (currentTrack) {
        triggerSmartPickPrefetch(currentTrack);
      }
    },
    [currentTrack, triggerSmartPickPrefetch]
  );

  const skipUpcomingSmartPick = useCallback(() => {
    removeUpcomingSmartPick();
  }, [removeUpcomingSmartPick]);

  const syncAutoplayQueue = useCallback((nextQueue: AutoplayResult[]) => {
    upcomingAutoplayQueueRef.current = nextQueue;
    setUpcomingAutoplayQueue(nextQueue);
    const head = nextQueue[0] ?? null;
    upcomingAutoplayRef.current = head;
    setUpcomingAutoplay(head);
  }, []);

  const triggerAutoplayPrefetch = useCallback(async (track: TrackInfo) => {
    if (isInListenTogetherRoom()) return;
    if (isResolvingAutoplayRef.current || upcomingAutoplayQueueRef.current.length >= 3) return;
    const settings = getSettings();
    if (!settings.playback.autoplay) return;

    isResolvingAutoplayRef.current = true;
    try {
      const existingIds = new Set<string>([
        ...sessionRemovedPickIdsRef.current,
        ...upcomingAutoplayQueueRef.current.map((q) => q.track.id),
      ]);
      const needed = 3 - upcomingAutoplayQueueRef.current.length;
      const sourceMode = settings.playback.autoplaySource || 'familiar';
      const picks = await resolveAutoplayQueue(
        track,
        historyTrackIdsRef.current,
        recentArtistsRef.current,
        false,
        sourceMode,
        needed,
        existingIds
      );
      if (picks.length > 0) {
        const merged = [...upcomingAutoplayQueueRef.current, ...picks].slice(0, 3);
        syncAutoplayQueue(merged);
      }
    } catch {}
    isResolvingAutoplayRef.current = false;
  }, [syncAutoplayQueue]);

  const removeUpcomingAutoplayItem = useCallback((trackId: string) => {
    sessionRemovedPickIdsRef.current.add(trackId);
    const filtered = upcomingAutoplayQueueRef.current.filter((item) => item.track.id !== trackId);
    syncAutoplayQueue(filtered);
    if (currentTrack) {
      triggerAutoplayPrefetch(currentTrack);
    }
  }, [currentTrack, syncAutoplayQueue, triggerAutoplayPrefetch]);

  const reorderUpcomingAutoplayItem = useCallback((fromIdx: number, toIdx: number) => {
    const arr = [...upcomingAutoplayQueueRef.current];
    if (fromIdx < 0 || fromIdx >= arr.length || toIdx < 0 || toIdx >= arr.length || fromIdx === toIdx) {
      return;
    }
    const [moved] = arr.splice(fromIdx, 1);
    arr.splice(toIdx, 0, moved);
    syncAutoplayQueue(arr);
  }, [syncAutoplayQueue]);

  const skipUpcomingAutoplay = useCallback(() => {
    const head = upcomingAutoplayQueueRef.current[0];
    if (head) {
      removeUpcomingAutoplayItem(head.track.id);
    } else if (currentTrack) {
      triggerAutoplayPrefetch(currentTrack);
    }
  }, [currentTrack, removeUpcomingAutoplayItem, triggerAutoplayPrefetch]);

  const playCustomTrackListRef = useRef<((tracks: TrackInfo[], startIndex?: number) => Promise<void>) | null>(null);
  const playInjectedTrackRef = useRef<((track: TrackInfo) => Promise<void>) | null>(null);

  const playAutoplayOnDemand = useCallback(
    async (endedTrack: TrackInfo) => {
      if (isInListenTogetherRoom()) return;
      if (typeof window !== 'undefined' && (window as unknown as { __MYUJIKU_RADIO_ACTIVE__?: boolean }).__MYUJIKU_RADIO_ACTIVE__) return;
      const settings = getSettings();
      if (!settings.playback.autoplay) return;
      if (!playCustomTrackListRef.current) return;

      try {
        const sourceMode = settings.playback.autoplaySource || 'familiar';
        const picks = await resolveAutoplayQueue(
          endedTrack,
          historyTrackIdsRef.current,
          recentArtistsRef.current,
          false,
          sourceMode,
          3,
          sessionRemovedPickIdsRef.current
        );
        if (picks.length > 0 && playCustomTrackListRef.current) {
          const [first, ...rest] = picks;
          syncAutoplayQueue(rest);
          setIsSmartPickTrack(false);
          setIsAutoplayTrack(true);
          setAutoplayReason(first.reason);
          await playCustomTrackListRef.current([first.track], 0);
          return;
        }
        const fallback = await resolveNextAutoplayTrack(
          endedTrack,
          historyTrackIdsRef.current,
          recentArtistsRef.current,
          false
        );
        if (fallback && playCustomTrackListRef.current) {
          setIsSmartPickTrack(false);
          setIsAutoplayTrack(true);
          setAutoplayReason(fallback.reason);
          await playCustomTrackListRef.current([fallback.track], 0);
        }
      } catch {}
    },
    [syncAutoplayQueue]
  );

  // Bind subscriptions from an adapter
  const attachAdapterListeners = useCallback((adapter: PlaybackAdapter) => {
    const unsubPos = adapter.onPositionChange((pos) => {
      currentTimeRef.current = pos;
      setCurrentTime(pos);
      const d = adapter.getDuration();
      if (d > 0) {
        setDuration(d);
        // Prefetch next candidate ~30s before song ends
        if (d - pos <= 30 && currentTrack) {
          if (isShuffleRef.current && shuffleModeRef.current === 'smart' && !isInListenTogetherRoom()) {
            triggerSmartPickPrefetch(currentTrack);
          }
          triggerAutoplayPrefetch(currentTrack);
        }
      }
    });
    const unsubTrack = adapter.onTrackChange((track) => {
      currentTimeRef.current = 0;
      setCurrentTime(0);
      setCurrentTrack(track);
      if (track) {
        if (lastPlayedTrackRef.current && lastPlayedTrackRef.current.id !== track.id) {
          recordTransition(lastPlayedTrackRef.current, track);
        }
        lastPlayedTrackRef.current = track;
        recordPlayStart(track);

        historyTrackIdsRef.current.add(track.id);
        if (historyTrackIdsRef.current.size > 50) {
          const first = historyTrackIdsRef.current.values().next().value;
          if (first) historyTrackIdsRef.current.delete(first);
        }
        if (track.artist) {
          recentArtistsRef.current.push(track.artist);
          if (recentArtistsRef.current.length > 50) {
            recentArtistsRef.current.shift();
          }
        }
      }
      if (track && track.duration > 0) {
        setDuration(track.duration);
      } else {
        const d = adapter.getDuration();
        if (d > 0) {
          setDuration(d);
        }
      }
    });
    const unsubState = adapter.onStateChange((state) => {
      setPlaybackState(state);
      if (state === 'ended') {
        if (currentTrack) {
          recordPlayComplete(currentTrack);
        }
        if (manuallyPausedRef.current) return;
        const { tracks, currentIndex } = playlistQueueRef.current;
        if (tracks.length > 0 && playCustomTrackListRef.current) {
          if (isShuffleRef.current && tracks.length > 1) {
            const interval = getSettings().playback.smartPicksInterval || 2;
            if (
              shuffleModeRef.current === 'smart' &&
              !isInListenTogetherRoom() &&
              shuffledTracksSinceSmartPickRef.current >= interval &&
              upcomingSmartPickRef.current &&
              playInjectedTrackRef.current
            ) {
              const pick = upcomingSmartPickRef.current;
              upcomingSmartPickRef.current = null;
              setUpcomingSmartPick(null);
              shuffledTracksSinceSmartPickRef.current = 0;
              setIsAutoplayTrack(false);
              setIsSmartPickTrack(true);
              setSmartPickReason(pick.reason);
              playInjectedTrackRef.current(pick.track);
              return;
            }
            shuffledTracksSinceSmartPickRef.current += 1;
            setIsSmartPickTrack(false);
            setSmartPickReason('');
            let nextIdx = Math.floor(Math.random() * tracks.length);
            if (nextIdx === currentIndex) {
              nextIdx = (currentIndex + 1) % tracks.length;
            }
            playCustomTrackListRef.current(tracks, nextIdx);
          } else if (currentIndex + 1 < tracks.length) {
            setIsSmartPickTrack(false);
            setSmartPickReason('');
            playCustomTrackListRef.current(tracks, currentIndex + 1);
          } else if (isRepeatRef.current) {
            setIsSmartPickTrack(false);
            setSmartPickReason('');
            playCustomTrackListRef.current(tracks, 0);
          } else if (
            !isInListenTogetherRoom() &&
            !(typeof window !== 'undefined' && (window as unknown as { __MYUJIKU_RADIO_ACTIVE__?: boolean }).__MYUJIKU_RADIO_ACTIVE__) &&
            getSettings().playback.autoplay
          ) {
            if (upcomingAutoplayQueueRef.current.length > 0) {
              const [nextPick, ...rest] = upcomingAutoplayQueueRef.current;
              syncAutoplayQueue(rest);
              setIsSmartPickTrack(false);
              setIsAutoplayTrack(true);
              setAutoplayReason(nextPick.reason);
              playCustomTrackListRef.current([nextPick.track], 0);
            } else if (currentTrack || lastPlayedTrackRef.current) {
              void playAutoplayOnDemand(currentTrack || lastPlayedTrackRef.current!);
            }
          }
        } else if (
          !isInListenTogetherRoom() &&
          !(typeof window !== 'undefined' && (window as unknown as { __MYUJIKU_RADIO_ACTIVE__?: boolean }).__MYUJIKU_RADIO_ACTIVE__) &&
          getSettings().playback.autoplay &&
          playCustomTrackListRef.current
        ) {
          if (upcomingAutoplayQueueRef.current.length > 0) {
            const [nextPick, ...rest] = upcomingAutoplayQueueRef.current;
            syncAutoplayQueue(rest);
            setIsSmartPickTrack(false);
            setIsAutoplayTrack(true);
            setAutoplayReason(nextPick.reason);
            playCustomTrackListRef.current([nextPick.track], 0);
          } else if (currentTrack || lastPlayedTrackRef.current) {
            void playAutoplayOnDemand(currentTrack || lastPlayedTrackRef.current!);
          }
        }
      }
    });
    const unsubErr = adapter.onError((err) => setErrorMessage(err));

    return () => {
      unsubPos();
      unsubTrack();
      unsubState();
      unsubErr();
    };
  }, [currentTrack, playAutoplayOnDemand, triggerAutoplayPrefetch, triggerSmartPickPrefetch]);

  // Initialize active adapter on mount or type change
  useEffect(() => {
    let cleanSubs: (() => void) | null = null;
    let isCancelled = false;

    const init = async () => {
      if (adapterRef.current && adapterRef.current.name === activeAdapterType) {
        return;
      }

      if (adapterRef.current) {
        adapterRef.current.cleanup();
      }

      const newAdapter = createAdapter(activeAdapterType);
      adapterRef.current = newAdapter;
      setActiveAdapter(newAdapter);

      cleanSubs = attachAdapterListeners(newAdapter);
      await newAdapter.initialize();

      if (!isCancelled) {
        newAdapter.setVolume(isMuted ? 0 : volume);
        const fx = newAdapter as unknown as {
          setSpatial8D?: (b: boolean) => void;
          setMuffled?: (b: boolean) => void;
          setReverb?: (b: boolean) => void;
          setChorus?: (b: boolean) => void;
          setNoiseGate?: (b: boolean) => void;
        };
        if (typeof fx.setSpatial8D === 'function') fx.setSpatial8D(isSpatial8D);
        if (typeof fx.setMuffled === 'function') fx.setMuffled(isMuffled);
        if (typeof fx.setReverb === 'function') fx.setReverb(isReverb);
        if (typeof fx.setChorus === 'function') fx.setChorus(isChorus);
        if (typeof fx.setNoiseGate === 'function') fx.setNoiseGate(isNoiseGate);
      }
    };

    init().catch((err) => {
      console.error('Failed to initialize playback adapter:', err);
    });

    return () => {
      isCancelled = true;
      if (cleanSubs) cleanSubs();
    };
  }, [activeAdapterType, attachAdapterListeners]);

  // Sync volume & mute to the active adapter without rebuilding it
  useEffect(() => {
    if (adapterRef.current) {
      adapterRef.current.setVolume(isMuted ? 0 : volume);
    }
  }, [isMuted, volume]);

  const switchAdapter = useCallback(
    async (type: AdapterType): Promise<PlaybackAdapter> => {
      if (adapterRef.current && adapterRef.current.name === type) {
        return adapterRef.current;
      }

      setErrorMessage(null);
      setCurrentTime(0);

      if (adapterRef.current) {
        adapterRef.current.cleanup();
        adapterRef.current = null;
      }

      const newAdapter = createAdapter(type);
      adapterRef.current = newAdapter;
      setActiveAdapter(newAdapter);
      setActiveAdapterType(type);

      attachAdapterListeners(newAdapter);
      await newAdapter.initialize();
      newAdapter.setVolume(isMuted ? 0 : volume);
      const fx = newAdapter as unknown as {
        setSpatial8D?: (b: boolean) => void;
        setMuffled?: (b: boolean) => void;
        setReverb?: (b: boolean) => void;
        setChorus?: (b: boolean) => void;
        setNoiseGate?: (b: boolean) => void;
      };
      if (typeof fx.setSpatial8D === 'function') fx.setSpatial8D(isSpatial8D);
      if (typeof fx.setMuffled === 'function') fx.setMuffled(isMuffled);
      if (typeof fx.setReverb === 'function') fx.setReverb(isReverb);
      if (typeof fx.setChorus === 'function') fx.setChorus(isChorus);
      if (typeof fx.setNoiseGate === 'function') fx.setNoiseGate(isNoiseGate);

      return newAdapter;
    },
    [attachAdapterListeners, isMuted, volume]
  );

  const play = useCallback(async () => {
    manuallyPausedRef.current = false;
    if (adapterRef.current) {
      setErrorMessage(null);
      await adapterRef.current.play();
    }
  }, []);

  const pause = useCallback(() => {
    manuallyPausedRef.current = true;
    if (adapterRef.current) {
      adapterRef.current.pause();
    }
  }, []);

  const togglePlay = useCallback(async () => {
    if (!adapterRef.current) return;
    if (playbackState === 'playing') {
      manuallyPausedRef.current = true;
      adapterRef.current.pause();
    } else {
      manuallyPausedRef.current = false;
      await adapterRef.current.play();
    }
  }, [playbackState]);

  const seek = useCallback((seconds: number) => {
    currentTimeRef.current = seconds;
    if (adapterRef.current) {
      adapterRef.current.seek(seconds);
    }
  }, []);

  const setVolume = useCallback((newVol: number) => {
    const clamped = Math.max(0, Math.min(1, newVol));
    setVolumeState(clamped);
    if (adapterRef.current) {
      adapterRef.current.setVolume(isMuted ? 0 : clamped);
    }
  }, [isMuted]);

  const toggleMute = useCallback(() => {
    const nextMuted = !isMuted;
    setIsMuted(nextMuted);
    if (adapterRef.current) {
      adapterRef.current.setVolume(nextMuted ? 0 : volume);
    }
  }, [isMuted, volume]);

  const playCustomTrackList = useCallback(
    async (tracks: TrackInfo[], startIndex = 0) => {
      if (!tracks || tracks.length === 0) return;
      manuallyPausedRef.current = false;
      const index = Math.max(0, Math.min(tracks.length - 1, startIndex));
      playlistQueueRef.current = { tracks, currentIndex: index };
      setNextTrackInQueue(index + 1 < tracks.length ? tracks[index + 1] : (tracks.length > 1 && isRepeatRef.current ? tracks[0] : null));

      const track = tracks[index];
      setErrorMessage(null);
      currentTimeRef.current = 0;
      setCurrentTime(0);
      setDuration(track.duration || 0);

      const targetType: AdapterType = track.source === 'local' ? 'local' : 'youtube';
      let adapter = adapterRef.current;
      if (!adapter || adapter.name !== targetType) {
        adapter = await switchAdapter(targetType);
      }

      if (adapter) {
        if ('loadTrack' in adapter && typeof (adapter as { loadTrack?: (t: TrackInfo) => Promise<void> }).loadTrack === 'function') {
          await (adapter as { loadTrack: (t: TrackInfo) => Promise<void> }).loadTrack(track);
        } else {
          await adapter.loadPlaylist(track.sourceUrl || track.id, track);
        }
        await adapter.play();
      }
    },
    [switchAdapter]
  );

  useEffect(() => {
    playCustomTrackListRef.current = playCustomTrackList;
  }, [playCustomTrackList]);

  const playInjectedTrack = useCallback(
    async (track: TrackInfo) => {
      manuallyPausedRef.current = false;
      setErrorMessage(null);
      currentTimeRef.current = 0;
      setCurrentTime(0);
      setDuration(track.duration || 0);
      const targetType: AdapterType = track.source === 'local' ? 'local' : 'youtube';
      let adapter = adapterRef.current;
      if (!adapter || adapter.name !== targetType) {
        adapter = await switchAdapter(targetType);
      }
      if (adapter) {
        if ('loadTrack' in adapter && typeof (adapter as { loadTrack?: (t: TrackInfo) => Promise<void> }).loadTrack === 'function') {
          await (adapter as { loadTrack: (t: TrackInfo) => Promise<void> }).loadTrack(track);
        } else {
          await adapter.loadPlaylist(track.sourceUrl || track.id, track);
        }
        await adapter.play();
      }
    },
    [switchAdapter]
  );

  useEffect(() => {
    playInjectedTrackRef.current = playInjectedTrack;
  }, [playInjectedTrack]);

  const nextTrack = useCallback(() => {
    manuallyPausedRef.current = false;
    if (currentTrack && duration > 10 && currentTimeRef.current / duration < 0.35) {
      recordPlaySkip(currentTrack);
    }
    const { tracks, currentIndex } = playlistQueueRef.current;
    if (tracks.length > 0) {
      // If on the last track with Repeat off and Autoplay enabled, continue into Autoplay (shuffle on or off)
      if (
        currentIndex === tracks.length - 1 &&
        !isRepeatRef.current &&
        !isInListenTogetherRoom() &&
        upcomingAutoplayQueueRef.current.length > 0 &&
        getSettings().playback.autoplay
      ) {
        const [nextPick, ...rest] = upcomingAutoplayQueueRef.current;
        syncAutoplayQueue(rest);
        setIsSmartPickTrack(false);
        setIsAutoplayTrack(true);
        setAutoplayReason(nextPick.reason);
        playCustomTrackList([nextPick.track], 0);
        return;
      }
      if (isShuffleRef.current && tracks.length > 1) {
        const interval = getSettings().playback.smartPicksInterval || 2;
        if (
          shuffleModeRef.current === 'smart' &&
          !isInListenTogetherRoom() &&
          shuffledTracksSinceSmartPickRef.current >= interval &&
          upcomingSmartPickRef.current &&
          playInjectedTrackRef.current
        ) {
          const pick = upcomingSmartPickRef.current;
          upcomingSmartPickRef.current = null;
          setUpcomingSmartPick(null);
          shuffledTracksSinceSmartPickRef.current = 0;
          setIsAutoplayTrack(false);
          setIsSmartPickTrack(true);
          setSmartPickReason(pick.reason);
          playInjectedTrackRef.current(pick.track);
          return;
        }
        shuffledTracksSinceSmartPickRef.current += 1;
        setIsSmartPickTrack(false);
        setSmartPickReason('');
        let nextIdx = Math.floor(Math.random() * tracks.length);
        if (nextIdx === currentIndex) {
          nextIdx = (currentIndex + 1) % tracks.length;
        }
        playCustomTrackList(tracks, nextIdx);
        return;
      }
      if (currentIndex + 1 < tracks.length) {
        setIsSmartPickTrack(false);
        setSmartPickReason('');
        playCustomTrackList(tracks, currentIndex + 1);
        return;
      }
      if (isRepeatRef.current) {
        setIsSmartPickTrack(false);
        setSmartPickReason('');
        playCustomTrackList(tracks, 0);
        return;
      }
      if (
        !isInListenTogetherRoom() &&
        upcomingAutoplayQueueRef.current.length > 0 &&
        getSettings().playback.autoplay
      ) {
        const [nextPick, ...rest] = upcomingAutoplayQueueRef.current;
        syncAutoplayQueue(rest);
        setIsSmartPickTrack(false);
        setIsAutoplayTrack(true);
        setAutoplayReason(nextPick.reason);
        playCustomTrackList([nextPick.track], 0);
        return;
      }
    }
    const adapter = adapterRef.current;
    if (adapter && 'nextTrack' in adapter && typeof (adapter as { nextTrack?: () => void }).nextTrack === 'function') {
      (adapter as { nextTrack: () => void }).nextTrack();
    }
  }, [currentTrack, duration, playCustomTrackList, syncAutoplayQueue]);

  const previousTrack = useCallback(() => {
    const { tracks, currentIndex } = playlistQueueRef.current;
    if (tracks.length > 0) {
      if (currentIndex > 0) {
        playCustomTrackList(tracks, currentIndex - 1);
        return;
      }
      if (isRepeatRef.current) {
        playCustomTrackList(tracks, tracks.length - 1);
        return;
      }
    }
    const adapter = adapterRef.current;
    if (adapter && 'previousTrack' in adapter && typeof (adapter as { previousTrack?: () => void }).previousTrack === 'function') {
      (adapter as { previousTrack: () => void }).previousTrack();
    }
  }, [playCustomTrackList]);

  // Listen to desktop hardware media keys
  useEffect(() => {
    if (typeof window !== 'undefined') {
      const desktop =
        (window as unknown as { chillcastDesktop?: { onMediaKey: (cb: (k: string) => void) => () => void } }).chillcastDesktop ||
        (window as unknown as { myujikuDesktop?: { onMediaKey: (cb: (k: string) => void) => () => void } }).myujikuDesktop;
      if (desktop) {
        const cleanup = desktop.onMediaKey((key: string) => {
          if (key === 'play-pause') {
            togglePlay();
          } else if (key === 'next') {
            nextTrack();
          } else if (key === 'prev') {
            previousTrack();
          }
        });
        return cleanup;
      }
    }
  }, [togglePlay, nextTrack, previousTrack]);

  const loadPlaylist = useCallback(
    async (urlOrId: string, preferredType?: AdapterType, trackHint?: Partial<TrackInfo>) => {
      setErrorMessage(null);
      setCurrentTime(0);
      setDuration(trackHint?.duration || 0);
      playlistQueueRef.current = { tracks: [], currentIndex: 0 };

      // Auto-detect or select adapter type
      let targetType = preferredType;
      if (!targetType) {
        if (urlOrId.includes('spotify.com')) {
          targetType = 'spotify';
        } else if (
          urlOrId.includes('youtube.com') ||
          urlOrId.includes('youtu.be') ||
          /^[a-zA-Z0-9_-]{11}$/.test(urlOrId.trim()) ||
          /^(PL|RD|OLAK5uy)[a-zA-Z0-9_-]{10,}$/.test(urlOrId.trim())
        ) {
          targetType = 'youtube';
        } else {
          targetType = activeAdapterType;
        }
      }

      let adapter = adapterRef.current;
      if (!adapter || adapter.name !== targetType) {
        adapter = await switchAdapter(targetType);
      }

      if (adapter) {
        const loadedTracks = await adapter.loadPlaylist(urlOrId, trackHint);
        if (Array.isArray(loadedTracks) && loadedTracks.length > 0) {
          playlistQueueRef.current = { tracks: loadedTracks, currentIndex: 0 };
          setNextTrackInQueue(loadedTracks.length > 1 ? loadedTracks[1] : null);
        } else {
          setNextTrackInQueue(null);
        }
        await adapter.play();
      }
    },
    [activeAdapterType, switchAdapter]
  );

  const loadCustomLocalFile = useCallback(
    async (file: File) => {
      let adapter = adapterRef.current;
      if (!(adapter instanceof LocalAudioAdapter)) {
        adapter = await switchAdapter('local');
      }
      if (adapter instanceof LocalAudioAdapter) {
        setErrorMessage(null);
        setCurrentTime(0);
        setDuration(0);
        await adapter.loadCustomFile(file);
        await adapter.play();
      }
    },
    [switchAdapter]
  );

  const toggleSpatial8D = useCallback(() => {
    setIsSpatial8D((prev) => {
      const next = !prev;
      const curAudio = getSettings().audio;
      updateSettings('audio', {
        spatial8DEnabled: next,
        effects: { ...curAudio.effects, spatial8D: { ...curAudio.effects.spatial8D, enabled: next } },
      });
      return next;
    });
  }, []);

  const toggleMuffled = useCallback(() => {
    setIsMuffled((prev) => {
      const next = !prev;
      const curAudio = getSettings().audio;
      updateSettings('audio', {
        muffledEnabled: next,
        effects: { ...curAudio.effects, muffled: { ...curAudio.effects.muffled, enabled: next } },
      });
      return next;
    });
  }, []);

  const toggleReverb = useCallback(() => {
    setIsReverb((prev) => {
      const next = !prev;
      const curAudio = getSettings().audio;
      updateSettings('audio', {
        effects: { ...curAudio.effects, reverb: { ...curAudio.effects.reverb, enabled: next } },
      });
      return next;
    });
  }, []);

  const toggleChorus = useCallback(() => {
    setIsChorus((prev) => {
      const next = !prev;
      const curAudio = getSettings().audio;
      updateSettings('audio', {
        effects: { ...curAudio.effects, chorus: { ...curAudio.effects.chorus, enabled: next } },
      });
      return next;
    });
  }, []);

  const toggleNoiseGate = useCallback(() => {
    setIsNoiseGate((prev) => {
      const next = !prev;
      const curAudio = getSettings().audio;
      updateSettings('audio', {
        effects: { ...curAudio.effects, noiseGate: { ...curAudio.effects.noiseGate, enabled: next } },
      });
      return next;
    });
  }, []);

  // Keep adapter effects in sync
  useEffect(() => {
    const adapter = adapterRef.current;
    if (adapter && 'setSpatial8D' in adapter && typeof (adapter as unknown as { setSpatial8D: (b: boolean) => void }).setSpatial8D === 'function') {
      (adapter as unknown as { setSpatial8D: (b: boolean) => void }).setSpatial8D(isSpatial8D);
    }
    if (adapter && 'setMuffled' in adapter && typeof (adapter as unknown as { setMuffled: (b: boolean) => void }).setMuffled === 'function') {
      (adapter as unknown as { setMuffled: (b: boolean) => void }).setMuffled(isMuffled);
    }
    if (adapter && 'setReverb' in adapter && typeof (adapter as unknown as { setReverb: (b: boolean) => void }).setReverb === 'function') {
      (adapter as unknown as { setReverb: (b: boolean) => void }).setReverb(isReverb);
    }
    if (adapter && 'setChorus' in adapter && typeof (adapter as unknown as { setChorus: (b: boolean) => void }).setChorus === 'function') {
      (adapter as unknown as { setChorus: (b: boolean) => void }).setChorus(isChorus);
    }
    if (adapter && 'setNoiseGate' in adapter && typeof (adapter as unknown as { setNoiseGate: (b: boolean) => void }).setNoiseGate === 'function') {
      (adapter as unknown as { setNoiseGate: (b: boolean) => void }).setNoiseGate(isNoiseGate);
    }
  }, [activeAdapter, isSpatial8D, isMuffled, isReverb, isChorus, isNoiseGate]);

  const isPlaying = playbackState === 'playing';

  const getQueueSnapshot = useCallback(() => {
    const { tracks, currentIndex } = playlistQueueRef.current;
    return { tracks: [...tracks], currentIndex };
  }, []);

  const playQueueIndex = useCallback(
    (index: number) => {
      const { tracks } = playlistQueueRef.current;
      if (tracks.length === 0) return;
      const clamped = ((index % tracks.length) + tracks.length) % tracks.length;
      playCustomTrackList(tracks, clamped);
    },
    [playCustomTrackList]
  );

  const getAudioAnalyser = useCallback((): AnalyserNode | null => {
    if (adapterRef.current && typeof adapterRef.current.getAnalyser === 'function') {
      return adapterRef.current.getAnalyser();
    }
    return null;
  }, []);

  const getAudioElement = useCallback((): HTMLAudioElement | null => {
    if (adapterRef.current && typeof adapterRef.current.getAudioElement === 'function') {
      return adapterRef.current.getAudioElement();
    }
    return null;
  }, []);

  const getCurrentTime = useCallback((): number => {
    if (adapterRef.current && typeof adapterRef.current.getPosition === 'function') {
      const pos = adapterRef.current.getPosition();
      if (typeof pos === 'number' && !isNaN(pos)) {
        currentTimeRef.current = pos;
        return pos;
      }
    }
    return currentTimeRef.current;
  }, []);

  const getPlaybackRate = useCallback((): number => {
    if (adapterRef.current && typeof adapterRef.current.getPlaybackRate === 'function') {
      const rate = adapterRef.current.getPlaybackRate();
      if (typeof rate === 'number' && rate > 0) {
        return rate;
      }
    }
    return 1.0;
  }, []);

  // Sync Background Playback setting & native Android notification bar actions
  const backgroundActionRefs = useRef({ play, pause, nextTrack, previousTrack, seek });
  useEffect(() => {
    backgroundActionRefs.current = { play, pause, nextTrack, previousTrack, seek };
  }, [play, pause, nextTrack, previousTrack, seek]);

  useEffect(() => {
    const plugin = getBackgroundAudioPlugin();
    const syncSetting = () => {
      const enabled = getSettings().playback.backgroundPlayback ?? true;
      plugin?.setEnabled({ enabled }).catch(() => {});
    };
    syncSetting();
    window.addEventListener(SETTINGS_CHANGED_EVENT, syncSetting);

    let handlePromise: Promise<{ remove: () => Promise<void> }> | null = null;
    if (plugin) {
      handlePromise = plugin.addListener('mediaAction', (data) => {
        const actions = backgroundActionRefs.current;
        if (data.action === 'play') void actions.play();
        else if (data.action === 'pause') actions.pause();
        else if (data.action === 'next') void actions.nextTrack();
        else if (data.action === 'previous') void actions.previousTrack();
        else if (data.action === 'seek' && typeof data.positionSec === 'number') {
          actions.seek(data.positionSec);
        }
      });
    }

    return () => {
      window.removeEventListener(SETTINGS_CHANGED_EVENT, syncSetting);
      handlePromise?.then((h) => h.remove()).catch(() => {});
    };
  }, []);

  // Update Android notification bar & Web MediaSession whenever track, play state, or duration changes
  useEffect(() => {
    const isCurrentlyPlaying = playbackState === 'playing' || playbackState === 'buffering';
    const plugin = getBackgroundAudioPlugin();
    const bgEnabled = getSettings().playback.backgroundPlayback ?? true;

    const pushMediaSessionUpdate = () => {
      const posSec = Math.max(0, getCurrentTime() || 0);
      const durSec = Math.max(0, duration || currentTrack?.duration || 0);

      if (plugin) {
        if (currentTrack && bgEnabled) {
          plugin
            .updateNowPlaying({
              title: currentTrack.title || 'MyuJiku',
              artist: currentTrack.artist || 'MyuJiku',
              artworkUrl: currentTrack.artworkUrl || '',
              isPlaying: playbackState === 'playing',
              positionMs: Math.round(posSec * 1000),
              durationMs: Math.round(durSec * 1000),
            })
            .catch(() => {});
        } else if (!bgEnabled) {
          plugin.stop().catch(() => {});
        }
      }

      if (typeof navigator !== 'undefined' && 'mediaSession' in navigator) {
        try {
          if (currentTrack) {
            navigator.mediaSession.metadata = new MediaMetadata({
              title: currentTrack.title || 'MyuJiku',
              artist: currentTrack.artist || 'MyuJiku',
              album: currentTrack.album || 'MyuJiku',
              artwork: currentTrack.artworkUrl
                ? [{ src: currentTrack.artworkUrl, sizes: '512x512', type: 'image/jpeg' }]
                : [],
            });
          }
          navigator.mediaSession.playbackState = isCurrentlyPlaying ? 'playing' : 'paused';
          if (durSec > 0 && typeof navigator.mediaSession.setPositionState === 'function') {
            navigator.mediaSession.setPositionState({
              duration: durSec,
              playbackRate: 1.0,
              position: Math.min(posSec, durSec),
            });
          }
          navigator.mediaSession.setActionHandler('play', () => {
            void backgroundActionRefs.current.play();
          });
          navigator.mediaSession.setActionHandler('pause', () => {
            backgroundActionRefs.current.pause();
          });
          navigator.mediaSession.setActionHandler('nexttrack', () => {
            void backgroundActionRefs.current.nextTrack();
          });
          navigator.mediaSession.setActionHandler('previoustrack', () => {
            void backgroundActionRefs.current.previousTrack();
          });
          navigator.mediaSession.setActionHandler('seekto', (details) => {
            if (typeof details.seekTime === 'number') {
              backgroundActionRefs.current.seek(details.seekTime);
            }
          });
        } catch {
          // Ignore on browsers/webviews with partial MediaSession support
        }
      }
    };

    pushMediaSessionUpdate();

    if (!isCurrentlyPlaying || !currentTrack) return;
    const syncTimer = window.setInterval(pushMediaSessionUpdate, 5000);
    return () => window.clearInterval(syncTimer);
  }, [currentTrack, playbackState, duration, getCurrentTime]);

  return (
    <PlaybackContext.Provider
      value={{
        activeAdapterType,
        activeAdapter,
        currentTrack,
        playbackState,
        isPlaying,
        currentTime,
        duration,
        volume,
        isMuted,
        errorMessage,
        isSpatial8D,
        isMuffled,
        isReverb,
        isChorus,
        isNoiseGate,
        isShuffle,
        shuffleMode,
        setShuffleMode,
        isRepeat,
        isRawAudioAvailable,
        nextTrackInQueue,
        upcomingAutoplay,
        upcomingAutoplayQueue,
        skipUpcomingAutoplay,
        removeUpcomingAutoplayItem,
        reorderUpcomingAutoplayItem,
        isAutoplayTrack,
        autoplayReason,
        upcomingSmartPick,
        skipUpcomingSmartPick,
        removeUpcomingSmartPick,
        isSmartPickTrack,
        smartPickReason,
        switchAdapter,
        play,
        pause,
        togglePlay,
        seek,
        setVolume,
        toggleMute,
        nextTrack,
        previousTrack,
        toggleShuffle,
        toggleRepeat,
        loadPlaylist,
        loadCustomLocalFile,
        toggleSpatial8D,
        toggleMuffled,
        toggleReverb,
        toggleChorus,
        toggleNoiseGate,
        playCustomTrackList,
        getAudioAnalyser,
        getAudioElement,
        getCurrentTime,
        getPlaybackRate,
        getQueueSnapshot,
        playQueueIndex,
      }}
    >
      {children}
    </PlaybackContext.Provider>
  );
}

export function usePlayback() {
  const context = useContext(PlaybackContext);
  if (!context) {
    throw new Error('usePlayback must be used within a PlaybackProvider');
  }
  return context;
}
