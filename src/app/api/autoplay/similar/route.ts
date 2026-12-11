import { NextRequest, NextResponse } from 'next/server';

export interface SimilarTrackItem {
  id: string;
  title: string;
  channel: string;
  duration: string;
  durationSec: number;
  thumbnail: string;
}

const radioCache = new Map<string, { items: SimilarTrackItem[]; expiresAt: number }>();
const CACHE_TTL_MS = 30 * 60 * 1000;

function parseDurationSec(durStr: string): number {
  const parts = durStr.split(':').map(Number);
  if (parts.some(isNaN)) return 0;
  if (parts.length === 2) return parts[0] * 60 + parts[1];
  if (parts.length === 3) return parts[0] * 3600 + parts[1] * 60 + parts[2];
  return 0;
}

const NON_MUSIC_RE =
  /\b(reaction|reacting|review|interview|podcast|unboxing|gameplay|walkthrough|tutorial|news|vlog|breakdown|trailer|teaser|episode|highlights|commentary|livestream|shorts|tiktok|meme|prank|comedy|parody|full\s*album|1\s*hour|2\s*hours?|10\s*hours?|jukebox|continuous\s*mix|megamix)\b/i;

export async function GET(req: NextRequest) {
  const { searchParams } = new URL(req.url);
  const videoId = (searchParams.get('videoId') || '').trim();

  if (!videoId || !/^[a-zA-Z0-9_-]{6,15}$/.test(videoId)) {
    return NextResponse.json({ results: [] });
  }

  const cached = radioCache.get(videoId);
  if (cached && cached.expiresAt > Date.now()) {
    return NextResponse.json({ results: cached.items, fromCache: true });
  }

  try {
    const res = await fetch('https://www.youtube.com/youtubei/v1/next', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'User-Agent':
          'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0.0.0 Safari/537.36',
      },
      body: JSON.stringify({
        context: {
          client: {
            clientName: 'WEB',
            clientVersion: '2.20240101.01.00',
            hl: 'en',
            gl: 'US',
          },
        },
        videoId,
        playlistId: `RD${videoId}`,
      }),
      cache: 'no-store',
      signal: AbortSignal.timeout(6500),
    });

    if (!res.ok) {
      return NextResponse.json({ results: [] });
    }

    const data = (await res.json()) as {
      contents?: {
        twoColumnWatchNextResults?: {
          playlist?: {
            playlist?: {
              contents?: Array<{
                playlistPanelVideoRenderer?: {
                  videoId?: string;
                  title?: { simpleText?: string; runs?: Array<{ text?: string }> };
                  shortBylineText?: { runs?: Array<{ text?: string }> };
                  longBylineText?: { runs?: Array<{ text?: string }> };
                  lengthText?: { simpleText?: string };
                  thumbnail?: { thumbnails?: Array<{ url?: string }> };
                };
              }>;
            };
          };
        };
      };
    };

    const rawContents =
      data.contents?.twoColumnWatchNextResults?.playlist?.playlist?.contents || [];

    const items: SimilarTrackItem[] = [];
    const seenIds = new Set<string>([videoId]);

    for (const entry of rawContents) {
      const v = entry.playlistPanelVideoRenderer;
      if (!v?.videoId || seenIds.has(v.videoId)) continue;
      seenIds.add(v.videoId);

      const title =
        v.title?.simpleText || v.title?.runs?.map((r) => r.text || '').join('') || '';
      if (!title || NON_MUSIC_RE.test(title)) continue;

      const channel =
        v.shortBylineText?.runs?.[0]?.text ||
        v.longBylineText?.runs?.[0]?.text ||
        'YouTube Artist';

      const duration = v.lengthText?.simpleText || '3:30';
      const durationSec = parseDurationSec(duration) || 210;
      if (durationSec < 60 || durationSec > 600) continue;

      const thumbs = v.thumbnail?.thumbnails;
      const thumbnail =
        (thumbs && thumbs.length > 0 ? thumbs[thumbs.length - 1]?.url : null) ||
        `https://i.ytimg.com/vi/${v.videoId}/hqdefault.jpg`;

      items.push({
        id: v.videoId,
        title,
        channel,
        duration,
        durationSec,
        thumbnail,
      });
    }

    if (items.length > 0) {
      radioCache.set(videoId, { items, expiresAt: Date.now() + CACHE_TTL_MS });
    }

    return NextResponse.json({ results: items, fromCache: false });
  } catch {
    return NextResponse.json({ results: [] });
  }
}

