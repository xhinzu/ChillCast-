'use client';

import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import { TrackInfo } from '@/types/playback';
import { usePlayback } from '@/context/PlaybackContext';
import { useRoom } from '@/context/RoomContext';
import { useSettings } from '@/lib/settings/useSettings';
import type { RadioPresetSlot } from '@/lib/settings/settings-store';
import {
  AM_MAX,
  AM_MIN,
  FM_MAX,
  FM_MIN,
  type RadioBand,
  type RadioStation,
} from '@/lib/radio/stations';
import {
  mapStationsToFmBand,
  mapStationsToWorldBand,
} from '@/lib/radio/band-mapper';
import {
  clampFrequency,
  evaluateReception,
  findMagneticSnapStation,
  scanStation,
  type ReceptionState,
} from '@/lib/radio/reception';
import {
  listDirectoryCountries,
  queryPopularStations,
  queryStationsByCountry,
  queryStationsByGeo,
  queryStationsByName,
  queryStationsByState,
  recordStationClick,
  voteForStation,
  type RadioBrowserStation,
  type RadioCountry,
} from '@/lib/radio/directory';
import {
  COUNTRY_CENTROIDS,
  pushRecentPlace,
  type SelectedPlace,
} from '@/lib/radio/globe-data';
import {
  addCustomRadioStation,
  customToDirectoryStation,
  loadCustomRadioStations,
  removeCustomRadioStation,
  type CustomRadioStation,
} from '@/lib/radio/custom-stations';
import {
  createInitialStreamState,
  transitionStreamState,
  type StreamConnectionStatus,
} from '@/lib/radio/state-machine';
import { getLiveRadioPlayer, type LiveIcyMeta } from '@/lib/radio/live-player';
import {
  clearRadioPoolCache,
  ensureStationPool,
  getCachedStationPool,
} from '@/lib/radio/pool-manager';
import { computeFallbackJoinOffset, computeLiveBroadcast } from '@/lib/radio/schedule';
import { getRadioAudio } from '@/lib/radio/radio-audio';
import { pickRjScript, type RjScriptCategory } from '@/lib/radio/rj-scripts';
import { planRjTrigger } from '@/lib/radio/rj-planner';
import { playRandomCustomRjClip, speakRjLine, stopRjSpeech } from '@/lib/radio/rj-voice';
import { listCustomRjClips } from '@/lib/radio/custom-clips';

const FAVORITE_STATIONS_KEY = 'myujiku_radio_fav_stations_v1';

export interface RadioContextValue {
  isRadioActive: boolean;
  powerOn: boolean;
  band: RadioBand;
  frequency: number;
  stations: RadioStation[];
  countries: RadioCountry[];
  popularDots: RadioBrowserStation[];
  selectedPlace: SelectedPlace;
  nearbySuggestion: SelectedPlace | null;
  streamStatus: StreamConnectionStatus;
  icyMeta: LiveIcyMeta | null;
  liveNotice: string | null;
  reception: ReceptionState;
  activeStation: RadioStation | null;
  upcomingSchedule: { nextTrack: TrackInfo; nextNextTrack: TrackInfo } | null;
  weakSignal: boolean;
  isScanning: boolean;
  antennaLength: number;
  antennaAngleDeg: number;
  presets: RadioPresetSlot[];
  favoriteStationUuids: string[];
  customStations: CustomRadioStation[];
  rjCaption: string | null;
  isRjSpeaking: boolean;
  lastAnnouncement: string;

  setRadioActive: (active: boolean) => void;
  togglePower: () => void;
  setPowerOn: (on: boolean) => void;
  setBand: (band: RadioBand) => void;
  selectPlace: (place: SelectedPlace, tuneNow?: boolean) => void;
  searchStationsByName: (name: string) => Promise<void>;
  tuneToFrequency: (freq: number, options?: { snap?: boolean; silent?: boolean }) => void;
  tuneToStation: (station: RadioStation) => void;
  scanNext: (direction: 1 | -1) => void;
  scanWorld: () => void;
  toggleLiveMuteOrPause: () => void;
  savePreset: (slot: number, station?: RadioStation) => void;
  recallPreset: (slot: number) => void;
  toggleFavoriteStation: (uuid: string) => void;
  addCustomStation: (name: string, url: string, hls?: boolean) => void;
  removeCustomStation: (uuid: string) => void;
  voteStation: (uuid: string) => Promise<{ ok: boolean; message: string }>;
  rescanStations: () => void;
  setAntenna: (length: number, angleDeg: number) => void;
  setRjSpeechState: (speaking: boolean, caption: string | null) => void;
  clearAllRadioData: () => void;
}

const RadioContext = createContext<RadioContextValue | null>(null);

export function RadioProvider({ children }: { children: React.ReactNode }) {
  const { settings, updateSettings } = useSettings();
  const playback = usePlayback();
  const roomContext = useRoom();
  const isInRoom = Boolean(roomContext?.room && roomContext?.roomStatus === 'connected');

  const radioSettings = settings.radio;

  const [isRadioActive, setIsRadioActive] = useState(false);
  const [powerOn, setPowerOnState] = useState(true);
  const [band, setBandState] = useState<RadioBand>(radioSettings.defaultBand || 'FM');
  const [frequency, setFrequency] = useState<number>(88.5);
  const [weakSignal, setWeakSignal] = useState(false);
  const [isScanning, setIsScanning] = useState(false);
  const [antennaLength, setAntennaLength] = useState(1);
  const [antennaAngleDeg, setAntennaAngleDeg] = useState(0);
  const [rjCaption, setRjCaption] = useState<string | null>(null);
  const [isRjSpeaking, setIsRjSpeaking] = useState(false);
  const [lastAnnouncement, setLastAnnouncement] = useState('');
  const [upcomingSchedule, setUpcomingSchedule] = useState<{
    nextTrack: TrackInfo;
    nextNextTrack: TrackInfo;
  } | null>(null);

  const [countries, setCountries] = useState<RadioCountry[]>([]);
  const [popularDots, setPopularDots] = useState<RadioBrowserStation[]>([]);
  const [placeRawStations, setPlaceRawStations] = useState<RadioBrowserStation[]>([]);
  const [selectedPlace, setSelectedPlace] = useState<SelectedPlace>({
    kind: 'world',
    label: 'World',
  });
  const [nearbySuggestion, setNearbySuggestion] = useState<SelectedPlace | null>(null);
  const [streamMachine, setStreamMachine] = useState(() => createInitialStreamState(2));
  const [icyMeta, setIcyMeta] = useState<LiveIcyMeta | null>(null);
  const [liveNotice, setLiveNotice] = useState<string | null>(null);
  const [customStations, setCustomStations] = useState<CustomRadioStation[]>(() =>
    loadCustomRadioStations()
  );
  const [favoriteStationUuids, setFavoriteStationUuids] = useState<string[]>(() => {
    if (typeof window === 'undefined') return [];
    try {
      const raw = localStorage.getItem(FAVORITE_STATIONS_KEY);
      return raw ? JSON.parse(raw) : [];
    } catch {
      return [];
    }
  });

  const lastLockedStationIdRef = useRef<string | null>(null);
  const lastPassedStationIdRef = useRef<string | null>(null);
  const tuneDebounceRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const retryTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const tuneRequestIdRef = useRef<number>(0);
  const lastRjSpokeAtRef = useRef<number>(0);
  const recentRjTemplatesRef = useRef<string[]>([]);
  const hasCustomClipsRef = useRef<boolean>(false);
  const advancingTrackIdRef = useRef<string | null>(null);
  const streamMachineRef = useRef(streamMachine);
  useEffect(() => {
    streamMachineRef.current = streamMachine;
  }, [streamMachine]);

  useEffect(() => {
    if (typeof window !== 'undefined') {
      (window as unknown as { __MYUJIKU_RADIO_ACTIVE__?: boolean }).__MYUJIKU_RADIO_ACTIVE__ =
        isRadioActive && powerOn && !isInRoom;
    }
  }, [isRadioActive, powerOn, isInRoom]);

  useEffect(() => {
    advancingTrackIdRef.current = null;
  }, [playback.currentTrack?.id]);

  useEffect(() => {
    listCustomRjClips()
      .then((list) => {
        hasCustomClipsRef.current = list.length > 0;
      })
      .catch(() => {});
  }, [isRadioActive]);

  // Load initial countries & popular world stations when Radio activates
  useEffect(() => {
    if (!isRadioActive) return;
    listDirectoryCountries().then(setCountries).catch(() => {});
    queryPopularStations(80)
      .then((list) => {
        setPopularDots(list);
        setPlaceRawStations((prev) => (prev.length === 0 ? list : prev));
      })
      .catch(() => {});
  }, [isRadioActive]);

  // Build FM (local place + custom + personal) & AM (world band + personal) stations
  const stations = useMemo(() => {
    const customDir = customStations.map(customToDirectoryStation);
    const fmDir = [...customDir, ...placeRawStations];
    const fm = mapStationsToFmBand(fmDir, 60, true);
    const am = mapStationsToWorldBand(popularDots, 40, true);
    return [...fm, ...am];
  }, [placeRawStations, popularDots, customStations]);

  const reception = useMemo(
    () =>
      evaluateReception(
        frequency,
        stations,
        band,
        radioSettings.realisticReception,
        antennaLength,
        antennaAngleDeg
      ),
    [frequency, stations, band, radioSettings.realisticReception, antennaLength, antennaAngleDeg]
  );

  const activeStation = reception.locked ? reception.bestStation : null;

  // Wire LiveRadioPlayer callbacks & volume
  useEffect(() => {
    const player = getLiveRadioPlayer();
    player.setVolume(playback.volume, playback.isMuted || !powerOn || !isRadioActive || isInRoom);
  }, [playback.volume, playback.isMuted, powerOn, isRadioActive, isInRoom]);

  // Sync Radio audio controller (static, voicing, SFX volume)
  useEffect(() => {
    const audio = getRadioAudio();
    audio.setSfxVolume(radioSettings.sfxVolume);
    audio.setStaticAmount(radioSettings.staticAmount);

    if (!isRadioActive || isInRoom) {
      audio.updateReceptionAudio({
        powerOn: false,
        muted: true,
        staticGain: 0,
        whistleGain: 0,
        whistleFreqHz: 1200,
        bandwidthHz: 16000,
        band,
        masterVolume: playback.volume,
        vintageEnabled: false,
        vintageAmount: 0,
      });
      return;
    }

    const isMutedOrOff =
      playback.isMuted ||
      (!activeStation?.isReal && !playback.isPlaying && Boolean(activeStation?.isPersonal));

    audio.updateReceptionAudio({
      powerOn,
      muted: isMutedOrOff,
      staticGain: reception.staticGain,
      whistleGain: reception.whistleGain,
      whistleFreqHz: reception.whistleFreqHz,
      bandwidthHz: reception.bandwidthHz,
      band,
      masterVolume: playback.volume,
      vintageEnabled: radioSettings.vintageSoundEnabled,
      vintageAmount: radioSettings.vintageAmount,
    });
  }, [
    isRadioActive,
    isInRoom,
    powerOn,
    playback.isMuted,
    playback.isPlaying,
    playback.volume,
    reception,
    activeStation,
    band,
    radioSettings.sfxVolume,
    radioSettings.staticAmount,
    radioSettings.vintageSoundEnabled,
    radioSettings.vintageAmount,
  ]);

  const tuneStationPlayback = useCallback(
    async (station: RadioStation) => {
      if (!powerOn || !isRadioActive || isInRoom) return;
      const reqId = ++tuneRequestIdRef.current;
      if (retryTimerRef.current) {
        clearTimeout(retryTimerRef.current);
        retryTimerRef.current = null;
      }
      setWeakSignal(false);
      setLiveNotice(null);

      // Personal stations ("My stations"): keep old YouTube + RJ engine
      if (station.isPersonal) {
        getLiveRadioPlayer().stop();
        setIcyMeta(null);
        setStreamMachine((prev) => transitionStreamState(prev, { type: 'STOP' }));

        if (playback.currentTrack && playback.isPlaying) {
          playback.pause();
        }
        let pool = getCachedStationPool(station.id);
        if (!pool || pool.length === 0) {
          const res = await ensureStationPool(station);
          if (tuneRequestIdRef.current !== reqId) return;
          pool = res.tracks;
          setWeakSignal(res.weakSignal);
        }
        if (!pool || pool.length === 0 || tuneRequestIdRef.current !== reqId) return;

        const broadcast = computeLiveBroadcast(station.jingleSeed, Date.now(), pool);
        if (!broadcast || tuneRequestIdRef.current !== reqId) return;

        setUpcomingSchedule({
          nextTrack: broadcast.nextTrack,
          nextNextTrack: broadcast.nextNextTrack,
        });
        setLastAnnouncement(
          `Tuned to ${station.name}, ${station.frequency} ${station.band === 'FM' ? 'MHz' : 'kHz'}, now playing ${broadcast.track.title}`
        );

        if (playback.currentTrack?.id !== broadcast.track.id) {
          await playback.playCustomTrackList([broadcast.track], 0);
          if (tuneRequestIdRef.current !== reqId) return;
          const offset =
            broadcast.offsetSec || computeFallbackJoinOffset(station.jingleSeed, broadcast.track.duration);
          if (offset > 0) playback.seek(offset);
        } else if (!playback.isPlaying) {
          await playback.play();
        }
        return;
      }

      // Real internet radio station
      if (playback.isPlaying) {
        playback.pause();
      }
      stopRjSpeech();
      setRjCaption(null);
      setIsRjSpeaking(false);

      const uuid = station.uuid || station.id;
      setStreamMachine((prev) => transitionStreamState(prev, { type: 'TUNE', stationUuid: uuid }));
      setLastAnnouncement(
        `Tuning to ${station.name}${station.countryCode ? ` (${station.countryCode})` : ''}`
      );

      void recordStationClick(uuid, true);

      const player = getLiveRadioPlayer();
      player.setCallbacks({
        onStatus: (st) => {
          if (tuneRequestIdRef.current !== reqId) return;
          if (st === 'live') {
            setStreamMachine((prev) => transitionStreamState(prev, { type: 'PLAYING' }));
          } else if (st === 'buffering') {
            setStreamMachine((prev) => transitionStreamState(prev, { type: 'BUFFERING' }));
          } else if (st === 'error') {
            const nextState = transitionStreamState(streamMachineRef.current, {
              type: 'ERROR',
              message: 'Stream unavailable',
            });
            setStreamMachine(nextState);
            if (nextState.status === 'connecting') {
              retryTimerRef.current = setTimeout(() => {
                if (tuneRequestIdRef.current === reqId) {
                  void player.playStation(station);
                }
              }, 800 * nextState.retryCount);
            } else if (nextState.status === 'offline') {
              setWeakSignal(true);
            }
          }
        },
        onNotice: (msg) => {
          if (tuneRequestIdRef.current === reqId) setLiveNotice(msg);
        },
        onIcyMeta: (meta) => {
          if (tuneRequestIdRef.current === reqId) setIcyMeta(meta);
        },
      });

      await player.playStation(station);
    },
    [powerOn, isRadioActive, isInRoom, playback]
  );

  // Update MediaSession metadata for real live radio streams
  useEffect(() => {
    if (typeof navigator === 'undefined' || !('mediaSession' in navigator)) return;
    if (!isRadioActive || !activeStation?.isReal) return;
    try {
      const artwork = activeStation.favicon
        ? [{ src: activeStation.favicon, sizes: '256x256', type: 'image/png' }]
        : [];
      navigator.mediaSession.metadata = new MediaMetadata({
        title: icyMeta?.title || activeStation.name,
        artist: icyMeta?.artist || activeStation.name,
        album: `${activeStation.name}${activeStation.countryCode ? ` (${activeStation.countryCode})` : ''}`,
        artwork,
      });
    } catch {
      // Ignore MediaSession errors on unsupported browsers
    }
  }, [isRadioActive, activeStation, icyMeta]);

  // Trigger station load when locked onto a new station (~350ms debounce)
  useEffect(() => {
    if (!isRadioActive || !powerOn || isInRoom) return;
    if (!activeStation) {
      lastLockedStationIdRef.current = null;
      tuneRequestIdRef.current++;
      if (tuneDebounceRef.current) clearTimeout(tuneDebounceRef.current);
      // Moving away fades back to static
      getLiveRadioPlayer().stop();
      queueMicrotask(() => {
        setStreamMachine((prev) => transitionStreamState(prev, { type: 'STOP' }));
      });
      return;
    }
    if (lastLockedStationIdRef.current === activeStation.id) return;
    lastLockedStationIdRef.current = activeStation.id;

    if (tuneDebounceRef.current) clearTimeout(tuneDebounceRef.current);
    tuneDebounceRef.current = setTimeout(() => {
      void tuneStationPlayback(activeStation);
    }, 350);

    return () => {
      if (tuneDebounceRef.current) clearTimeout(tuneDebounceRef.current);
    };
  }, [isRadioActive, powerOn, isInRoom, activeStation, tuneStationPlayback]);

  const setRjSpeechState = useCallback(
    (speaking: boolean, caption: string | null) => {
      setIsRjSpeaking(speaking);
      setRjCaption(caption);
      getRadioAudio().setRjDucking(speaking, radioSettings.rjDuckDb);
    },
    [radioSettings.rjDuckDb]
  );

  // Personal stations ("My stations") RJ & track advancement ONLY
  useEffect(() => {
    if (!isRadioActive || !powerOn || !activeStation?.isPersonal || isInRoom) return;

    if (playback.isPlaying && playback.currentTrack && playback.duration > 30) {
      const nowMs = Date.now();
      const decision = planRjTrigger({
        frequency: radioSettings.rjFrequency,
        elapsedSec: playback.currentTime,
        durationSec: playback.duration,
        lastSpokeAtMs: lastRjSpokeAtRef.current,
        nowMs,
        customClipsEnabled: radioSettings.rjCustomClipsEnabled,
        hasCustomClips: hasCustomClipsRef.current,
        roll: Math.random(),
        clipRoll: Math.random(),
      });

      if (decision.shouldSpeak && !isRjSpeaking) {
        lastRjSpokeAtRef.current = nowMs;
        if (decision.useCustomClip) {
          void playRandomCustomRjClip({
            volume: radioSettings.rjVolume,
            onStart: (clipName) => setRjSpeechState(true, `Studio Clip: ${clipName}`),
            onEnd: () => setRjSpeechState(false, null),
          });
        } else {
          const cat: RjScriptCategory =
            decision.reason === 'Outro window'
              ? Math.random() < 0.5
                ? 'intro'
                : 'backAnnounce'
              : Math.random() < 0.4
              ? 'ident'
              : Math.random() < 0.5
              ? 'timeCheck'
              : 'mood';
          const timeStr = new Date().toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' });
          const picked = pickRjScript({
            category: cat,
            context: {
              song: playback.currentTrack.title,
              artist: playback.currentTrack.artist,
              nextSong: upcomingSchedule?.nextTrack.title,
              nextArtist: upcomingSchedule?.nextTrack.artist,
              station: activeStation,
              timeStr,
            },
            recentLines: recentRjTemplatesRef.current,
            seed: nowMs,
          });
          recentRjTemplatesRef.current.push(picked.template);
          if (recentRjTemplatesRef.current.length > 30) recentRjTemplatesRef.current.shift();

          void speakRjLine({
            text: picked.line,
            personaId: activeStation.rjPersonaId,
            volume: radioSettings.rjVolume,
            voiceOverride: radioSettings.rjPersonaVoices[activeStation.rjPersonaId],
            onStart: () => setRjSpeechState(true, `${picked.personaName}: "${picked.line}"`),
            onEnd: () => setRjSpeechState(false, null),
          });
        }
      }
    }

    const currentTrackId = playback.currentTrack?.id || null;
    const isNearEnd =
      playback.duration > 0 &&
      playback.currentTime >= playback.duration - 1.5 &&
      playback.isPlaying;
    const hasEnded = playback.playbackState === 'ended' && Boolean(currentTrackId);

    if ((isNearEnd || hasEnded) && advancingTrackIdRef.current !== currentTrackId) {
      const pool = getCachedStationPool(activeStation.id);
      if (!pool || pool.length === 0) return;
      const nextB = computeLiveBroadcast(activeStation.jingleSeed, Date.now() + 3000, pool);
      if (nextB) {
        const targetTrack = nextB.track.id !== currentTrackId ? nextB.track : nextB.nextTrack;
        if (targetTrack && targetTrack.id !== currentTrackId) {
          advancingTrackIdRef.current = currentTrackId || '__advancing__';
          getRadioAudio().playStationIdentChime(activeStation.jingleSeed);
          void playback.playCustomTrackList([targetTrack], 0);
          queueMicrotask(() => {
            setUpcomingSchedule({
              nextTrack: nextB.track.id !== currentTrackId ? nextB.nextTrack : nextB.nextNextTrack,
              nextNextTrack: nextB.nextNextTrack,
            });
          });
        }
      }
    }
  }, [
    isRadioActive,
    powerOn,
    activeStation,
    isInRoom,
    playback,
    radioSettings.rjFrequency,
    radioSettings.rjCustomClipsEnabled,
    radioSettings.rjVolume,
    radioSettings.rjPersonaVoices,
    isRjSpeaking,
    upcomingSchedule,
    setRjSpeechState,
  ]);

  const setRadioActive = useCallback((active: boolean) => {
    setIsRadioActive(active);
    if (!active) {
      getLiveRadioPlayer().stop();
      stopRjSpeech();
      setRjCaption(null);
      setIsRjSpeaking(false);
      getRadioAudio().setRjDucking(false);
    }
  }, []);

  const setPowerOn = useCallback(
    (on: boolean) => {
      setPowerOnState(on);
      getRadioAudio().playPowerToggle(on);
      if (!on) {
        getLiveRadioPlayer().stop();
        stopRjSpeech();
        playback.pause();
        setRjCaption(null);
        setIsRjSpeaking(false);
        getRadioAudio().setRjDucking(false);
        setStreamMachine((prev) => transitionStreamState(prev, { type: 'STOP' }));
      } else if (activeStation) {
        lastLockedStationIdRef.current = null;
        void tuneStationPlayback(activeStation);
      }
    },
    [playback, activeStation, tuneStationPlayback]
  );

  const togglePower = useCallback(() => {
    setPowerOn(!powerOn);
  }, [powerOn, setPowerOn]);

  const setBand = useCallback(
    (nextBand: RadioBand) => {
      if (nextBand === band) return;
      getRadioAudio().playButtonClick(620);
      getRadioAudio().playStaticBurst(0.18);
      setBandState(nextBand);
      updateSettings('radio', { defaultBand: nextBand });
      const targetFreq = nextBand === 'FM' ? 88.5 : 550;
      setFrequency(targetFreq);
      lastLockedStationIdRef.current = null;
    },
    [band, updateSettings]
  );

  const tuneToFrequency = useCallback(
    (rawFreq: number, options?: { snap?: boolean; silent?: boolean }) => {
      let next = clampFrequency(rawFreq, band);
      if (options?.snap) {
        const snapTarget = findMagneticSnapStation(next, stations, band);
        if (snapTarget) next = snapTarget.frequency;
      }
      if (!options?.silent) {
        const near = evaluateReception(next, stations, band);
        const passedId = near.locked && near.bestStation ? near.bestStation.id : null;
        const newlyPassed = Boolean(passedId && passedId !== lastPassedStationIdRef.current);
        lastPassedStationIdRef.current = passedId;
        getRadioAudio().playDialTick(newlyPassed);
      }
      setFrequency(next);
    },
    [band, stations]
  );

  const tuneToStation = useCallback(
    (station: RadioStation) => {
      if (station.band !== band) {
        setBandState(station.band);
      }
      setFrequency(station.frequency);
      lastLockedStationIdRef.current = station.id;
      void tuneStationPlayback(station);
    },
    [band, tuneStationPlayback]
  );

  const selectPlace = useCallback(
    (place: SelectedPlace, tuneNow = false) => {
      setSelectedPlace(place);
      setNearbySuggestion(null);
      pushRecentPlace(place);

      const load = async () => {
        let fetched: RadioBrowserStation[] = [];
        try {
          if (place.kind === 'country' && place.countryCode) {
            fetched = await queryStationsByCountry(place.countryCode, 100);
          } else if (place.kind === 'state' && place.countryCode && place.state) {
            fetched = await queryStationsByState(place.countryCode, place.state, 80);
          } else if (place.kind === 'point' && place.lat !== undefined && place.lon !== undefined) {
            fetched = await queryStationsByGeo(place.lat, place.lon, place.radiusKm || 100, 80);
          } else {
            fetched = await queryPopularStations(80);
          }
        } catch {
          fetched = [];
        }

        if (fetched.length === 0) {
          const fallbackCen = COUNTRY_CENTROIDS[Math.floor(Math.random() * 12)];
          setNearbySuggestion({
            kind: 'country',
            label: fallbackCen.name,
            countryCode: fallbackCen.code,
            countryName: fallbackCen.name,
            lat: fallbackCen.lat,
            lon: fallbackCen.lon,
          });
        }

        setPlaceRawStations(fetched);

        if (tuneNow && fetched.length > 0) {
          const mapped = mapStationsToFmBand(fetched, 60, true);
          const firstReal = mapped.find((s) => s.isReal) || mapped[0];
          if (firstReal) {
            setBandState('FM');
            setFrequency(firstReal.frequency);
            lastLockedStationIdRef.current = firstReal.id;
            void tuneStationPlayback(firstReal);
          }
        }
      };

      void load();
    },
    [tuneStationPlayback]
  );

  const searchStationsByName = useCallback(async (name: string) => {
    const res = await queryStationsByName(name, 60);
    setSelectedPlace({ kind: 'world', label: `Search: ${name}` });
    setPlaceRawStations(res);
  }, []);

  const scanNext = useCallback(
    (direction: 1 | -1) => {
      const target = scanStation(frequency, stations, direction, band);
      if (!target) return;
      setIsScanning(true);
      getRadioAudio().playStaticBurst(0.24);
      setTimeout(() => {
        setIsScanning(false);
        tuneToStation(target);
      }, 280);
    },
    [frequency, stations, band, tuneToStation]
  );

  const scanWorld = useCallback(() => {
    const amStations = stations.filter((s) => s.band === 'AM' && s.isReal);
    if (amStations.length === 0) return;
    const picked = amStations[Math.floor(Math.random() * amStations.length)];
    setIsScanning(true);
    getRadioAudio().playStaticBurst(0.28);
    setTimeout(() => {
      setIsScanning(false);
      tuneToStation(picked);
    }, 320);
  }, [stations, tuneToStation]);

  const toggleLiveMuteOrPause = useCallback(() => {
    if (activeStation?.isReal) {
      playback.toggleMute();
    } else {
      void playback.togglePlay();
    }
  }, [activeStation, playback]);

  const savePreset = useCallback(
    (slot: number, station?: RadioStation) => {
      const target = station || activeStation;
      if (!target) return;
      getRadioAudio().playButtonClick(880);
      const nextPresets = radioSettings.presets.filter((p) => p.slot !== slot);
      nextPresets.push({
        slot,
        stationId: target.uuid || target.id,
        frequency: target.frequency,
        band: target.band,
        name: target.name,
      });
      nextPresets.sort((a, b) => a.slot - b.slot);
      updateSettings('radio', { presets: nextPresets });
    },
    [activeStation, radioSettings.presets, updateSettings]
  );

  const recallPreset = useCallback(
    (slot: number) => {
      const preset = radioSettings.presets.find((p) => p.slot === slot);
      if (!preset) return;
      getRadioAudio().playButtonClick(760);
      const found = stations.find(
        (s) => (s.uuid && s.uuid === preset.stationId) || s.id === preset.stationId
      );
      if (found) {
        tuneToStation(found);
      } else {
        setBandState(preset.band);
        setFrequency(preset.frequency);
      }
    },
    [radioSettings.presets, stations, tuneToStation]
  );

  const toggleFavoriteStation = useCallback((uuid: string) => {
    setFavoriteStationUuids((prev) => {
      const next = prev.includes(uuid) ? prev.filter((id) => id !== uuid) : [uuid, ...prev];
      if (typeof window !== 'undefined') {
        try {
          localStorage.setItem(FAVORITE_STATIONS_KEY, JSON.stringify(next));
        } catch {}
      }
      return next;
    });
  }, []);

  const addCustomStation = useCallback((name: string, url: string, hls = false) => {
    addCustomRadioStation(name, url, hls);
    setCustomStations(loadCustomRadioStations());
  }, []);

  const removeCustomStation = useCallback((uuid: string) => {
    removeCustomRadioStation(uuid);
    setCustomStations(loadCustomRadioStations());
  }, []);

  const rescanStations = useCallback(() => {
    selectPlace(selectedPlace, false);
  }, [selectPlace, selectedPlace]);

  const setAntenna = useCallback((length: number, angleDeg: number) => {
    setAntennaLength(Math.max(0.2, Math.min(1, length)));
    setAntennaAngleDeg(Math.max(-45, Math.min(45, angleDeg)));
  }, []);

  const clearAllRadioData = useCallback(() => {
    clearRadioPoolCache();
    updateSettings('radio', { presets: [], stationSeed: 4242 });
    setLastAnnouncement('Radio cache and presets cleared.');
  }, [updateSettings]);

  const value = useMemo<RadioContextValue>(
    () => ({
      isRadioActive,
      powerOn,
      band,
      frequency,
      stations,
      countries,
      popularDots,
      selectedPlace,
      nearbySuggestion,
      streamStatus: streamMachine.status,
      icyMeta,
      liveNotice,
      reception,
      activeStation,
      upcomingSchedule,
      weakSignal,
      isScanning,
      antennaLength,
      antennaAngleDeg,
      presets: radioSettings.presets,
      favoriteStationUuids,
      customStations,
      rjCaption,
      isRjSpeaking,
      lastAnnouncement,
      setRadioActive,
      togglePower,
      setPowerOn,
      setBand,
      selectPlace,
      searchStationsByName,
      tuneToFrequency,
      tuneToStation,
      scanNext,
      scanWorld,
      toggleLiveMuteOrPause,
      savePreset,
      recallPreset,
      toggleFavoriteStation,
      addCustomStation,
      removeCustomStation,
      voteStation: voteForStation,
      rescanStations,
      setAntenna,
      setRjSpeechState,
      clearAllRadioData,
    }),
    [
      isRadioActive,
      powerOn,
      band,
      frequency,
      stations,
      countries,
      popularDots,
      selectedPlace,
      nearbySuggestion,
      streamMachine.status,
      icyMeta,
      liveNotice,
      reception,
      activeStation,
      upcomingSchedule,
      weakSignal,
      isScanning,
      antennaLength,
      antennaAngleDeg,
      radioSettings.presets,
      favoriteStationUuids,
      customStations,
      rjCaption,
      isRjSpeaking,
      lastAnnouncement,
      setRadioActive,
      togglePower,
      setPowerOn,
      setBand,
      selectPlace,
      searchStationsByName,
      tuneToFrequency,
      tuneToStation,
      scanNext,
      scanWorld,
      toggleLiveMuteOrPause,
      savePreset,
      recallPreset,
      toggleFavoriteStation,
      addCustomStation,
      removeCustomStation,
      rescanStations,
      setAntenna,
      setRjSpeechState,
      clearAllRadioData,
    ]
  );

  return <RadioContext.Provider value={value}>{children}</RadioContext.Provider>;
}

export function useRadio(): RadioContextValue {
  const ctx = useContext(RadioContext);
  if (!ctx) throw new Error('useRadio must be used within a RadioProvider');
  return ctx;
}
