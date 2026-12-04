import { parseLrc } from '@/lib/lyrics/parseLrc';

export interface LiveRadioLyricLine {
  time: number;
  text: string;
}

const NON_SONG_PATTERN =
  /\b(advert|commercial|promo|jingle|station id|ident|news|weather|traffic|podcast|talk show|live stream|radio stream|unknown)\b/i;

export function isMetadataLyricsEligible(title?: string | null, artist?: string | null): boolean {
  const cleanTitle = (title || '').trim();
  if (cleanTitle.length < 2) return false;
  if (NON_SONG_PATTERN.test(cleanTitle)) return false;
  if (artist && NON_SONG_PATTERN.test(artist.trim())) return false;
  return true;
}

export async function lookupLiveRadioLyrics(
  title: string,
  artist?: string
): Promise<{
  lines: LiveRadioLyricLine[];
  synced: boolean;
  plainText: string | null;
} | null> {
  if (!isMetadataLyricsEligible(title, artist)) return null;
  try {
    const sp = new URLSearchParams({ title: title.trim() });
    if (artist?.trim()) sp.set('artist', artist.trim());
    const res = await fetch(`/api/lyrics?${sp.toString()}`);
    if (!res.ok) return null;
    const data = await res.json();
    if (data.syncedLyrics) {
      const parsed = parseLrc(data.syncedLyrics);
      if (parsed.length > 0) {
        return {
          lines: parsed.map((l) => ({ time: l.time, text: l.text })),
          synced: true,
          plainText: data.plainLyrics || null,
        };
      }
    }
    if (data.plainLyrics) {
      const rawLines = String(data.plainLyrics)
        .split(/\r?\n/)
        .map((l) => l.trim())
        .filter(Boolean);
      const lines: LiveRadioLyricLine[] = rawLines.map((text, idx) => ({
        time: idx * 3.5,
        text,
      }));
      return { lines, synced: false, plainText: data.plainLyrics };
    }
    return null;
  } catch {
    return null;
  }
}
