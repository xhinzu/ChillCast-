'use client';

import React, { useEffect, useMemo, useState } from 'react';
import dynamic from 'next/dynamic';
import {
  COUNTRY_CENTROIDS,
  MAJOR_CITIES,
  loadFavoritePlaces,
  loadRecentPlaces,
  placeKey,
  toggleFavoritePlace,
  type SelectedPlace,
} from '@/lib/radio/globe-data';
import {
  listDirectoryStates,
  type RadioBrowserStation,
  type RadioCountry,
  type RadioState,
} from '@/lib/radio/directory';
import EarthMap2DFallback from './EarthMap2DFallback';

const EarthGlobe3D = dynamic(() => import('./EarthGlobe3D'), {
  ssr: false,
  loading: () => (
    <div className="w-full h-[300px] sm:h-[360px] rounded-2xl bg-[#040812] border border-white/10 flex items-center justify-center text-xs text-zinc-400">
      Loading 3D Globe...
    </div>
  ),
});

interface PlacesExplorerProps {
  countries: RadioCountry[];
  stations: RadioBrowserStation[];
  selectedPlace: SelectedPlace;
  quality3d: 'auto' | 'high' | 'low' | '2d';
  onSelectPlace: (place: SelectedPlace, tuneNow?: boolean) => void;
  onTuneToPlace: (place: SelectedPlace) => void;
  onSearchStationName?: (name: string) => void;
}

export default function PlacesExplorer({
  countries,
  stations,
  selectedPlace,
  quality3d,
  onSelectPlace,
  onTuneToPlace,
  onSearchStationName,
}: PlacesExplorerProps) {
  const [search, setSearch] = useState('');
  const [states, setStates] = useState<RadioState[]>([]);
  const [geoNotice, setGeoNotice] = useState<string | null>(null);
  const [recentPlaces, setRecentPlaces] = useState<SelectedPlace[]>(() => loadRecentPlaces());
  const [favoritePlaces, setFavoritePlaces] = useState<SelectedPlace[]>(() => loadFavoritePlaces());
  const [listOpen, setListOpen] = useState(false);

  const reducedMotion = useMemo(() => {
    if (typeof window === 'undefined' || !window.matchMedia) return false;
    return window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  }, []);

  const webglAvailable = useMemo(() => {
    if (typeof document === 'undefined') return true;
    try {
      const c = document.createElement('canvas');
      return Boolean(c.getContext('webgl2') || c.getContext('webgl'));
    } catch {
      return false;
    }
  }, []);

  const use2DMap = !webglAvailable || quality3d === 'low' || quality3d === '2d';

  useEffect(() => {
    queueMicrotask(() => {
      setRecentPlaces(loadRecentPlaces());
      setFavoritePlaces(loadFavoritePlaces());
    });
  }, [selectedPlace]);

  useEffect(() => {
    if (selectedPlace.countryName) {
      listDirectoryStates(selectedPlace.countryName)
        .then((list) => setStates(list.slice(0, 40)))
        .catch(() => setStates([]));
    } else {
      queueMicrotask(() => setStates([]));
    }
  }, [selectedPlace.countryName]);

  const searchMatches = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return { countries: [], cities: [], states: [] };
    const matchedCountries = countries
      .filter((c) => c.name.toLowerCase().includes(q) || c.iso_3166_1.toLowerCase() === q)
      .slice(0, 6);
    const matchedCities = MAJOR_CITIES.filter((c) => c.name.toLowerCase().includes(q)).slice(0, 6);
    const matchedStates = states.filter((s) => s.name.toLowerCase().includes(q)).slice(0, 6);
    return { countries: matchedCountries, cities: matchedCities, states: matchedStates };
  }, [search, countries, states]);

  const handleNearMe = () => {
    if (typeof navigator === 'undefined' || !navigator.geolocation) {
      setGeoNotice('Geolocation is unavailable in this browser. Pick a country below.');
      setListOpen(true);
      return;
    }
    setGeoNotice('Requesting location permission...');
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        setGeoNotice(null);
        onSelectPlace(
          {
            kind: 'point',
            label: 'Near Me',
            lat: pos.coords.latitude,
            lon: pos.coords.longitude,
            radiusKm: selectedPlace.radiusKm || 100,
          },
          true
        );
      },
      () => {
        setGeoNotice('Location permission denied. Choose a country or city from the list.');
        setListOpen(true);
      },
      { timeout: 8000 }
    );
  };

  const handleRandomPlace = () => {
    const pool = countries.filter((c) => c.stationcount >= 5);
    if (pool.length > 0) {
      const picked = pool[Math.floor(Math.random() * Math.min(80, pool.length))];
      const centroid = COUNTRY_CENTROIDS.find(
        (c) => c.code === picked.iso_3166_1.toUpperCase()
      );
      onSelectPlace(
        {
          kind: 'country',
          label: picked.name,
          countryCode: picked.iso_3166_1.toUpperCase(),
          countryName: picked.name,
          lat: centroid?.lat,
          lon: centroid?.lon,
        },
        true
      );
      return;
    }
    const city = MAJOR_CITIES[Math.floor(Math.random() * MAJOR_CITIES.length)];
    onSelectPlace({
      kind: 'point',
      label: city.name,
      countryCode: city.countryCode,
      lat: city.lat,
      lon: city.lon,
      radiusKm: 100,
    });
  };

  const isFav = favoritePlaces.some((p) => placeKey(p) === placeKey(selectedPlace));

  return (
    <div className="flex flex-col gap-3">
      {/* Search + Quick Actions */}
      <div className="flex flex-wrap items-center gap-2">
        <div className="relative flex-1 min-w-[200px]">
          <input
            type="search"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter' && search.trim() && onSearchStationName) {
                onSearchStationName(search.trim());
              }
            }}
            placeholder="Search country, state, city, or station..."
            aria-label="Search places or stations"
            className="w-full px-3 py-1.5 rounded-lg bg-black/55 border border-white/15 text-xs text-white placeholder-zinc-500 focus:outline-none focus:border-cyan-400"
          />
        </div>

        <button
          type="button"
          onClick={handleNearMe}
          className="px-2.5 py-1.5 rounded-lg bg-white/5 hover:bg-white/10 border border-white/10 text-xs font-semibold text-zinc-200 cursor-pointer flex items-center gap-1.5"
        >
          <svg className="w-3.5 h-3.5" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
            <circle cx="12" cy="12" r="3" />
            <path d="M12 2v4M12 18v4M2 12h4M18 12h4" />
          </svg>
          <span>Near me</span>
        </button>

        <button
          type="button"
          onClick={handleRandomPlace}
          className="px-2.5 py-1.5 rounded-lg bg-white/5 hover:bg-white/10 border border-white/10 text-xs font-semibold text-zinc-200 cursor-pointer flex items-center gap-1.5"
        >
          <svg className="w-3.5 h-3.5" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
            <rect x="3" y="3" width="18" height="18" rx="3" />
            <circle cx="8.5" cy="8.5" r="1" fill="currentColor" />
            <circle cx="15.5" cy="8.5" r="1" fill="currentColor" />
            <circle cx="12" cy="12" r="1" fill="currentColor" />
            <circle cx="8.5" cy="15.5" r="1" fill="currentColor" />
            <circle cx="15.5" cy="15.5" r="1" fill="currentColor" />
          </svg>
          <span>Random place</span>
        </button>

        <button
          type="button"
          onClick={() => setListOpen((v) => !v)}
          className="px-2.5 py-1.5 rounded-lg bg-white/5 hover:bg-white/10 border border-white/10 text-xs font-semibold text-zinc-200 cursor-pointer"
          aria-expanded={listOpen}
        >
          Places list
        </button>
      </div>

      {geoNotice && (
        <p className="text-[11px] text-amber-300 bg-amber-500/10 border border-amber-500/30 rounded-lg px-3 py-1.5">
          {geoNotice}
        </p>
      )}

      {/* Search Dropdown Results */}
      {search.trim() && (
        <div className="p-2.5 rounded-xl bg-[#0d111a] border border-white/15 flex flex-wrap gap-1.5 text-xs">
          {searchMatches.countries.map((c) => {
            const cen = COUNTRY_CENTROIDS.find((x) => x.code === c.iso_3166_1.toUpperCase());
            return (
              <button
                key={`sc-${c.iso_3166_1}`}
                type="button"
                onClick={() => {
                  onSelectPlace({
                    kind: 'country',
                    label: c.name,
                    countryCode: c.iso_3166_1.toUpperCase(),
                    countryName: c.name,
                    lat: cen?.lat,
                    lon: cen?.lon,
                  });
                  setSearch('');
                }}
                className="px-2 py-1 rounded bg-cyan-500/15 hover:bg-cyan-500/25 border border-cyan-400/30 text-cyan-200 cursor-pointer"
              >
                {c.name} ({c.stationcount})
              </button>
            );
          })}
          {searchMatches.cities.map((city) => (
            <button
              key={`city-${city.name}-${city.countryCode}`}
              type="button"
              onClick={() => {
                onSelectPlace({
                  kind: 'point',
                  label: `${city.name}, ${city.countryCode}`,
                  countryCode: city.countryCode,
                  lat: city.lat,
                  lon: city.lon,
                  radiusKm: selectedPlace.radiusKm || 100,
                });
                setSearch('');
              }}
              className="px-2 py-1 rounded bg-white/10 hover:bg-white/20 text-white cursor-pointer"
            >
              {city.name}, {city.countryCode}
            </button>
          ))}
          {searchMatches.states.map((st) => (
            <button
              key={`st-${st.name}`}
              type="button"
              onClick={() => {
                onSelectPlace({
                  kind: 'state',
                  label: st.name,
                  countryCode: selectedPlace.countryCode,
                  countryName: selectedPlace.countryName,
                  state: st.name,
                });
                setSearch('');
              }}
              className="px-2 py-1 rounded bg-emerald-500/15 hover:bg-emerald-500/25 text-emerald-200 cursor-pointer"
            >
              {st.name} ({st.stationcount})
            </button>
          ))}
          {onSearchStationName && (
            <button
              type="button"
              onClick={() => onSearchStationName(search.trim())}
              className="px-2 py-1 rounded bg-[var(--accent)] text-black font-semibold cursor-pointer"
            >
              Search stations: &ldquo;{search.trim()}&rdquo;
            </button>
          )}
        </div>
      )}

      {/* 3D Globe or 2D Fallback Map */}
      {use2DMap ? (
        <EarthMap2DFallback
          countries={countries}
          stations={stations}
          selectedPlace={selectedPlace}
          onSelectPlace={(p) => onSelectPlace(p)}
        />
      ) : (
        <EarthGlobe3D
          countries={countries}
          stations={stations}
          selectedPlace={selectedPlace}
          onSelectPlace={(p) => onSelectPlace(p)}
          reducedMotion={reducedMotion}
        />
      )}

      {/* Selected Place Bar + Radius + Tune Button */}
      <div className="flex flex-wrap items-center justify-between gap-2 p-2.5 rounded-xl bg-[#0d1118] border border-white/10 text-xs">
        <div className="flex items-center gap-2">
          <span className="text-zinc-400">Place:</span>
          <span className="font-bold text-white">{selectedPlace.label}</span>
          <button
            type="button"
            onClick={() => setFavoritePlaces(toggleFavoritePlace(selectedPlace))}
            aria-label={isFav ? 'Remove favorite place' : 'Save favorite place'}
            className={`px-1.5 py-0.5 rounded border text-[10px] cursor-pointer ${
              isFav
                ? 'bg-amber-400/20 border-amber-400/50 text-amber-300'
                : 'bg-white/5 border-white/10 text-zinc-400 hover:text-white'
            }`}
          >
            {isFav ? 'Saved' : 'Save'}
          </button>
        </div>

        <div className="flex items-center gap-2">
          {selectedPlace.kind === 'point' && (
            <div className="inline-flex rounded-lg bg-black/50 border border-white/10 p-0.5 text-[10px]">
              {([25, 100, 300] as const).map((km) => (
                <button
                  key={km}
                  type="button"
                  onClick={() => onSelectPlace({ ...selectedPlace, radiusKm: km })}
                  className={`px-2 py-0.5 rounded font-semibold cursor-pointer ${
                    (selectedPlace.radiusKm || 100) === km
                      ? 'bg-cyan-400 text-black'
                      : 'text-zinc-400 hover:text-white'
                  }`}
                >
                  {km} km
                </button>
              ))}
            </div>
          )}

          <button
            type="button"
            onClick={() => onTuneToPlace(selectedPlace)}
            className="px-3 py-1 rounded-lg bg-[var(--accent)] text-[var(--accent-contrast)] font-bold cursor-pointer hover:opacity-90"
          >
            Tune to {selectedPlace.label}
          </button>
        </div>
      </div>

      {/* Recent & Favorite Places */}
      {(favoritePlaces.length > 0 || recentPlaces.length > 0) && (
        <div className="flex flex-wrap items-center gap-1.5 text-[11px]">
          {favoritePlaces.slice(0, 5).map((p) => (
            <button
              key={`fav-${placeKey(p)}`}
              type="button"
              onClick={() => onSelectPlace(p, true)}
              className="px-2 py-0.5 rounded-full bg-amber-500/15 border border-amber-400/35 text-amber-200 hover:bg-amber-500/25 cursor-pointer"
            >
              {p.label}
            </button>
          ))}
          {recentPlaces.slice(0, 5).map((p) => (
            <button
              key={`rec-${placeKey(p)}`}
              type="button"
              onClick={() => onSelectPlace(p, true)}
              className="px-2 py-0.5 rounded-full bg-white/5 border border-white/10 text-zinc-300 hover:bg-white/10 cursor-pointer"
            >
              {p.label}
            </button>
          ))}
        </div>
      )}

      {/* Keyboard-accessible Places List (Countries then States) */}
      {listOpen && (
        <div
          role="region"
          aria-label="Accessible Places Directory"
          className="max-h-56 overflow-y-auto rounded-xl bg-[#0b0e14] border border-white/15 p-3 space-y-3 text-xs"
        >
          <div>
            <p className="text-[10px] font-bold uppercase tracking-wider text-zinc-400 mb-1.5">
              Countries ({countries.length})
            </p>
            <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-1">
              {countries.slice(0, 80).map((c) => {
                const cen = COUNTRY_CENTROIDS.find((x) => x.code === c.iso_3166_1.toUpperCase());
                return (
                  <button
                    key={c.iso_3166_1}
                    type="button"
                    onClick={() => {
                      onSelectPlace(
                        {
                          kind: 'country',
                          label: c.name,
                          countryCode: c.iso_3166_1.toUpperCase(),
                          countryName: c.name,
                          lat: cen?.lat,
                          lon: cen?.lon,
                        },
                        true
                      );
                      setListOpen(false);
                    }}
                    className="text-left px-2 py-1 rounded hover:bg-white/10 text-zinc-200 truncate cursor-pointer"
                  >
                    {c.name} ({c.stationcount})
                  </button>
                );
              })}
            </div>
          </div>

          {states.length > 0 && (
            <div>
              <p className="text-[10px] font-bold uppercase tracking-wider text-zinc-400 mb-1.5">
                States / Regions in {selectedPlace.countryName}
              </p>
              <div className="grid grid-cols-2 sm:grid-cols-3 gap-1">
                {states.map((s) => (
                  <button
                    key={s.name}
                    type="button"
                    onClick={() => {
                      onSelectPlace(
                        {
                          kind: 'state',
                          label: `${s.name}, ${selectedPlace.countryCode}`,
                          countryCode: selectedPlace.countryCode,
                          countryName: selectedPlace.countryName,
                          state: s.name,
                        },
                        true
                      );
                      setListOpen(false);
                    }}
                    className="text-left px-2 py-1 rounded hover:bg-white/10 text-zinc-300 truncate cursor-pointer"
                  >
                    {s.name} ({s.stationcount})
                  </button>
                ))}
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
}

