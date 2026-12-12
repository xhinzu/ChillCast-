'use client';

import React, { useState, useEffect } from 'react';
import Image from 'next/image';
import { useRadio } from '@/context/RadioContext';

export default function MobileWorldRadioView() {
  const {
    stations,
    countries,
    selectedPlace,
    selectPlace,
    searchStationsByName,
    tuneToStation,
    setRadioActive,
    setPowerOn,
    activeStation,
    streamStatus,
    icyMeta,
    isRadioActive,
  } = useRadio();

  const [query, setQuery] = useState('');

  useEffect(() => {
    setRadioActive(true);
    setPowerOn(true);
  }, [setRadioActive, setPowerOn]);

  const handleSearch = (e: React.FormEvent) => {
    e.preventDefault();
    if (query.trim()) {
      searchStationsByName(query.trim());
    }
  };

  return (
    <div className="px-5 pt-4 pb-6 space-y-5">
      {/* Live Tuned Station Card */}
      <div className="rounded-2xl bg-[var(--surface)] border border-[var(--border)] p-4 space-y-3">
        <div className="flex items-center justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0 flex-1">
            <div className="w-12 h-12 rounded-xl overflow-hidden bg-[var(--surface-2)] border border-[var(--border)] relative shrink-0 flex items-center justify-center">
              {activeStation?.favicon ? (
                <Image src={activeStation.favicon} alt={activeStation.name} fill className="object-cover" unoptimized />
              ) : (
                <svg className="w-5 h-5 text-[var(--accent)]" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                  <circle cx="12" cy="12" r="2" />
                  <path d="M16.24 7.76a6 6 0 0 1 0 8.49m-8.48-.01a6 6 0 0 1 0-8.49m11.31-2.82a10 10 0 0 1 0 14.14m-14.14 0a10 10 0 0 1 0-14.14" />
                </svg>
              )}
            </div>
            <div className="min-w-0 flex-1">
              <div className="flex items-center gap-2">
                <span className="text-[10px] font-bold uppercase tracking-wider text-[var(--accent)]">
                  {isRadioActive ? streamStatus : 'standby'}
                </span>
                {activeStation?.countryCode && (
                  <span className="text-[10px] text-[var(--muted)]">{activeStation.countryCode}</span>
                )}
              </div>
              <p className="text-sm font-bold truncate">
                {activeStation ? activeStation.name : 'Select a station below'}
              </p>
              <p className="text-xs text-[var(--muted)] truncate">
                {icyMeta?.title || activeStation?.tag || activeStation?.tags?.[0] || 'Live global FM & internet radio'}
              </p>
            </div>
          </div>

          {activeStation && (
            <button
              type="button"
              onClick={() => setPowerOn(false)}
              className="px-3 py-1.5 rounded-xl bg-[var(--surface-2)] border border-[var(--border)] text-xs font-semibold shrink-0 cursor-pointer"
            >
              Stop
            </button>
          )}
        </div>
      </div>

      {/* Station Search */}
      <form onSubmit={handleSearch} className="flex gap-2">
        <input
          type="search"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder="Search stations, city, or genre..."
          className="flex-1 px-3.5 py-2.5 rounded-xl bg-[var(--surface-2)] border border-[var(--border)] text-sm text-[var(--text)] placeholder:text-[var(--muted)] focus:outline-none focus:border-[var(--accent)]"
        />
        <button
          type="submit"
          className="px-4 py-2.5 rounded-xl bg-[var(--accent)] text-[var(--accent-contrast)] text-xs font-bold cursor-pointer shrink-0"
        >
          Search
        </button>
      </form>

      {/* Country / Region Quick Pills */}
      <div className="flex gap-2 overflow-x-auto pb-1 -mx-5 px-5">
        <button
          type="button"
          onClick={() => selectPlace({ kind: 'world', label: 'Worldwide' }, true)}
          className={`px-3 py-1.5 rounded-full text-xs font-semibold border shrink-0 cursor-pointer ${
            selectedPlace.kind === 'world'
              ? 'bg-[var(--accent)] text-[var(--accent-contrast)] border-transparent'
              : 'bg-[var(--surface)] border-[var(--border)] text-[var(--muted)]'
          }`}
        >
          Worldwide
        </button>
        {countries.slice(0, 14).map((c) => {
          const active = selectedPlace.kind === 'country' && selectedPlace.countryCode === c.iso_3166_1;
          return (
            <button
              key={c.iso_3166_1}
              type="button"
              onClick={() => selectPlace({ kind: 'country', label: c.name, countryCode: c.iso_3166_1, countryName: c.name }, true)}
              className={`px-3 py-1.5 rounded-full text-xs font-semibold border shrink-0 cursor-pointer ${
                active
                  ? 'bg-[var(--accent)] text-[var(--accent-contrast)] border-transparent'
                  : 'bg-[var(--surface)] border-[var(--border)] text-[var(--muted)]'
              }`}
            >
              {c.name}
            </button>
          );
        })}
      </div>

      {/* Stations List */}
      <div className="divide-y divide-[var(--border)]">
        {stations.map((st) => {
          const isCurrent = activeStation?.id === st.id;
          return (
            <button
              key={st.id}
              type="button"
              onClick={() => {
                setRadioActive(true);
                setPowerOn(true);
                tuneToStation(st);
              }}
              className="w-full flex items-center gap-3 py-3 text-left cursor-pointer"
            >
              <div className="w-11 h-11 rounded-xl overflow-hidden bg-[var(--surface)] border border-[var(--border)] relative shrink-0 flex items-center justify-center">
                {st.favicon ? (
                  <Image src={st.favicon} alt={st.name} fill className="object-cover" unoptimized />
                ) : (
                  <svg className="w-4 h-4 text-[var(--muted)]" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                    <circle cx="12" cy="12" r="2" />
                    <path d="M16.24 7.76a6 6 0 0 1 0 8.49m-8.48-.01a6 6 0 0 1 0-8.49" />
                  </svg>
                )}
              </div>
              <div className="min-w-0 flex-1">
                <p className={`text-sm font-semibold truncate ${isCurrent ? 'text-[var(--accent)]' : ''}`}>
                  {st.name}
                </p>
                <p className="text-xs text-[var(--muted)] truncate">
                  {st.tag || st.tags?.[0] || 'Radio'} {st.countryCode ? `• ${st.countryCode}` : ''}
                </p>
              </div>
              <span
                className={`px-2.5 py-1 rounded-full text-[11px] font-bold shrink-0 ${
                  isCurrent
                    ? 'bg-[var(--accent)] text-[var(--accent-contrast)]'
                    : 'bg-[var(--surface-2)] text-[var(--text)] border border-[var(--border)]'
                }`}
              >
                {isCurrent ? 'Playing' : 'Tune'}
              </span>
            </button>
          );
        })}

        {stations.length === 0 && (
          <p className="text-xs text-[var(--muted)] text-center py-10">
            No stations found. Try another country or search term.
          </p>
        )}
      </div>
    </div>
  );
}

