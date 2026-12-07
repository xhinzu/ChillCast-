import { NextRequest, NextResponse } from 'next/server';
import dns from 'node:dns/promises';
import net from 'node:net';
import {
  BUILTIN_MIRRORS,
  RADIO_BROWSER_USER_AGENT,
  buildRadioBrowserPath,
  fetchWithMirrorFailover,
} from '@/lib/radio/directory';

// In-memory rate limit (per IP, 120 req/min) & response cache
const ipRequests = new Map<string, { count: number; resetAt: number }>();
const serverCache = new Map<string, { data: unknown; expiresAt: number }>();
let discoveredMirrors: { urls: string[]; expiresAt: number } | null = null;

function checkRateLimit(ip: string): boolean {
  const now = Date.now();
  const entry = ipRequests.get(ip);
  if (!entry || now > entry.resetAt) {
    ipRequests.set(ip, { count: 1, resetAt: now + 60_000 });
    return true;
  }
  if (entry.count >= 120) return false;
  entry.count += 1;
  return true;
}

async function getRadioBrowserMirrors(): Promise<string[]> {
  if (discoveredMirrors && Date.now() < discoveredMirrors.expiresAt) {
    return discoveredMirrors.urls;
  }
  try {
    const ips = await dns.resolve4('all.api.radio-browser.info');
    const hosts = await Promise.all(
      ips.slice(0, 6).map(async (ip) => {
        try {
          const names = await dns.reverse(ip);
          return names[0] ? `https://${names[0]}` : null;
        } catch {
          return null;
        }
      })
    );
    const valid = hosts.filter((h): h is string => Boolean(h));
    if (valid.length > 0) {
      discoveredMirrors = { urls: valid, expiresAt: Date.now() + 30 * 60_000 };
      return valid;
    }
  } catch {
    // Fall back to built-in mirrors
  }
  return BUILTIN_MIRRORS;
}

function isBlockedPrivateIp(ip: string): boolean {
  if (!net.isIP(ip)) return true;
  const parts = ip.split('.').map(Number);
  if (parts.length === 4) {
    if (parts[0] === 127) return true; // loopback
    if (parts[0] === 10) return true; // 10/8
    if (parts[0] === 172 && parts[1] >= 16 && parts[1] <= 31) return true; // 172.16/12
    if (parts[0] === 192 && parts[1] === 168) return true; // 192.168/16
    if (parts[0] === 169 && parts[1] === 254) return true; // link-local
    if (parts[0] === 0) return true;
    return false;
  }
  const lower = ip.toLowerCase();
  if (lower === '::1' || lower.startsWith('fc') || lower.startsWith('fd') || lower.startsWith('fe80')) {
    return true;
  }
  return false;
}

async function probeExternalStreamUrl(rawUrl: string) {
  let parsed: URL;
  try {
    parsed = new URL(rawUrl);
  } catch {
    return NextResponse.json({ ok: false, error: 'Invalid URL' }, { status: 400 });
  }
  if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
    return NextResponse.json({ ok: false, error: 'Only http/https allowed' }, { status: 400 });
  }

  // SSRF DNS check
  try {
    const resolved = await dns.lookup(parsed.hostname, { all: true });
    if (resolved.length === 0 || resolved.some((r) => isBlockedPrivateIp(r.address))) {
      return NextResponse.json({ ok: false, error: 'Blocked internal address' }, { status: 403 });
    }
  } catch {
    return NextResponse.json({ ok: false, error: 'DNS lookup failed' }, { status: 400 });
  }

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 6000);
  try {
    let res = await fetch(parsed.toString(), {
      method: 'HEAD',
      headers: { 'User-Agent': RADIO_BROWSER_USER_AGENT },
      redirect: 'follow',
      signal: controller.signal,
    });
    if (res.status === 405 || res.status === 501) {
      res = await fetch(parsed.toString(), {
        method: 'GET',
        headers: { 'User-Agent': RADIO_BROWSER_USER_AGENT, Range: 'bytes=0-4095' },
        redirect: 'follow',
        signal: controller.signal,
      });
    }
    const contentType = res.headers.get('content-type') || '';
    const resolvedUrl = res.url || parsed.toString();
    const isPlaylist =
      /\.(m3u|pls|asx)(\?|$)/i.test(resolvedUrl) ||
      /(mpegurl|scpls|asx|ms-asf)/i.test(contentType);

    let playlistBody = '';
    if (isPlaylist) {
      const getRes = await fetch(resolvedUrl, {
        method: 'GET',
        headers: { 'User-Agent': RADIO_BROWSER_USER_AGENT },
        signal: controller.signal,
      });
      playlistBody = (await getRes.text()).slice(0, 16_384);
    }
    clearTimeout(timer);
    return NextResponse.json({ ok: res.ok, resolvedUrl, contentType, playlistBody });
  } catch (err) {
    clearTimeout(timer);
    return NextResponse.json(
      { ok: false, error: (err as Error).message || 'Probe failed' },
      { status: 502 }
    );
  }
}

export async function GET(req: NextRequest) {
  const ip = req.headers.get('x-forwarded-for')?.split(',')[0]?.trim() || 'local';
  if (!checkRateLimit(ip)) {
    return NextResponse.json({ error: 'Rate limit exceeded' }, { status: 429 });
  }

  const sp = req.nextUrl.searchParams;
  const action = sp.get('action') || 'popular';

  if (action === 'probe') {
    const target = sp.get('url') || '';
    return probeExternalStreamUrl(target);
  }

  const params: Record<string, string | undefined> = {};
  sp.forEach((v, k) => {
    if (k !== 'action') params[k] = v;
  });

  const apiPath = buildRadioBrowserPath(action, params);
  const isMutation = action === 'click' || action === 'vote';

  if (!isMutation) {
    const hit = serverCache.get(apiPath);
    if (hit && Date.now() < hit.expiresAt) {
      return NextResponse.json(hit.data);
    }
  }

  try {
    const mirrors = await getRadioBrowserMirrors();
    const data = await fetchWithMirrorFailover<unknown>(apiPath, {
      mirrors,
      timeoutMs: 6000,
      method: isMutation ? 'POST' : 'GET',
    });

    if (!isMutation) {
      const ttlMs =
        action === 'countries' || action === 'states' || action === 'tags'
          ? 7 * 24 * 60 * 60 * 1000
          : action === 'country' || action === 'state' || action === 'geo'
          ? 24 * 60 * 60 * 1000
          : 10 * 60 * 1000;
      serverCache.set(apiPath, { data, expiresAt: Date.now() + ttlMs });
    }

    return NextResponse.json(data);
  } catch (err) {
    return NextResponse.json(
      { error: (err as Error).message || 'Radio Browser unavailable' },
      { status: 502 }
    );
  }
}

