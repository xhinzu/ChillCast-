'use client';

import React, { useMemo, useState } from 'react';
import { feature } from 'topojson-client';
import countriesAtlas from 'world-atlas/countries-110m.json';
import {
  aggregateGlobePoints,
  findCountryByWorldAtlasFeature,
  type SelectedPlace,
} from '@/lib/radio/globe-data';
import type { RadioBrowserStation, RadioCountry } from '@/lib/radio/directory';

interface EarthMap2DFallbackProps {
  countries: RadioCountry[];
  stations: RadioBrowserStation[];
  selectedPlace: SelectedPlace;
  onSelectPlace: (place: SelectedPlace) => void;
}

function projectEquirect(lon: number, lat: number): [number, number] {
  const x = ((lon + 180) / 360) * 720;
  const y = ((90 - lat) / 180) * 360;
  return [x, y];
}

export default function EarthMap2DFallback({
  countries,
  stations,
  selectedPlace,
  onSelectPlace,
}: EarthMap2DFallbackProps) {
  const [hoverInfo, setHoverInfo] = useState<{ name: string; count?: number } | null>(null);

  const countryCountByCode = useMemo(() => {
    const m = new Map<string, number>();
    for (const c of countries) m.set(c.iso_3166_1.toUpperCase(), c.stationcount);
    return m;
  }, [countries]);

  const countryPaths = useMemo(() => {
    const geojson = feature(
      countriesAtlas as unknown as Parameters<typeof feature>[0],
      (countriesAtlas as unknown as { objects: { countries: Parameters<typeof feature>[1] } }).objects.countries
    ) as unknown as {
      features: Array<{
        id?: string | number;
        properties?: { name?: string };
        geometry: { type: string; coordinates: unknown };
      }>;
    };

    const ringToPath = (ring: number[][]) =>
      ring
        .map(([lon, lat], i) => {
          const [x, y] = projectEquirect(lon, lat);
          return `${i === 0 ? 'M' : 'L'}${x.toFixed(1)},${y.toFixed(1)}`;
        })
        .join(' ') + ' Z';

    return geojson.features.map((f, idx) => {
      let d = '';
      if (f.geometry.type === 'Polygon') {
        d = (f.geometry.coordinates as number[][][]).map(ringToPath).join(' ');
      } else if (f.geometry.type === 'MultiPolygon') {
        d = (f.geometry.coordinates as number[][][][])
          .map((poly) => poly.map(ringToPath).join(' '))
          .join(' ');
      }
      const centroid = findCountryByWorldAtlasFeature(f.id, f.properties?.name);
      return {
        key: `${f.id || idx}`,
        name: f.properties?.name || centroid?.name || 'Region',
        centroid,
        d,
      };
    });
  }, []);

  const dots = useMemo(
    () => aggregateGlobePoints(stations, countries, 4.0),
    [stations, countries]
  );

  const selectedXY =
    selectedPlace.lat !== undefined && selectedPlace.lon !== undefined
      ? projectEquirect(selectedPlace.lon, selectedPlace.lat)
      : null;

  return (
    <div className="relative w-full h-[260px] sm:h-[320px] rounded-2xl bg-[#040812] border border-white/10 overflow-hidden flex items-center justify-center">
      <svg
        viewBox="0 0 720 360"
        className="w-full h-full"
        role="img"
        aria-label="2D World Map for selecting radio stations by place"
      >
        <rect x="0" y="0" width="720" height="360" fill="#050b18" />
        {countryPaths.map((c) => {
          const isSel = c.centroid && selectedPlace.countryCode === c.centroid.code;
          const count = c.centroid ? countryCountByCode.get(c.centroid.code) : undefined;
          return (
            <path
              key={c.key}
              d={c.d}
              fill={isSel ? 'rgba(56,189,248,0.45)' : '#0d1d33'}
              stroke="#1e3a5f"
              strokeWidth="0.7"
              className="cursor-pointer hover:fill-[#163459] transition-colors"
              onMouseEnter={() => setHoverInfo({ name: c.name, count })}
              onMouseLeave={() => setHoverInfo(null)}
              onClick={() => {
                if (c.centroid) {
                  onSelectPlace({
                    kind: 'country',
                    label: c.centroid.name,
                    countryCode: c.centroid.code,
                    countryName: c.centroid.name,
                    lat: c.centroid.lat,
                    lon: c.centroid.lon,
                  });
                }
              }}
            />
          );
        })}

        {dots.map((pt) => {
          const [x, y] = projectEquirect(pt.lon, pt.lat);
          const r = Math.min(6, 2 + Math.log10(pt.count + 1) * 1.4);
          return (
            <circle
              key={pt.id}
              cx={x}
              cy={y}
              r={r}
              fill="#22d3ee"
              fillOpacity="0.8"
              className="cursor-pointer"
              onClick={() =>
                onSelectPlace(
                  pt.countryCode
                    ? {
                        kind: 'country',
                        label: pt.label,
                        countryCode: pt.countryCode,
                        countryName: pt.label,
                        lat: pt.lat,
                        lon: pt.lon,
                      }
                    : {
                        kind: 'point',
                        label: pt.label,
                        lat: pt.lat,
                        lon: pt.lon,
                        radiusKm: selectedPlace.radiusKm || 100,
                      }
                )
              }
            />
          );
        })}

        {selectedXY && (
          <circle
            cx={selectedXY[0]}
            cy={selectedXY[1]}
            r="5"
            fill="#ef4444"
            stroke="#ffffff"
            strokeWidth="1.5"
          />
        )}
      </svg>

      {hoverInfo && (
        <div className="pointer-events-none absolute top-3 left-3 px-2.5 py-1 rounded-lg bg-black/80 border border-cyan-400/40 text-xs text-white">
          <span className="font-bold">{hoverInfo.name}</span>
          {hoverInfo.count !== undefined && (
            <span className="ml-2 text-cyan-300 font-mono">{hoverInfo.count} stations</span>
          )}
        </div>
      )}
    </div>
  );
}

