import { extractStreamUrlsFromPlaylist } from './playlist-parser';

export interface RadioBrowserStation {
  uuid: string;
  name: string;
  urlResolved: string;
  homepage: string;
  favicon: string;
  countryCode: string;
  state: string;
  language: string;
  tags: string[];
  codec: string;
  bitrate: number;
  hls: boolean;
  lat: number | null;
  lon: number | null;
  votes: number;
  clickcount: number;
  lastCheckOk: boolean;
  sslError: boolean;
}

export interface RadioCountry {
  name: string;
  iso_3166_1: string;
  stationcount: number;
}

export interface RadioState {
  name: string;
  country: string;
  stationcount: number;
}

export interface RadioTag {
  name: string;
  stationcount: number;
}

export const RADIO_BROWSER_USER_AGENT = 'MyuJiku/1.0.0';

export const BUILTIN_MIRRORS: string[] = [
  'https://de1.api.radio-browser.info',
  'https://nl1.api.radio-browser.info',
  'https://at1.api.radio-browser.info',
];

export function shuffleMirrors(mirrors: string[]): string[] {
  const copy = [...mirrors];
  for (let i = copy.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
}

export function normalizeStreamUrl(rawUrl: string): string {
  try {
    const u = new URL(rawUrl.trim());
    const paramsToDrop = ['utm_source', 'utm_medium', 'utm_campaign', 'session', 'sid', '_'];
    for (const p of paramsToDrop) u.searchParams.delete(p);
    u.hash = '';
    const pathname = u.pathname.replace(/\/+$/, '') || '/';
    return `${u.protocol.toLowerCase()}//${u.host.toLowerCase()}${pathname}${u.search}`;
  } catch {
    return rawUrl.trim().toLowerCase().replace(/\/+$/, '');
  }
}

export function normalizeStation(raw: Record<string, unknown>): RadioBrowserStation | null {
  const uuid = String(raw.stationuuid || raw.uuid || '').trim();
  const name = String(raw.name || '').trim();
  const urlResolved = String(raw.url_resolved || raw.url || '').trim();
  if (!uuid || !name || !urlResolved) return null;

  const latRaw = raw.geo_lat ?? raw.lat;
  const lonRaw = raw.geo_long ?? raw.lon;
  const latNum = latRaw !== null && latRaw !== undefined && latRaw !== '' ? Number(latRaw) : NaN;
  const lonNum = lonRaw !== null && lonRaw !== undefined && lonRaw !== '' ? Number(lonRaw) : NaN;

  const tagsRaw = Array.isArray(raw.tags)
    ? raw.tags.map((t) => String(t).trim()).filter(Boolean)
    : String(raw.tags || '')
        .split(',')
        .map((t) => t.trim())
        .filter(Boolean);

  return {
    uuid,
    name,
    urlResolved,
    homepage: String(raw.homepage || '').trim(),
    favicon: String(raw.favicon || '').trim(),
    countryCode: String(raw.countrycode || raw.countryCode || '').trim().toUpperCase(),
    state: String(raw.state || '').trim(),
    language: String(raw.language || '').trim(),
    tags: tagsRaw,
    codec: String(raw.codec || '').trim().toUpperCase(),
    bitrate: Math.max(0, Number(raw.bitrate) || 0),
    hls: Boolean(Number(raw.hls) === 1 || raw.hls === true),
    lat: Number.isFinite(latNum) && latNum >= -90 && latNum <= 90 ? latNum : null,
    lon: Number.isFinite(lonNum) && lonNum >= -180 && lonNum <= 180 ? lonNum : null,
    votes: Math.max(0, Number(raw.votes) || 0),
    clickcount: Math.max(0, Number(raw.clickcount) || 0),
    lastCheckOk: raw.lastcheckok === undefined ? Boolean(raw.lastCheckOk ?? true) : Number(raw.lastcheckok) === 1,
    sslError: raw.ssl_error === undefined ? Boolean(raw.sslError ?? false) : Number(raw.ssl_error) === 1,
  };
}

const NON_AUDIO_EXT_RE = /\.(html?|php|asp|aspx|jsp|json|xml|png|jpe?g|gif|webp|mp4|mkv|avi|pdf)(\?|$)/i;

export function isAudioStation(station: RadioBrowserStation): boolean {
  if (!station.lastCheckOk) return false;
  if (!/^https?:\/\//i.test(station.urlResolved)) return false;
  if (NON_AUDIO_EXT_RE.test(station.urlResolved) && !station.hls) return false;
  const codec = station.codec.toUpperCase();
  if (codec && ['HTML', 'TEXT', 'VIDEO', 'MP4', 'MKV', 'UNKNOWN_VIDEO'].includes(codec)) {
    return false;
  }
  return true;
}

export function computeStationQualityScore(station: RadioBrowserStation): number {
  let score = 0;
  if (station.lastCheckOk) score += 1000;
  if (!station.sslError) score += 50;
  if (station.favicon && /^https?:\/\//i.test(station.favicon)) score += 40;

  // Bitrate sweet spot 64 - 192 kbps
  const br = station.bitrate;
  if (br >= 64 && br <= 192) {
    score += 200;
  } else if (br > 192 && br <= 320) {
    score += 170;
  } else if (br >= 32 && br < 64) {
    score += 110;
  } else if (br > 0) {
    score += 60;
  }

  score += Math.log1p(station.votes) * 25;
  score += Math.log1p(station.clickcount) * 15;
  return score;
}

export function dedupeAndRankStations(rawList: Record<string, unknown>[]): RadioBrowserStation[] {
  const seenUuids = new Set<string>();
  const seenUrls = new Set<string>();
  const valid: RadioBrowserStation[] = [];

  for (const raw of rawList) {
    const norm = normalizeStation(raw);
    if (!norm || !isAudioStation(norm)) continue;
    const normUrl = normalizeStreamUrl(norm.urlResolved);
    if (seenUuids.has(norm.uuid) || seenUrls.has(normUrl)) continue;
    seenUuids.add(norm.uuid);
    seenUrls.add(normUrl);
    valid.push(norm);
  }

  valid.sort((a, b) => computeStationQualityScore(b) - computeStationQualityScore(a));
  return valid;
}

export async function fetchWithMirrorFailover<T>(
  apiPath: string,
  options?: {
    mirrors?: string[];
    timeoutMs?: number;
    method?: 'GET' | 'POST';
    fetchImpl?: typeof fetch;
  }
): Promise<T> {
  const mirrors = shuffleMirrors(options?.mirrors?.length ? options.mirrors : BUILTIN_MIRRORS);
  const timeoutMs = options?.timeoutMs ?? 6000;
  const method = options?.method ?? 'GET';
  const doFetch = options?.fetchImpl ?? fetch;

  let lastErr: Error | null = null;
  for (let i = 0; i < mirrors.length; i++) {
    const base = mirrors[i].replace(/\/+$/, '');
    const url = `${base}${apiPath.startsWith('/') ? apiPath : `/${apiPath}`}`;
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), timeoutMs);

    try {
      const res = await doFetch(url, {
        method,
        headers: {
          'User-Agent': RADIO_BROWSER_USER_AGENT,
          Accept: 'application/json',
        },
        signal: controller.signal,
      });
      clearTimeout(timer);
      if (!res.ok) {
        throw new Error(`HTTP ${res.status} from ${base}`);
      }
      return (await res.json()) as T;
    } catch (err) {
      clearTimeout(timer);
      lastErr = err instanceof Error ? err : new Error(String(err));
      if (i < mirrors.length - 1) {
        await new Promise((r) => setTimeout(r, 150 * Math.pow(2, i)));
      }
    }
  }
  throw lastErr || new Error('All Radio Browser mirrors failed');
}

async function callDirectory<T>(
  action: string,
  params: Record<string, string | number | undefined> = {}
): Promise<T> {
  const isDesktop =
    typeof window !== 'undefined' &&
    Boolean((window as unknown as { __TAURI_INTERNALS__?: unknown }).__TAURI_INTERNALS__);

  if (isDesktop) {
    try {
      const { invoke } = await import('@tauri-apps/api/core');
      const path = buildRadioBrowserPath(action, params);
      const method = action === 'vote' || action === 'click' ? 'POST' : 'GET';
      const jsonStr = await invoke<string>('radio_browser_request', { path, method });
      return JSON.parse(jsonStr) as T;
    } catch {
      // Fallback to Next.js API route if Tauri command unavailable
    }
  }

  const sp = new URLSearchParams({ action });
  for (const [k, v] of Object.entries(params)) {
    if (v !== undefined && v !== '') sp.set(k, String(v));
  }
  const res = await fetch(`/api/radio-browser?${sp.toString()}`);
  if (!res.ok) throw new Error(`Directory request failed: ${res.status}`);
  return (await res.json()) as T;
}

export function buildRadioBrowserPath(
  action: string,
  params: Record<string, string | number | undefined> = {}
): string {
  const limit = Number(params.limit || 80);
  const baseQuery = `hidebroken=true&limit=${limit}`;
  switch (action) {
    case 'countries':
      return '/json/countries?order=stationcount&reverse=true&hidebroken=true';
    case 'states':
      return `/json/states/${encodeURIComponent(String(params.country || ''))}?hidebroken=true&order=stationcount&reverse=true`;
    case 'tags':
      return `/json/tags?order=stationcount&reverse=true&hidebroken=true&limit=${limit}`;
    case 'click':
      return `/json/url/${encodeURIComponent(String(params.uuid || ''))}`;
    case 'vote':
      return `/json/vote/${encodeURIComponent(String(params.uuid || ''))}`;
    case 'geo':
      return `/json/stations/search?${baseQuery}&has_geo_info=true&geo_lat=${encodeURIComponent(
        String(params.lat ?? 0)
      )}&geo_long=${encodeURIComponent(String(params.lon ?? 0))}&geo_distance=${encodeURIComponent(
        String(params.distanceKm ?? 100)
      )}&order=clickcount&reverse=true`;
    case 'country':
      return `/json/stations/bycountrycodeexact/${encodeURIComponent(
        String(params.countryCode || '')
      )}?${baseQuery}&order=clickcount&reverse=true`;
    case 'state':
      return `/json/stations/search?${baseQuery}&countrycode=${encodeURIComponent(
        String(params.countryCode || '')
      )}&state=${encodeURIComponent(String(params.state || ''))}&order=clickcount&reverse=true`;
    case 'tag':
      return `/json/stations/bytagexact/${encodeURIComponent(
        String(params.tag || '')
      )}?${baseQuery}&order=clickcount&reverse=true`;
    case 'language':
      return `/json/stations/bylanguageexact/${encodeURIComponent(
        String(params.language || '')
      )}?${baseQuery}&order=clickcount&reverse=true`;
    case 'name':
      return `/json/stations/byname/${encodeURIComponent(
        String(params.name || '')
      )}?${baseQuery}&order=clickcount&reverse=true`;
    case 'popular':
    default:
      return `/json/stations/topclick/${limit}?hidebroken=true`;
  }
}

import { CACHE_TTL, getWithStaleWhileRevalidate } from './cache';

export async function queryStationsByGeo(
  lat: number,
  lon: number,
  distanceKm = 100,
  limit = 80
): Promise<RadioBrowserStation[]> {
  const key = `geo:${lat.toFixed(2)}:${lon.toFixed(2)}:${distanceKm}:${limit}`;
  return getWithStaleWhileRevalidate(key, CACHE_TTL.PLACE_STATIONS_MS, async () => {
    const raw = await callDirectory<Record<string, unknown>[]>('geo', { lat, lon, distanceKm, limit });
    return dedupeAndRankStations(raw);
  });
}

export async function queryStationsByCountry(
  countryCode: string,
  limit = 100
): Promise<RadioBrowserStation[]> {
  const cc = countryCode.trim().toUpperCase();
  const key = `country:${cc}:${limit}`;
  return getWithStaleWhileRevalidate(key, CACHE_TTL.PLACE_STATIONS_MS, async () => {
    const raw = await callDirectory<Record<string, unknown>[]>('country', { countryCode: cc, limit });
    return dedupeAndRankStations(raw);
  });
}

export async function queryStationsByState(
  countryCode: string,
  state: string,
  limit = 80
): Promise<RadioBrowserStation[]> {
  const key = `state:${countryCode.toUpperCase()}:${state}:${limit}`;
  return getWithStaleWhileRevalidate(key, CACHE_TTL.PLACE_STATIONS_MS, async () => {
    const raw = await callDirectory<Record<string, unknown>[]>('state', { countryCode, state, limit });
    return dedupeAndRankStations(raw);
  });
}

export async function queryStationsByTag(tag: string, limit = 60): Promise<RadioBrowserStation[]> {
  const key = `tag:${tag.toLowerCase()}:${limit}`;
  return getWithStaleWhileRevalidate(key, CACHE_TTL.SEARCH_MS, async () => {
    const raw = await callDirectory<Record<string, unknown>[]>('tag', { tag, limit });
    return dedupeAndRankStations(raw);
  });
}

export async function queryStationsByLanguage(language: string, limit = 60): Promise<RadioBrowserStation[]> {
  const key = `lang:${language.toLowerCase()}:${limit}`;
  return getWithStaleWhileRevalidate(key, CACHE_TTL.SEARCH_MS, async () => {
    const raw = await callDirectory<Record<string, unknown>[]>('language', { language, limit });
    return dedupeAndRankStations(raw);
  });
}

export async function queryStationsByName(name: string, limit = 60): Promise<RadioBrowserStation[]> {
  const key = `name:${name.toLowerCase().trim()}:${limit}`;
  return getWithStaleWhileRevalidate(key, CACHE_TTL.SEARCH_MS, async () => {
    const raw = await callDirectory<Record<string, unknown>[]>('name', { name, limit });
    return dedupeAndRankStations(raw);
  });
}

export async function queryPopularStations(limit = 80): Promise<RadioBrowserStation[]> {
  const key = `popular:${limit}`;
  return getWithStaleWhileRevalidate(key, CACHE_TTL.PLACE_STATIONS_MS, async () => {
    const raw = await callDirectory<Record<string, unknown>[]>('popular', { limit });
    return dedupeAndRankStations(raw);
  });
}

export async function listDirectoryCountries(): Promise<RadioCountry[]> {
  return getWithStaleWhileRevalidate('countries', CACHE_TTL.DIRECTORY_LISTS_MS, async () => {
    const raw = await callDirectory<RadioCountry[]>('countries');
    return Array.isArray(raw) ? raw.filter((c) => c.iso_3166_1 && c.stationcount > 0) : [];
  });
}

export async function listDirectoryStates(countryName: string): Promise<RadioState[]> {
  const key = `states:${countryName.toLowerCase()}`;
  return getWithStaleWhileRevalidate(key, CACHE_TTL.DIRECTORY_LISTS_MS, async () => {
    const raw = await callDirectory<RadioState[]>('states', { country: countryName });
    return Array.isArray(raw) ? raw.filter((s) => s.name && s.stationcount > 0) : [];
  });
}

export async function listDirectoryTags(limit = 100): Promise<RadioTag[]> {
  return getWithStaleWhileRevalidate(`tags:${limit}`, CACHE_TTL.DIRECTORY_LISTS_MS, async () => {
    const raw = await callDirectory<RadioTag[]>('tags', { limit });
    return Array.isArray(raw) ? raw.filter((t) => t.name && t.stationcount > 0) : [];
  });
}

const sessionClickedUuids = new Set<string>();
const lastVoteAtByUuid = new Map<string, number>();

export async function recordStationClick(
  uuid: string,
  countListensEnabled: boolean
): Promise<boolean> {
  if (!countListensEnabled || !uuid || uuid.startsWith('personal-') || uuid.startsWith('custom-')) {
    return false;
  }
  if (sessionClickedUuids.has(uuid)) return false;
  sessionClickedUuids.add(uuid);
  try {
    await callDirectory('click', { uuid });
    return true;
  } catch {
    return false;
  }
}

export async function voteForStation(
  uuid: string
): Promise<{ ok: boolean; message: string }> {
  if (!uuid || uuid.startsWith('personal-') || uuid.startsWith('custom-')) {
    return { ok: false, message: 'Cannot vote for local or personal stations.' };
  }
  const now = Date.now();
  const last = lastVoteAtByUuid.get(uuid) || 0;
  if (now - last < 10 * 60 * 1000) {
    return { ok: false, message: 'You can vote for this station again in a few minutes.' };
  }
  try {
    await callDirectory('vote', { uuid });
    lastVoteAtByUuid.set(uuid, now);
    return { ok: true, message: 'Vote counted in Radio Browser.' };
  } catch {
    return { ok: false, message: 'Could not submit vote right now.' };
  }
}

export async function probeCustomStreamUrl(rawUrl: string): Promise<{
  ok: boolean;
  resolvedUrl: string;
  contentType: string;
  hls: boolean;
  error?: string;
}> {
  let parsed: URL;
  try {
    parsed = new URL(rawUrl.trim());
  } catch {
    return { ok: false, resolvedUrl: rawUrl, contentType: '', hls: false, error: 'Invalid URL' };
  }
  if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
    return { ok: false, resolvedUrl: rawUrl, contentType: '', hls: false, error: 'Only http:// and https:// URLs are supported' };
  }

  try {
    const res = await fetch(`/api/radio-browser?action=probe&url=${encodeURIComponent(parsed.toString())}`);
    const data = await res.json();
    if (!res.ok || !data.ok) {
      return {
        ok: false,
        resolvedUrl: parsed.toString(),
        contentType: data.contentType || '',
        hls: false,
        error: data.error || 'Stream probe failed',
      };
    }

    let resolvedUrl = data.resolvedUrl || parsed.toString();
    if (data.playlistBody) {
      const extracted = extractStreamUrlsFromPlaylist(data.playlistBody, resolvedUrl, data.contentType);
      if (extracted.length > 0) {
        resolvedUrl = extracted[0];
      }
    }
    const hls = /\.m3u8(\?|$)/i.test(resolvedUrl) || /mpegurl/i.test(data.contentType || '');
    return {
      ok: true,
      resolvedUrl,
      contentType: data.contentType || '',
      hls,
    };
  } catch (err) {
    return {
      ok: false,
      resolvedUrl: parsed.toString(),
      contentType: '',
      hls: false,
      error: (err as Error).message || 'Probe failed',
    };
  }
}

