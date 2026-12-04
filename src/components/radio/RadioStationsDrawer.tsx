'use client';

import React, { useMemo, useState } from 'react';
import { useRadio } from '@/context/RadioContext';
import { probeCustomStreamUrl } from '@/lib/radio/directory';

export default function RadioStationsDrawer({ isOpen }: { isOpen: boolean }) {
  const {
    stations,
    band,
    setBand,
    activeStation,
    frequency,
    presets,
    selectedPlace,
    nearbySuggestion,
    streamStatus,
    favoriteStationUuids,
    tuneToStation,
    savePreset,
    toggleFavoriteStation,
    addCustomStation,
    removeCustomStation,
    voteStation,
    selectPlace,
    scanWorld,
    rescanStations,
  } = useRadio();

  const [query, setQuery] = useState('');
  const [tagFilter, setTagFilter] = useState('All');
  const [langFilter, setLangFilter] = useState('All');
  const [showAddCustom, setShowAddCustom] = useState(false);
  const [customName, setCustomName] = useState('');
  const [customUrl, setCustomUrl] = useState('');
  const [customErr, setCustomErr] = useState<string | null>(null);
  const [probing, setProbing] = useState(false);
  const [voteNotice, setVoteNotice] = useState<string | null>(null);

  const bandStations = useMemo(
    () => stations.filter((s) => s.band === band),
    [stations, band]
  );

  const tags = useMemo(
    () => ['All', ...Array.from(new Set(bandStations.map((s) => s.tag)))],
    [bandStations]
  );

  const langs = useMemo(
    () => ['All', ...Array.from(new Set(bandStations.map((s) => s.language)))],
    [bandStations]
  );

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return bandStations.filter((s) => {
      if (tagFilter !== 'All' && s.tag !== tagFilter) return false;
      if (langFilter !== 'All' && s.language !== langFilter) return false;
      if (!q) return true;
      return (
        s.name.toLowerCase().includes(q) ||
        s.tag.toLowerCase().includes(q) ||
        (s.countryCode || '').toLowerCase().includes(q) ||
        (s.state || '').toLowerCase().includes(q) ||
        String(s.frequency).includes(q)
      );
    });
  }, [bandStations, query, tagFilter, langFilter]);

  const personalStations = useMemo(
    () => filtered.filter((s) => Boolean(s.isPersonal)),
    [filtered]
  );
  const customList = useMemo(
    () => filtered.filter((s) => Boolean(s.isCustom)),
    [filtered]
  );
  const realStations = useMemo(
    () => filtered.filter((s) => !s.isPersonal && !s.isCustom),
    [filtered]
  );

  const handleAddCustom = async (e: React.FormEvent) => {
    e.preventDefault();
    setCustomErr(null);
    if (!/^https?:\/\//i.test(customUrl.trim())) {
      setCustomErr('Enter a valid http:// or https:// stream URL');
      return;
    }
    setProbing(true);
    const probe = await probeCustomStreamUrl(customUrl.trim());
    setProbing(false);
    if (!probe.ok) {
      setCustomErr(probe.error || 'Could not reach stream URL');
      return;
    }
    addCustomStation(customName.trim() || 'Custom Stream', probe.resolvedUrl, probe.hls);
    setCustomName('');
    setCustomUrl('');
    setShowAddCustom(false);
  };

  if (!isOpen) return null;

  const renderStationRow = (st: (typeof filtered)[number]) => {
    const uuid = st.uuid || st.id;
    const isTuned = activeStation?.id === st.id || Math.abs(frequency - st.frequency) < 0.05;
    const presetSlot = presets.find((p) => p.stationId === uuid)?.slot;
    const nextFreeSlot = [1, 2, 3, 4, 5, 6].find((n) => !presets.some((p) => p.slot === n)) || 1;
    const isFav = favoriteStationUuids.includes(uuid);
    const statusLabel = isTuned && st.isReal ? streamStatus : null;

    return (
      <div
        key={st.id}
        className={`flex items-center justify-between gap-2 p-2 rounded-xl border transition-colors ${
          isTuned
            ? 'bg-[var(--accent)]/15 border-[var(--accent)]/40 text-white'
            : 'bg-[#17171d] border-[#25252f] text-zinc-300 hover:border-zinc-600'
        }`}
      >
        <button
          type="button"
          onClick={() => tuneToStation(st)}
          className="flex-1 text-left min-w-0 cursor-pointer"
        >
          <div className="flex items-center gap-1.5">
            <span className="font-mono text-[11px] font-bold text-[var(--accent)] shrink-0">
              {st.band === 'FM' ? st.frequency.toFixed(1) : st.frequency}
            </span>
            <span className="text-xs font-semibold truncate">{st.name}</span>
            {statusLabel && (
              <span
                className={`px-1.5 py-0.2 rounded text-[9px] font-bold uppercase ${
                  statusLabel === 'live'
                    ? 'bg-emerald-500/20 text-emerald-300'
                    : statusLabel === 'offline'
                    ? 'bg-red-500/20 text-red-300'
                    : 'bg-amber-500/20 text-amber-300'
                }`}
              >
                {statusLabel}
              </span>
            )}
          </div>
          <div className="text-[10px] text-zinc-400 truncate mt-0.5">
            {st.countryCode ? `${st.countryCode}${st.state ? ` · ${st.state}` : ''} · ` : ''}
            {st.tag}
            {st.bitrate ? ` · ${st.bitrate}k` : ''}
          </div>
        </button>

        <div className="flex items-center gap-1 shrink-0">
          {st.isReal && !st.isCustom && (
            <button
              type="button"
              onClick={async () => {
                const res = await voteStation(uuid);
                setVoteNotice(res.message);
                setTimeout(() => setVoteNotice(null), 2800);
              }}
              className="px-1.5 py-1 rounded-md text-[10px] font-semibold bg-white/5 text-zinc-400 hover:text-white border border-white/10 cursor-pointer"
              title="Vote for this station in Radio Browser"
            >
              Vote
            </button>
          )}
          <button
            type="button"
            onClick={() => toggleFavoriteStation(uuid)}
            className={`px-1.5 py-1 rounded-md text-[10px] font-bold border cursor-pointer ${
              isFav
                ? 'bg-amber-500/20 text-amber-300 border-amber-500/40'
                : 'bg-white/5 text-zinc-400 hover:text-white border-white/10'
            }`}
            aria-label={isFav ? `Unfavorite ${st.name}` : `Favorite ${st.name}`}
          >
            {isFav ? 'Fav' : '+'}
          </button>
          <button
            type="button"
            onClick={() => savePreset(presetSlot || nextFreeSlot, st)}
            className={`px-1.5 py-1 rounded-md text-[10px] font-bold border cursor-pointer ${
              presetSlot
                ? 'bg-cyan-500/20 text-cyan-300 border-cyan-500/40'
                : 'bg-white/5 text-zinc-400 hover:text-white border-white/10'
            }`}
            title={presetSlot ? `Saved to Preset ${presetSlot}` : `Save to Preset ${nextFreeSlot}`}
          >
            {presetSlot ? `P${presetSlot}` : 'P'}
          </button>
          {st.isCustom && (
            <button
              type="button"
              onClick={() => removeCustomStation(uuid)}
              className="px-1.5 py-1 rounded-md text-[10px] font-bold bg-red-500/15 text-red-300 border border-red-500/30 cursor-pointer"
              title="Remove custom station"
            >
              X
            </button>
          )}
        </div>
      </div>
    );
  };

  return (
    <aside
      aria-label="Radio Stations Directory"
      className="w-full lg:w-88 shrink-0 bg-[#111115] border border-[#24242d] rounded-2xl p-4 flex flex-col gap-3 max-h-[640px]"
    >
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <h3 className="text-xs font-bold uppercase tracking-wider text-white">Stations</h3>
          <div className="inline-flex rounded-md bg-black/50 border border-white/10 p-0.5 text-[10px]">
            {(['FM', 'AM'] as const).map((b) => (
              <button
                key={b}
                type="button"
                onClick={() => setBand(b)}
                className={`px-2 py-0.5 rounded font-bold cursor-pointer ${
                  band === b ? 'bg-[var(--accent)] text-black' : 'text-zinc-400 hover:text-white'
                }`}
              >
                {b === 'AM' ? 'World' : 'FM'}
              </button>
            ))}
          </div>
        </div>

        <div className="flex items-center gap-1">
          <button
            type="button"
            onClick={scanWorld}
            className="px-2 py-1 rounded-md bg-cyan-500/15 hover:bg-cyan-500/25 text-[10px] font-semibold text-cyan-200 border border-cyan-400/30 cursor-pointer"
            title="Tune a random popular station from around the world"
          >
            Scan world
          </button>
          <button
            type="button"
            onClick={() => setShowAddCustom((v) => !v)}
            className="px-2 py-1 rounded-md bg-white/5 hover:bg-white/10 text-[10px] font-semibold text-zinc-300 border border-white/10 cursor-pointer"
          >
            + URL
          </button>
          <button
            type="button"
            onClick={rescanStations}
            className="px-2 py-1 rounded-md bg-white/5 hover:bg-white/10 text-[10px] font-semibold text-zinc-300 border border-white/10 cursor-pointer"
          >
            Refresh
          </button>
        </div>
      </div>

      {voteNotice && (
        <p className="text-[11px] text-emerald-300 bg-emerald-500/10 border border-emerald-500/30 rounded-lg px-2.5 py-1">
          {voteNotice}
        </p>
      )}

      {showAddCustom && (
        <form
          onSubmit={handleAddCustom}
          className="p-2.5 rounded-xl bg-black/50 border border-white/15 space-y-2 text-xs"
        >
          <input
            type="text"
            value={customName}
            onChange={(e) => setCustomName(e.target.value)}
            placeholder="Station name"
            className="w-full px-2.5 py-1.5 rounded bg-[#18181f] border border-white/10 text-xs text-white"
          />
          <input
            type="url"
            value={customUrl}
            onChange={(e) => setCustomUrl(e.target.value)}
            placeholder="https://stream.example.com/live.mp3 or .m3u/.pls"
            className="w-full px-2.5 py-1.5 rounded bg-[#18181f] border border-white/10 text-xs text-white"
          />
          {customErr && <p className="text-[11px] text-red-400">{customErr}</p>}
          <button
            type="submit"
            disabled={probing}
            className="w-full py-1.5 rounded bg-[var(--accent)] text-black font-bold text-xs cursor-pointer disabled:opacity-50"
          >
            {probing ? 'Probing stream...' : 'Add Station'}
          </button>
        </form>
      )}

      <input
        type="search"
        value={query}
        onChange={(e) => setQuery(e.target.value)}
        placeholder="Filter station, genre, MHz..."
        aria-label="Search radio stations"
        className="w-full px-2.5 py-1.5 rounded-lg bg-black/50 border border-white/10 text-xs text-white placeholder-zinc-500 focus:outline-none focus:border-[var(--accent)]"
      />

      <div className="grid grid-cols-2 gap-1.5">
        <select
          value={tagFilter}
          onChange={(e) => setTagFilter(e.target.value)}
          aria-label="Filter by tag"
          className="px-2 py-1 rounded-lg bg-black/50 border border-white/10 text-[11px] text-zinc-200"
        >
          {tags.map((t) => (
            <option key={t} value={t} className="bg-zinc-900">
              Tag: {t}
            </option>
          ))}
        </select>
        <select
          value={langFilter}
          onChange={(e) => setLangFilter(e.target.value)}
          aria-label="Filter by language"
          className="px-2 py-1 rounded-lg bg-black/50 border border-white/10 text-[11px] text-zinc-200"
        >
          {langs.map((l) => (
            <option key={l} value={l} className="bg-zinc-900">
              Lang: {l}
            </option>
          ))}
        </select>
      </div>

      <div className="flex-1 overflow-y-auto space-y-3 pr-1">
        {realStations.length === 0 && nearbySuggestion && (
          <div className="p-3 rounded-xl bg-amber-500/10 border border-amber-500/30 text-xs space-y-2">
            <p className="text-amber-200">
              No live stations found for {selectedPlace.label}.
            </p>
            <button
              type="button"
              onClick={() => selectPlace(nearbySuggestion, true)}
              className="px-2.5 py-1 rounded bg-amber-400 text-black font-bold text-[11px] cursor-pointer"
            >
              Try {nearbySuggestion.label}
            </button>
          </div>
        )}

        {realStations.length > 0 && (
          <div className="space-y-1.5">
            <p className="text-[10px] font-bold uppercase tracking-wider text-zinc-400">
              {band === 'AM' ? 'World Band' : selectedPlace.label} ({realStations.length})
            </p>
            {realStations.map(renderStationRow)}
          </div>
        )}

        {customList.length > 0 && (
          <div className="space-y-1.5">
            <p className="text-[10px] font-bold uppercase tracking-wider text-zinc-400">
              Custom ({customList.length})
            </p>
            {customList.map(renderStationRow)}
          </div>
        )}

        {personalStations.length > 0 && (
          <div className="space-y-1.5">
            <p className="text-[10px] font-bold uppercase tracking-wider text-zinc-400">
              My stations
            </p>
            {personalStations.map(renderStationRow)}
          </div>
        )}
      </div>
    </aside>
  );
}
