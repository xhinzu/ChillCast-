import type { SyncedLyricLine } from './providers/types';
import type { CollageSceneCategory, CollageStyleSettings } from './settings';
function hexToRgbLocal(hex: string): [number, number, number] {
  const clean = hex.replace('#', '');
  if (clean.length !== 6) return [236, 238, 240];
  return [
    parseInt(clean.slice(0, 2), 16),
    parseInt(clean.slice(2, 4), 16),
    parseInt(clean.slice(4, 6), 16),
  ];
}

function relativeLuminanceLocal(hex: string): number {
  const [r8, g8, b8] = hexToRgbLocal(hex);
  const toLin = (c: number) => {
    const s = c / 255;
    return s <= 0.03928 ? s / 12.92 : Math.pow((s + 0.055) / 1.055, 2.4);
  };
  return 0.2126 * toLin(r8) + 0.7152 * toLin(g8) + 0.0722 * toLin(b8);
}

function contrastRatio(hexA: string, hexB: string): number {
  const l1 = relativeLuminanceLocal(hexA);
  const l2 = relativeLuminanceLocal(hexB);
  const lighter = Math.max(l1, l2);
  const darker = Math.min(l1, l2);
  return (lighter + 0.05) / (darker + 0.05);
}
import type { FlashBudget } from './visuals/effects/FlashBudget';

export type CollageTransitionType =
  | 'hard'
  | 'glitch'
  | 'flash'
  | 'zoom_punch'
  | 'whip_pan'
  | 'vhs_roll';

export type CollageFontKind =
  | 'grotesk'
  | 'condensed'
  | 'serif'
  | 'pixel'
  | 'handwritten'
  | 'mono'
  | 'wide';

export type CollagePolarity = 'light' | 'dark';

export interface CollageSceneTemplate {
  id: string;
  name: string;
  category: CollageSceneCategory;
  tags: string[];
  polarity: 'light' | 'dark' | 'both';
  fontKind: CollageFontKind;
  pack: 'A' | 'B' | 'C';
}

export const COLLAGE_SCENE_CATALOG: CollageSceneTemplate[] = [
  { id: 'confetti_fall', name: 'Confetti Fall', category: 'kinetic', tags: ['fall', 'drop', 'confetti', 'party', 'rain'], polarity: 'both', fontKind: 'grotesk', pack: 'A' },
  { id: 'tiled_pattern', name: 'Tiled Pattern', category: 'retro', tags: ['pattern', 'grid', 'echo', 'mind', 'wall'], polarity: 'dark', fontKind: 'mono', pack: 'B' },
  { id: 'cloud_sky', name: 'Cloud Sky', category: 'nature', tags: ['sky', 'cloud', 'heaven', 'fly', 'air', 'high'], polarity: 'light', fontKind: 'wide', pack: 'C' },
  { id: 'retro_crt', name: 'Retro CRT', category: 'retro', tags: ['game', 'start', 'play', 'screen', 'tv', '2006'], polarity: 'light', fontKind: 'pixel', pack: 'B' },
  { id: 'web_checker', name: 'Web Checker', category: 'retro', tags: ['web', 'online', 'link', 'net', 'http', 'site'], polarity: 'light', fontKind: 'grotesk', pack: 'B' },
  { id: 'clock_room', name: 'Clock Room', category: 'nature', tags: ['time', 'clock', 'hour', 'wait', 'second', 'minute', 'day'], polarity: 'dark', fontKind: 'serif', pack: 'C' },
  { id: 'halftone_poster', name: 'Halftone Poster', category: 'pop', tags: ['loud', 'tonight', 'big', 'boom', 'shout', 'see'], polarity: 'light', fontKind: 'condensed', pack: 'A' },
  { id: 'floral_paper', name: 'Floral Paper', category: 'nature', tags: ['flower', 'love', 'rose', 'bloom', 'heart', 'petal'], polarity: 'dark', fontKind: 'serif', pack: 'C' },
  { id: 'comet_trail', name: 'Comet Trail', category: 'cosmic', tags: ['star', 'night', 'comet', 'space', 'shine', 'shoot'], polarity: 'dark', fontKind: 'serif', pack: 'C' },
  { id: 'pixel_tiles_runner', name: 'Pixel Tiles Runner', category: 'nature', tags: ['walk', 'run', 'road', 'mile', 'step', 'go', 'thousand'], polarity: 'light', fontKind: 'serif', pack: 'C' },
  { id: 'stamp_speed', name: 'Stamp Speed', category: 'kinetic', tags: ['fast', 'rush', 'speed', 'hit', 'now', 'pass'], polarity: 'light', fontKind: 'condensed', pack: 'A' },
  { id: 'torn_arc', name: 'Torn Arc', category: 'editorial', tags: ['break', 'tear', 'arc', 'curve', 'cut', 'rip'], polarity: 'light', fontKind: 'grotesk', pack: 'B' },
  { id: 'repeat_stack', name: 'Repeat Stack', category: 'editorial', tags: ['repeat', 'again', 'always', 'never', 'more', 'just'], polarity: 'dark', fontKind: 'condensed', pack: 'B' },
  { id: 'film_strip', name: 'Film Strip', category: 'retro', tags: ['movie', 'scene', 'frame', 'reel', 'flash', 'camera'], polarity: 'dark', fontKind: 'mono', pack: 'B' },
  { id: 'number_spin', name: 'Number Spin', category: 'pop', tags: ['one', 'two', 'three', 'four', 'five', 'ten', 'hundred', 'thousand', 'million', 'year', 'number'], polarity: 'light', fontKind: 'wide', pack: 'A' },
  { id: 'star_field', name: 'Star Field', category: 'cosmic', tags: ['moon', 'dream', 'galaxy', 'light', 'glow', 'wonder'], polarity: 'dark', fontKind: 'serif', pack: 'C' },
  { id: 'sunburst_extrude', name: 'Sunburst Extrude', category: 'pop', tags: ['sun', 'day', 'bright', 'gold', 'morning', 'tonight'], polarity: 'light', fontKind: 'condensed', pack: 'A' },
  { id: 'title_scramble', name: 'Title Scramble', category: 'pop', tags: ['title', 'intro', 'hello'], polarity: 'light', fontKind: 'grotesk', pack: 'A' },
  { id: 'outro_fade', name: 'Outro Fade', category: 'pop', tags: ['end', 'bye', 'fade', 'outro'], polarity: 'light', fontKind: 'serif', pack: 'A' },
  { id: 'notebook', name: 'Notebook', category: 'editorial', tags: ['write', 'note', 'letter', 'page', 'story', 'know'], polarity: 'light', fontKind: 'handwritten', pack: 'B' },
  { id: 'neon_sign', name: 'Neon Sign', category: 'cosmic', tags: ['neon', 'club', 'sign', 'city', 'burn', 'fire'], polarity: 'dark', fontKind: 'wide', pack: 'C' },
  { id: 'ransom_cutout', name: 'Ransom Cutout', category: 'pop', tags: ['secret', 'word', 'say', 'tell', 'name', 'hold'], polarity: 'dark', fontKind: 'condensed', pack: 'A' },
];

export interface CollageWord {
  text: string;
  start: number;
  end: number;
}

export interface CollagePhrase {
  index: number;
  lineIndex: number;
  text: string;
  words: CollageWord[];
  startTime: number;
  endTime: number;
  duration: number;
  variant: 'quick' | 'normal' | 'long';
}

export interface CollagePalette {
  bg: string;
  fg: string;
  accent: string;
  accent2: string;
}

export interface CollageSceneCue {
  id: string;
  phrase: CollagePhrase;
  templateId: string;
  category: CollageSceneCategory;
  pack: 'A' | 'B' | 'C';
  polarity: CollagePolarity;
  fontKind: CollageFontKind;
  palette: CollagePalette;
  matchedTag: string | null;
  transition: CollageTransitionType;
  seed: number;
  fullLineText: string;
}

export interface CollageSceneRenderProps {
  phrase: string;
  words: CollageWord[];
  progress: number; // 0..1
  duration: number;
  seed: number;
  palette: CollagePalette;
  tags: string[];
  intensity: CollageStyleSettings['intensity'];
  quality: 'auto' | 'low' | 'high';
  variant: CollagePhrase['variant'];
  fontFamily: string;
  textSizePct: number;
  artworkUrl?: string;
  coverArtInScenes: boolean;
}

function hashSeed(input: string | number): number {
  const s = String(input);
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

function mulberry32(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function lemmatizeCollageWord(raw: string): string {
  const clean = raw.toLowerCase().replace(/[^a-z0-9]/g, '');
  if (!clean) return '';
  if (clean.length > 4 && clean.endsWith('ing')) return clean.slice(0, -3);
  if (clean.length > 3 && clean.endsWith('ed')) return clean.slice(0, -2);
  if (clean.length > 3 && clean.endsWith('es')) return clean.slice(0, -2);
  if (clean.length > 3 && clean.endsWith('s')) return clean.slice(0, -1);
  return clean;
}

/**
 * Splits lyric lines into 1-3 word phrases on punctuation and gaps > 250ms.
 */
export function splitLyricsIntoCollagePhrases(
  lines: SyncedLyricLine[],
  maxWordsPerPhrase: 1 | 2 | 3 = 3
): { phrases: CollagePhrase[]; lineTexts: Map<number, string> } {
  const phrases: CollagePhrase[] = [];
  const lineTexts = new Map<number, string>();
  let idx = 0;

  for (let li = 0; li < lines.length; li++) {
    const line = lines[li];
    lineTexts.set(li, line.text);
    const nextLine = lines[li + 1];
    const lineEnd = line.end || (nextLine ? nextLine.start : line.start + 3.0);

    const words: CollageWord[] =
      line.words && line.words.length > 0
        ? line.words.map((w, wi, arr) => ({
            text: w.text,
            start: w.start,
            end: w.end || (arr[wi + 1] ? arr[wi + 1].start : lineEnd),
          }))
        : line.text
            .trim()
            .split(/\s+/)
            .filter(Boolean)
            .map((text, wi, arr) => {
              const span = Math.max(0.4, lineEnd - line.start);
              const step = span / Math.max(1, arr.length);
              return {
                text,
                start: line.start + wi * step,
                end: line.start + (wi + 1) * step,
              };
            });

    if (words.length === 0) continue;

    let bucket: CollageWord[] = [];
    const flush = () => {
      if (bucket.length === 0) return;
      const startTime = bucket[0].start;
      const endTime = Math.max(startTime + 0.12, bucket[bucket.length - 1].end);
      const duration = endTime - startTime;
      const variant: CollagePhrase['variant'] =
        duration < 0.25 ? 'quick' : duration > 1.2 ? 'long' : 'normal';
      phrases.push({
        index: idx++,
        lineIndex: li,
        text: bucket.map((w) => w.text).join(' '),
        words: bucket,
        startTime,
        endTime,
        duration,
        variant,
      });
      bucket = [];
    };

    for (let wi = 0; wi < words.length; wi++) {
      const w = words[wi];
      const prev = bucket[bucket.length - 1];
      const gap = prev ? w.start - prev.end : 0;
      const prevEndsPunct = prev ? /[,.;!?]$/.test(prev.text) : false;

      if (bucket.length > 0 && (bucket.length >= maxWordsPerPhrase || gap > 0.25 || prevEndsPunct)) {
        // Merge very short trailing word if under maxWordsPerPhrase and no punctuation/gap
        flush();
      }
      bucket.push(w);
    }
    flush();
  }

  return { phrases, lineTexts };
}

export function getCollagePalette(
  polarity: CollagePolarity,
  mode: CollageStyleSettings['paletteMode'],
  index: number,
  seed: number,
  coverPalette?: { highlight?: string; secondary?: string; lyric?: string }
): CollagePalette {
  if (mode === 'monochrome') {
    return polarity === 'light'
      ? { bg: '#f4f4f5', fg: '#09090b', accent: '#52525b', accent2: '#a1a1aa' }
      : { bg: '#09090b', fg: '#f4f4f5', accent: '#a1a1aa', accent2: '#52525b' };
  }

  if (mode === 'cover' && coverPalette) {
    const h = coverPalette.highlight || '#f97316';
    const s = coverPalette.secondary || '#3b82f6';
    return polarity === 'light'
      ? { bg: '#f8fafc', fg: '#09090b', accent: h, accent2: s }
      : { bg: '#09090b', fg: '#f8fafc', accent: h, accent2: s };
  }

  const lightBgs = ['#ffffff', '#f8fafc', '#fef08a', '#fed7aa', '#bae6fd', '#fecdd3'];
  const darkBgs = ['#050507', '#0f172a', '#1e1b4b', '#1c1917', '#14532d', '#3b0764'];
  const accents = ['#ef4444', '#3b82f6', '#22c55e', '#facc15', '#ec4899', '#06b6d4', '#f97316'];

  const rng = mulberry32(seed + index * 97);
  const bg =
    polarity === 'light'
      ? lightBgs[Math.floor(rng() * lightBgs.length)]
      : darkBgs[Math.floor(rng() * darkBgs.length)];
  const fg = polarity === 'light' ? '#09090b' : '#f8fafc';
  const accent = accents[Math.floor(rng() * accents.length)];
  const accent2 = accents[(accents.indexOf(accent) + 2) % accents.length];

  return { bg, fg, accent, accent2 };
}

export function ensureContrastStyle(fg: string, bg: string): {
  color: string;
  textShadow?: string;
} {
  if (contrastRatio(fg, bg) >= 3.0) {
    return { color: fg };
  }
  const stroke = contrastRatio('#000000', bg) >= contrastRatio('#ffffff', bg) ? '#000000' : '#ffffff';
  return {
    color: fg,
    textShadow: `0 2px 10px ${stroke}, 0 0 2px ${stroke}`,
  };
}

export function pickTransitionForCut(
  index: number,
  seed: number,
  intensity: CollageStyleSettings['intensity'],
  reducedMotion: boolean,
  flashBudget?: FlashBudget,
  nowMs?: number
): CollageTransitionType {
  if (reducedMotion || intensity === 'calm') return 'hard';
  const rng = mulberry32(seed + index * 131);
  const roll = rng();

  if (intensity === 'normal') {
    if (roll < 0.55) return 'hard';
    if (roll < 0.72) return 'zoom_punch';
    if (roll < 0.85) return 'glitch';
    if (roll < 0.93) return 'whip_pan';
    if (flashBudget && !flashBudget.requestFlash(nowMs).allowed) return 'hard';
    return 'flash';
  }

  // Chaos
  if (roll < 0.25) return 'hard';
  if (roll < 0.45) return 'glitch';
  if (roll < 0.65) return 'zoom_punch';
  if (roll < 0.82) return 'whip_pan';
  if (roll < 0.91) return 'vhs_roll';
  if (flashBudget && !flashBudget.requestFlash(nowMs).allowed) return 'glitch';
  return 'flash';
}

export function resolveFontFamilyForKind(
  kind: CollageFontKind,
  fontSet: CollageStyleSettings['fontSet'] = 'varied'
): string {
  const effective: CollageFontKind =
    fontSet === 'grotesk'
      ? 'grotesk'
      : fontSet === 'serif'
      ? 'serif'
      : fontSet === 'retro'
      ? 'pixel'
      : kind;

  switch (effective) {
    case 'grotesk':
      return '"Archivo Black", var(--font-inter, sans-serif)';
    case 'condensed':
      return '"Anton", var(--font-jost, sans-serif)';
    case 'serif':
      return '"Cormorant Garamond", var(--font-playfair, serif)';
    case 'pixel':
      return '"Press Start 2P", var(--font-geist-mono, monospace)';
    case 'handwritten':
      return '"Caveat", cursive, sans-serif';
    case 'mono':
      return '"Space Mono", var(--font-geist-mono, monospace)';
    case 'wide':
    default:
      return '"Unbounded", var(--font-jost, sans-serif)';
  }
}

export function buildCollageTimeline(
  lines: SyncedLyricLine[],
  options: {
    trackId?: string;
    trackTitle?: string;
    seed?: number;
    maxWordsPerPhrase?: 1 | 2 | 3;
    intensity?: CollageStyleSettings['intensity'];
    paletteMode?: CollageStyleSettings['paletteMode'];
    titleCard?: boolean;
    enabledCategories?: Partial<Record<CollageSceneCategory, boolean>>;
    reducedMotion?: boolean;
    coverPalette?: { highlight?: string; secondary?: string; lyric?: string };
  }
): CollageSceneCue[] {
  const baseSeed = hashSeed(`${options.trackId || 'track'}:${options.seed ?? 2026}`);
  const rng = mulberry32(baseSeed);
  const { phrases, lineTexts } = splitLyricsIntoCollagePhrases(lines, options.maxWordsPerPhrase ?? 3);
  if (phrases.length === 0) return [];

  const enabledCats = options.enabledCategories || {};
  const pool = COLLAGE_SCENE_CATALOG.filter(
    (t) => t.id !== 'title_scramble' && t.id !== 'outro_fade' && enabledCats[t.category] !== false
  );
  const safePool =
    pool.length > 0
      ? pool
      : COLLAGE_SCENE_CATALOG.filter((t) => t.id !== 'title_scramble' && t.id !== 'outro_fade');

  const cues: CollageSceneCue[] = [];
  const recentTemplateIds: string[] = [];
  const recentCategories: CollageSceneCategory[] = [];
  let prevPolarity: CollagePolarity = 'dark';

  // Optional intro Title Scramble card before first phrase
  if (options.titleCard !== false && phrases[0].startTime > 0.35) {
    const titleDur = Math.min(1.6, Math.max(0.45, phrases[0].startTime));
    cues.push({
      id: 'collage-intro',
      phrase: {
        index: -1,
        lineIndex: 0,
        text: options.trackTitle || 'MyuJiku',
        words: [{ text: options.trackTitle || 'MyuJiku', start: 0, end: titleDur }],
        startTime: Math.max(0, phrases[0].startTime - titleDur),
        endTime: phrases[0].startTime,
        duration: titleDur,
        variant: 'normal',
      },
      templateId: 'title_scramble',
      category: 'pop',
      pack: 'A',
      polarity: 'light',
      fontKind: 'grotesk',
      palette: getCollagePalette('light', options.paletteMode || 'vivid', 0, baseSeed, options.coverPalette),
      matchedTag: 'title',
      transition: 'hard',
      seed: baseSeed,
      fullLineText: options.trackTitle || 'MyuJiku',
    });
    prevPolarity = 'light';
  }

  for (let i = 0; i < phrases.length; i++) {
    const ph = phrases[i];
    const targetPolarity: CollagePolarity = prevPolarity === 'light' ? 'dark' : 'light';
    prevPolarity = targetPolarity;

    const isLast = i === phrases.length - 1;
    if (isLast && phrases.length > 3) {
      cues.push({
        id: `collage-${i}-outro_fade`,
        phrase: ph,
        templateId: 'outro_fade',
        category: 'pop',
        pack: 'A',
        polarity: 'light',
        fontKind: 'serif',
        palette: getCollagePalette('light', options.paletteMode || 'vivid', i, baseSeed, options.coverPalette),
        matchedTag: 'end',
        transition: 'hard',
        seed: baseSeed + i * 37,
        fullLineText: lineTexts.get(ph.lineIndex) || ph.text,
      });
      continue;
    }

    const lemmas = ph.words.map((w) => lemmatizeCollageWord(w.text)).filter(Boolean);
    const hasDigit = /\d/.test(ph.text);

    // Filter out templates used in the last 6 phrases, and avoid >2 same category in a row
    const twoSameCat =
      recentCategories.length >= 2 &&
      recentCategories[recentCategories.length - 1] === recentCategories[recentCategories.length - 2]
        ? recentCategories[recentCategories.length - 1]
        : null;

    const eligible = safePool.filter((t) => {
      if (recentTemplateIds.includes(t.id)) return false;
      if (twoSameCat && t.category === twoSameCat) return false;
      return true;
    });
    const candidates = eligible.length > 0 ? eligible : safePool;

    // 1. Keyword match
    let chosen: CollageSceneTemplate | null = null;
    let matchedTag: string | null = null;

    for (const t of candidates) {
      if (hasDigit && t.id === 'number_spin') {
        chosen = t;
        matchedTag = 'number';
        break;
      }
      for (const lm of lemmas) {
        if (t.tags.includes(lm)) {
          chosen = t;
          matchedTag = lm;
          break;
        }
      }
      if (chosen) break;
    }

    // 2. Weighted pick preferring matching polarity
    if (!chosen) {
      const polarityMatches = candidates.filter(
        (t) => t.polarity === 'both' || t.polarity === targetPolarity
      );
      const pickFrom = polarityMatches.length > 0 ? polarityMatches : candidates;
      chosen = pickFrom[Math.floor(rng() * pickFrom.length)];
    }

    recentTemplateIds.push(chosen.id);
    if (recentTemplateIds.length > 6) recentTemplateIds.shift();
    recentCategories.push(chosen.category);
    if (recentCategories.length > 4) recentCategories.shift();

    const scenePolarity: CollagePolarity =
      chosen.polarity === 'both' ? targetPolarity : chosen.polarity;

    cues.push({
      id: `collage-${i}-${chosen.id}`,
      phrase: ph,
      templateId: chosen.id,
      category: chosen.category,
      pack: chosen.pack,
      polarity: scenePolarity,
      fontKind: chosen.fontKind,
      palette: getCollagePalette(
        scenePolarity,
        options.paletteMode || 'vivid',
        i,
        baseSeed,
        options.coverPalette
      ),
      matchedTag,
      transition: pickTransitionForCut(
        i,
        baseSeed,
        options.intensity || 'normal',
        Boolean(options.reducedMotion)
      ),
      seed: baseSeed + i * 37,
      fullLineText: lineTexts.get(ph.lineIndex) || ph.text,
    });
  }

  return cues;
}

export function findActiveCollageCue(
  cues: CollageSceneCue[],
  timeSec: number,
  premountLeadSec = 0.3
): {
  active: CollageSceneCue | null;
  next: CollageSceneCue | null;
  progress: number;
} {
  if (cues.length === 0) return { active: null, next: null, progress: 0 };

  let activeIdx = -1;
  for (let i = 0; i < cues.length; i++) {
    const c = cues[i];
    const nextC = cues[i + 1];
    const effectiveEnd = nextC ? Math.max(c.phrase.endTime, nextC.phrase.startTime) : c.phrase.endTime + 1.5;
    if (timeSec >= c.phrase.startTime && timeSec < effectiveEnd) {
      activeIdx = i;
      break;
    }
  }

  if (activeIdx === -1) {
    // Before first cue? Check pre-mount
    if (timeSec < cues[0].phrase.startTime && cues[0].phrase.startTime - timeSec <= premountLeadSec) {
      return { active: null, next: cues[0], progress: 0 };
    }
    return { active: null, next: null, progress: 0 };
  }

  const active = cues[activeIdx];
  const nextCandidate = cues[activeIdx + 1] || null;
  const shouldPremount =
    nextCandidate && nextCandidate.phrase.startTime - timeSec <= premountLeadSec ? nextCandidate : null;

  const progress = Math.max(
    0,
    Math.min(1, (timeSec - active.phrase.startTime) / Math.max(0.12, active.phrase.duration))
  );

  return { active, next: shouldPremount, progress };
}

