/**
 * Pure playlist parser for .m3u, .m3u8, .pls, and .asx radio playlists.
 */

export type PlaylistFormat = 'm3u' | 'pls' | 'asx' | 'unknown';

export function detectPlaylistFormat(url: string, contentType?: string | null, body?: string): PlaylistFormat {
  const lowerUrl = url.toLowerCase().split('?')[0];
  const ct = (contentType || '').toLowerCase();

  if (lowerUrl.endsWith('.pls') || ct.includes('scpls')) return 'pls';
  if (lowerUrl.endsWith('.asx') || lowerUrl.endsWith('.wax') || ct.includes('ms-asf') || ct.includes('asx')) return 'asx';
  if (lowerUrl.endsWith('.m3u') || ct.includes('mpegurl') || ct.includes('m3u')) return 'm3u';

  if (body) {
    const trimmed = body.trim().toLowerCase();
    if (trimmed.startsWith('[playlist]')) return 'pls';
    if (trimmed.includes('<asx')) return 'asx';
    if (trimmed.startsWith('#extm3u') || /^https?:\/\//m.test(trimmed)) return 'm3u';
  }
  return 'unknown';
}

export function parseM3uPlaylist(body: string): string[] {
  const urls: string[] = [];
  for (const rawLine of body.split(/\r?\n/)) {
    const line = rawLine.trim();
    if (!line || line.startsWith('#')) continue;
    if (/^https?:\/\//i.test(line)) {
      urls.push(line);
    }
  }
  return urls;
}

export function parsePlsPlaylist(body: string): string[] {
  const entries: { index: number; url: string }[] = [];
  for (const rawLine of body.split(/\r?\n/)) {
    const line = rawLine.trim();
    const match = /^File(\d+)\s*=\s*(.+)$/i.exec(line);
    if (match) {
      const idx = parseInt(match[1], 10);
      const url = match[2].trim();
      if (/^https?:\/\//i.test(url)) {
        entries.push({ index: idx, url });
      }
    }
  }
  entries.sort((a, b) => a.index - b.index);
  return entries.map((e) => e.url);
}

export function parseAsxPlaylist(body: string): string[] {
  const urls: string[] = [];
  const regex = /<ref\b[^>]*\bhref\s*=\s*["']([^"']+)["'][^>]*>/gi;
  let match: RegExpExecArray | null;
  while ((match = regex.exec(body)) !== null) {
    const url = match[1].trim();
    if (/^https?:\/\//i.test(url)) {
      urls.push(url);
    }
  }
  return urls;
}

export function extractStreamUrlsFromPlaylist(
  body: string,
  url: string,
  contentType?: string | null
): string[] {
  const fmt = detectPlaylistFormat(url, contentType, body);
  if (fmt === 'pls') return parsePlsPlaylist(body);
  if (fmt === 'asx') return parseAsxPlaylist(body);
  if (fmt === 'm3u') return parseM3uPlaylist(body);
  return [];
}

