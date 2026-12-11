/**
 * Autoplay Engine for MyuJiku
 * Recommends and prefetches similar tracks when queue or current track ends.
 *
 * Candidate Hierarchy:
 * 1. YouTube Mix / Radio for current track
 * 2. Search query "<artist> <title> similar songs" or top songs
 * 3. Last.fm track.getSimilar (server-side if LASTFM_API_KEY is configured)
 * 4. Fallback shuffle from user's Liked Songs
 *
 * Strict Filters:
 * - Music only (duration 90s to 600s / 1.5 to 10 min)
 * - Excludes live recordings, hour-long mixes, full albums, podcasts, tutorials
 * - Deduplication against last 50 played tracks
 * - Maximum 2 tracks in a row by the same artist
 */

import type { TrackInfo } from '@/types/playback';

export interface AutoplayCandidate {
  id: string;
  title: string;
  artist: string;
  album?: string;
  duration?: number;
  thumbnail?: string;
  artworkUrl?: string;
  source?: string;
  sourceUrl?: string;
}

export interface AutoplayResult {
  track: TrackInfo;
  reason: string;
}

const EXCLUDED_TITLE_PATTERNS = [
  /\b(live(\s+at|\s+in|\s+performance)?)\b/i,
  /\b(full\s+album)\b/i,
  /\b(10\s*hours?|1\s*hour|2\s*hours?|3\s*hours?)\b/i,
  /\b(compilation|continuous\s*mix|megamix|mashup)\b/i,
  /\b(podcast|episode|interview|tutorial|reaction)\b/i,
  /\b(official\s+teaser|trailer)\b/i,
];

/**
 * Checks whether a candidate track passes duration constraints (1.5 to 10 minutes)
 */
export function isDurationValid(durationSec?: number): boolean {
  if (!durationSec || isNaN(durationSec)) return true; // Accept if duration is not yet resolved
  return durationSec >= 90 && durationSec <= 600;
}

/**
 * Checks whether a track title matches excluded upload patterns (mixes, live, podcasts)
 */
export function isExcludedTitle(title: string): boolean {
  return EXCLUDED_TITLE_PATTERNS.some((pattern) => pattern.test(title));
}

/**
 * Normalizes artist name for comparison
 */
export function normalizeArtist(artist: string): string {
  return artist
    .toLowerCase()
    .replace(/\s*-\s*topic$/i, '')
    .replace(/\s*(vevo|official)$/i, '')
    .replace(/[^a-z0-9]/g, '')
    .trim();
}

/**
 * Normalizes a track title into its core song name so re-uploads of the
 * exact same song across different YouTube channels are detected as duplicates.
 */
export function normalizeCoreTitle(title: string, artist?: string): string {
  let t = (title || '').toLowerCase();
  // Remove common YouTube upload suffixes/tags
  t = t
    .replace(/\([^)]*(official|audio|video|lyric|lyrics|visualizer|hd|4k|hq|mv|music video|explicit|clean|topic)[^)]*\)/gi, ' ')
    .replace(/\[[^\]]*(official|audio|video|lyric|lyrics|visualizer|hd|4k|hq|mv|music video|explicit|clean|topic)[^\]]*\]/gi, ' ')
    .replace(/\b(ft\.?|feat\.?|featuring)\b.*$/i, ' ')
    .replace(/\b(official\s+(music\s+)?(video|audio)|lyric\s+video|lyrics|visualizer|provided\s+to\s+youtube)\b/gi, ' ');

  // If formatted as "Artist - Song Title", strip leading artist prefix when known or clearly separated
  if (t.includes(' - ')) {
    const parts = t.split(' - ');
    if (parts.length >= 2) {
      const left = parts[0].replace(/[^a-z0-9]/g, '');
      const artNorm = artist ? normalizeArtist(artist) : '';
      if (!artNorm || left.includes(artNorm) || artNorm.includes(left) || parts[0].trim().length <= 28) {
        t = parts.slice(1).join(' ');
      }
    }
  }

  return t.replace(/[^a-z0-9\s]/g, ' ').replace(/\s+/g, ' ').trim();
}

/**
 * Filters and deduplicates raw candidates according to autoplay rules
 */
export function filterCandidates(
  candidates: AutoplayCandidate[],
  historyTrackIds: Set<string>,
  recentArtists: string[],
  excludeTitles: Set<string> = new Set()
): AutoplayCandidate[] {
  const filtered: AutoplayCandidate[] = [];
  const seenCoreTitles = new Set<string>(excludeTitles);

  // Count occurrences of the most recent artist
  const lastArtist = recentArtists.length > 0 ? normalizeArtist(recentArtists[recentArtists.length - 1]) : '';
  let consecutiveSameArtistCount = 0;
  for (let i = recentArtists.length - 1; i >= 0; i--) {
    if (normalizeArtist(recentArtists[i]) === lastArtist) {
      consecutiveSameArtistCount++;
    } else {
      break;
    }
  }

  for (const item of candidates) {
    if (!item.id || !item.title) continue;

    // 1. History filter (last 50 tracks)
    if (historyTrackIds.has(item.id)) continue;

    // 2. Duration filter (90s - 600s)
    if (!isDurationValid(item.duration)) continue;

    // 3. Excluded title filter
    if (isExcludedTitle(item.title)) continue;

    // 4. Deduplicate by core song title (prevents playing same song from another channel)
    const coreTitle = normalizeCoreTitle(item.title, item.artist);
    if (coreTitle && seenCoreTitles.has(coreTitle)) continue;

    // 5. Consecutive artist check (no more than 2 in a row by same artist)
    const norm = normalizeArtist(item.artist || '');
    if (norm && norm === lastArtist && consecutiveSameArtistCount >= 2) {
      continue;
    }

    if (coreTitle) seenCoreTitles.add(coreTitle);
    filtered.push(item);
  }

  return filtered;
}

/**
 * Fallback candidate resolver from Liked Songs
 */
export function getLikedSongsFallback(
  historyTrackIds: Set<string>,
  recentArtists: string[]
): AutoplayResult | null {
  if (typeof window === 'undefined') return null;

  try {
    const raw = localStorage.getItem('myujiku_liked_songs') || localStorage.getItem('chillcast_liked_songs');
    if (!raw) return null;
    const liked: TrackInfo[] = JSON.parse(raw);
    if (!Array.isArray(liked) || liked.length === 0) return null;

    const available = filterCandidates(
      liked.map((t) => ({
        id: t.id,
        title: t.title,
        artist: t.artist,
        album: t.album,
        duration: t.duration,
        thumbnail: t.artworkUrl,
        artworkUrl: t.artworkUrl,
      })),
      historyTrackIds,
      recentArtists
    );

    if (available.length > 0) {
      const pick = available[Math.floor(Math.random() * available.length)];
      return {
        track: {
          id: pick.id,
          title: pick.title,
          artist: pick.artist,
          album: pick.album || 'Liked Songs',
          duration: pick.duration || 180,
          source: 'youtube',
          sourceUrl: `https://www.youtube.com/watch?v=${pick.id}`,
          artworkUrl: pick.artworkUrl || pick.thumbnail || `https://i.ytimg.com/vi/${pick.id}/hqdefault.jpg`,
        },
        reason: 'From your Liked Songs',
      };
    }
  } catch (err) {
    console.warn('[Autoplay] Liked songs fallback error:', err);
  }
  return null;
}

/**
 * Resolves the next autoplay track for the current track
 */
export async function resolveNextAutoplayTrack(
  currentTrack: TrackInfo,
  historyTrackIds: Set<string>,
  recentArtists: string[],
  isInRoom = false
): Promise<AutoplayResult | null> {
  // Autoplay is strictly disabled in Listen Together rooms
  if (isInRoom) return null;

  // 1. Try YouTube Search for genuinely different similar songs (never "<artist> <title>" which returns re-uploads)
  const cleanArtist =
    currentTrack.artist && !/^unknown/i.test(currentTrack.artist.trim())
      ? currentTrack.artist.replace(/\s*-\s*topic$/i, '').trim()
      : '';
  const currentCoreTitle = normalizeCoreTitle(currentTrack.title, cleanArtist);
  const excludeTitles = new Set<string>();
  if (currentCoreTitle) excludeTitles.add(currentCoreTitle);

  // 1. Primary: YouTube Music Radio Mix (RD<videoId>) for genuinely audio-similar songs
  if (currentTrack.id && /^[a-zA-Z0-9_-]{6,15}$/.test(currentTrack.id)) {
    try {
      const radioRes = await fetch(`/api/autoplay/similar?videoId=${encodeURIComponent(currentTrack.id)}`);
      if (radioRes.ok) {
        const radioData = await radioRes.json();
        const radioItems: { id: string; title: string; channel: string; durationSec?: number; thumbnail?: string }[] =
          radioData.results || [];
        const radioCands: AutoplayCandidate[] = radioItems.map((r) => ({
          id: r.id,
          title: r.title,
          artist: r.channel,
          duration: r.durationSec || 210,
          thumbnail: r.thumbnail,
          artworkUrl: r.thumbnail,
        }));
        const validRadio = filterCandidates(radioCands, historyTrackIds, recentArtists, excludeTitles);
        if (validRadio.length > 0) {
          const selected = validRadio[Math.floor(Math.random() * Math.min(4, validRadio.length))];
          return {
            track: {
              id: selected.id,
              title: selected.title,
              artist: selected.artist,
              album: 'Similar Radio',
              duration: selected.duration || 210,
              source: 'youtube',
              sourceUrl: `https://www.youtube.com/watch?v=${selected.id}`,
              artworkUrl: selected.artworkUrl || selected.thumbnail || `https://i.ytimg.com/vi/${selected.id}/hqdefault.jpg`,
            },
            reason: `Sounds like ${currentTrack.title}`,
          };
        }
      }
    } catch {
      // Fall through to secondary discovery
    }
  }

  const queries = cleanArtist
    ? [
        `${cleanArtist} hit songs audio`,
        `artists similar to ${cleanArtist} songs`,
      ]
    : [`chill music mix`];

  for (const query of queries) {
    try {
      const res = await fetch(`/api/youtube/search?q=${encodeURIComponent(query)}&mode=smart`);
      if (!res.ok) continue;
      const data = await res.json();
      const results: { id: string; title: string; channel: string; duration?: string; thumbnail?: string }[] = data.results || [];

      const candidates: AutoplayCandidate[] = results.map((r) => {
        let durSec = 180;
        if (r.duration) {
          const parts = r.duration.split(':').map(Number);
          if (parts.length === 2 && !parts.some(isNaN)) durSec = parts[0] * 60 + parts[1];
          if (parts.length === 3 && !parts.some(isNaN)) durSec = parts[0] * 3600 + parts[1] * 60 + parts[2];
        }
        return {
          id: r.id,
          title: r.title,
          artist: r.channel,
          duration: durSec,
          thumbnail: r.thumbnail,
          artworkUrl: r.thumbnail,
        };
      });

      const valid = filterCandidates(candidates, historyTrackIds, recentArtists, excludeTitles);
      if (valid.length > 0) {
        const selected = valid[Math.floor(Math.random() * Math.min(3, valid.length))];
        return {
          track: {
            id: selected.id,
            title: selected.title,
            artist: selected.artist,
            album: 'Autoplay Recommendation',
            duration: selected.duration || 180,
            source: 'youtube',
            sourceUrl: `https://www.youtube.com/watch?v=${selected.id}`,
            artworkUrl: selected.artworkUrl || selected.thumbnail || `https://i.ytimg.com/vi/${selected.id}/hqdefault.jpg`,
          },
          reason: `Similar to ${currentTrack.title}`,
        };
      }
    } catch (err) {
      console.warn('[Autoplay] Search candidate resolution notice:', err);
    }
  }

  // 2. Fallback to Liked Songs
  return getLikedSongsFallback(historyTrackIds, recentArtists);
}

export type AutoplaySourceMode = 'familiar' | 'mixed' | 'discover';

export async function resolveAutoplayQueue(
  currentTrack: TrackInfo,
  historyTrackIds: Set<string>,
  recentArtists: string[],
  isInRoom = false,
  sourceMode: AutoplaySourceMode = 'familiar',
  count = 3,
  excludeIds: Set<string> = new Set()
): Promise<AutoplayResult[]> {
  if (isInRoom) return [];

  const results: AutoplayResult[] = [];
  const usedIds = new Set<string>(excludeIds);
  usedIds.add(currentTrack.id);
  const usedTitles = new Set<string>();
  const seedCore = normalizeCoreTitle(currentTrack.title, currentTrack.artist);
  if (seedCore) usedTitles.add(seedCore);

  if (sourceMode === 'familiar' || sourceMode === 'mixed') {
    try {
      const [{ buildLocalSmartCandidates, fetchNewSuggestionCandidates }, { getListeningHistory }, { selectSmartPicks }] =
        await Promise.all([
          import('./smart-pool'),
          import('./listening-history'),
          import('@/lib/smartPicks'),
        ]);

      const localCands = buildLocalSmartCandidates();
      let allCands = localCands;
      if (sourceMode === 'mixed') {
        const extra = await fetchNewSuggestionCandidates(currentTrack, historyTrackIds, recentArtists);
        if (extra.length > 0) allCands = [...localCands, ...extra];
      }

      const history = getListeningHistory();
      const picks = selectSmartPicks({
        currentTrack,
        candidates: allCands,
        historyTracks: history.tracks,
        transitions: history.transitions,
        recentTrackIds: historyTrackIds,
        queueTrackIds: usedIds,
        sessionRemovedIds: excludeIds,
        recentArtists,
        includeNewPct: sourceMode === 'mixed' ? 30 : 0,
        count,
        seed: Date.now() & 0xfffffff,
      });

      for (const p of picks) {
        const core = normalizeCoreTitle(p.track.title, p.track.artist);
        if (!usedIds.has(p.track.id) && (!core || !usedTitles.has(core))) {
          usedIds.add(p.track.id);
          if (core) usedTitles.add(core);
          results.push({ track: p.track, reason: p.reason });
        }
      }
    } catch {
      // Fallback below
    }
  }

  // Top up remaining slots via YouTube Radio Mix (distinct audio-similar songs)
  if (results.length < count && currentTrack.id && /^[a-zA-Z0-9_-]{6,15}$/.test(currentTrack.id)) {
    try {
      const radioRes = await fetch(`/api/autoplay/similar?videoId=${encodeURIComponent(currentTrack.id)}`);
      if (radioRes.ok) {
        const radioData = await radioRes.json();
        const radioItems: { id: string; title: string; channel: string; durationSec?: number; thumbnail?: string }[] =
          radioData.results || [];
        const radioCands: AutoplayCandidate[] = radioItems.map((r) => ({
          id: r.id,
          title: r.title,
          artist: r.channel,
          duration: r.durationSec || 210,
          thumbnail: r.thumbnail,
          artworkUrl: r.thumbnail,
        }));
        const mergedHistory = new Set<string>([...historyTrackIds, ...usedIds]);
        const validRadio = filterCandidates(radioCands, mergedHistory, recentArtists, usedTitles);
        for (const item of validRadio) {
          if (results.length >= count) break;
          const core = normalizeCoreTitle(item.title, item.artist);
          if (!usedIds.has(item.id) && (!core || !usedTitles.has(core))) {
            usedIds.add(item.id);
            if (core) usedTitles.add(core);
            results.push({
              track: {
                id: item.id,
                title: item.title,
                artist: item.artist,
                album: 'Similar Radio',
                duration: item.duration || 210,
                source: 'youtube',
                sourceUrl: `https://www.youtube.com/watch?v=${item.id}`,
                artworkUrl: item.artworkUrl || item.thumbnail || `https://i.ytimg.com/vi/${item.id}/hqdefault.jpg`,
              },
              reason: `Sounds like ${currentTrack.title}`,
            });
          }
        }
      }
    } catch {}
  }

  // Final fallback if still short
  if (results.length < count) {
    const mergedHistory = new Set<string>([...historyTrackIds, ...usedIds]);
    const fallback = await resolveNextAutoplayTrack(currentTrack, mergedHistory, recentArtists, isInRoom);
    const core = fallback ? normalizeCoreTitle(fallback.track.title, fallback.track.artist) : '';
    if (fallback && !usedIds.has(fallback.track.id) && (!core || !usedTitles.has(core))) {
      usedIds.add(fallback.track.id);
      if (core) usedTitles.add(core);
      results.push(fallback);
    }
  }

  return results.slice(0, count);
}
