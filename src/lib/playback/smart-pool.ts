import { TrackInfo } from '@/types/playback';
import { getSavedPlaylists } from '@/lib/playlist-storage';
import { getListeningHistory } from '@/lib/playback/listening-history';
import { filterCandidates, normalizeCoreTitle } from '@/lib/playback/autoplay';
import type { SmartPickCandidate } from '@/lib/smartPicks';

export function buildLocalSmartCandidates(): SmartPickCandidate[] {
  const playlists = getSavedPlaylists();
  const history = getListeningHistory();

  const likedIds = new Set<string>();
  const playlistIds = new Set<string>();
  const map = new Map<string, SmartPickCandidate>();

  for (const pl of playlists) {
    const isLikedPl = pl.id === 'liked-songs';
    for (const t of pl.tracks || []) {
      if (!t?.id) continue;
      if (isLikedPl) likedIds.add(t.id);
      else playlistIds.add(t.id);

      if (!map.has(t.id)) {
        map.set(t.id, {
          track: {
            id: t.id,
            title: t.title,
            artist: t.artist || 'Unknown Artist',
            artworkUrl: t.thumbnail,
            duration: typeof t.duration === 'number' ? t.duration : 0,
            source: 'youtube',
          },
          isLiked: isLikedPl,
          inPlaylist: !isLikedPl,
          isNewSuggestion: false,
        });
      } else {
        const entry = map.get(t.id)!;
        if (isLikedPl) entry.isLiked = true;
        else entry.inPlaylist = true;
      }
    }
  }

  for (const rec of Object.values(history.tracks)) {
    if (!rec?.id) continue;
    if (!map.has(rec.id)) {
      map.set(rec.id, {
        track: {
          id: rec.id,
          title: rec.title,
          artist: rec.artist || 'Unknown Artist',
          artworkUrl: rec.artworkUrl,
          duration: rec.duration || 0,
          source: rec.source || 'youtube',
          sourceUrl: rec.sourceUrl,
        },
        isLiked: likedIds.has(rec.id),
        inPlaylist: playlistIds.has(rec.id),
        isNewSuggestion: false,
      });
    }
  }

  return Array.from(map.values());
}

export async function fetchNewSuggestionCandidates(
  seedTrack: TrackInfo,
  recentTrackIds: Set<string>,
  recentArtists: string[]
): Promise<SmartPickCandidate[]> {
  if (typeof fetch === 'undefined' || !seedTrack?.title) return [];
  try {
    const excludeTitles = new Set<string>();
    const seedCore2 = normalizeCoreTitle(seedTrack.title, seedTrack.artist);
    if (seedCore2) excludeTitles.add(seedCore2);

    // 1. Primary: YouTube Radio Mix (RD<videoId>) for sonically similar songs
    if (seedTrack.id && /^[a-zA-Z0-9_-]{6,15}$/.test(seedTrack.id)) {
      const radioRes = await fetch(`/api/autoplay/similar?videoId=${encodeURIComponent(seedTrack.id)}`);
      if (radioRes.ok) {
        const radioData = await radioRes.json();
        const radioItems: Array<{ id?: string; title?: string; channel?: string; durationSec?: number; thumbnail?: string }> =
          radioData.results || [];
        const mappedRadio = radioItems
          .filter((x) => Boolean(x.id && x.title))
          .map((x) => ({
            id: x.id!,
            title: x.title!,
            artist: x.channel || 'YouTube Artist',
            artworkUrl: x.thumbnail,
            duration: x.durationSec || 210,
          }));
        const filteredRadio = filterCandidates(mappedRadio, recentTrackIds, recentArtists, excludeTitles);
        if (filteredRadio.length > 0) {
          return filteredRadio.slice(0, 8).map((c) => ({
            track: {
              id: c.id,
              title: c.title,
              artist: c.artist,
              artworkUrl: c.artworkUrl,
              duration: c.duration || 210,
              source: 'youtube',
            },
            isLiked: false,
            inPlaylist: false,
            isNewSuggestion: true,
          }));
        }
      }
    }

    const cleanArtist =
      seedTrack.artist && !/^unknown/i.test(seedTrack.artist.trim())
        ? seedTrack.artist.replace(/\s*-\s*topic$/i, '').trim()
        : '';
    const q = cleanArtist
      ? `artists similar to ${cleanArtist} songs`
      : `chill music mix audio`;
    const res = await fetch(`/api/youtube/search?q=${encodeURIComponent(q)}&mode=smart`);
    if (!res.ok) return [];
    const data = await res.json();
    const items = Array.isArray(data?.results) ? data.results : Array.isArray(data) ? data : [];
    const mapped = items.map((item: {
      videoId?: string;
      id?: string;
      title?: string;
      artist?: string;
      author?: string;
      thumbnail?: string;
      artworkUrl?: string;
      durationSec?: number;
      duration?: number;
    }) => ({
      id: item.videoId || item.id || '',
      title: item.title || '',
      artist: item.artist || item.author || 'Unknown Artist',
      artworkUrl: item.thumbnail || item.artworkUrl,
      duration: item.durationSec || item.duration || 210,
    })).filter((x: { id: string }) => Boolean(x.id));

    const filtered = filterCandidates(mapped, recentTrackIds, recentArtists, excludeTitles);
    return filtered.slice(0, 6).map((c) => ({
      track: {
        id: c.id,
        title: c.title,
        artist: c.artist,
        artworkUrl: c.artworkUrl,
        duration: c.duration || 210,
        source: 'youtube',
      },
      isLiked: false,
      inPlaylist: false,
      isNewSuggestion: true,
    }));
  } catch {
    return [];
  }
}

