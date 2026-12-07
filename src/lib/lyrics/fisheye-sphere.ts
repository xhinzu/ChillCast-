import type { SyncedLyricLine } from './providers/types';
import type { FisheyeStyleSettings } from './settings';

export interface FisheyeWord {
  text: string;
  start: number;
  end: number;
  wordIndex: number;
}

export interface FisheyeGroup {
  groupIndex: number;
  lineIndex: number;
  words: FisheyeWord[];
  startTime: number;
  endTime: number; // last word end + 0.15s
  rawText: string;
}

export interface LayoutWord {
  text: string;
  start: number;
  end: number;
  wordIndex: number;
  scale: number;
  weight: 600 | 700 | 800;
  italic: boolean;
}

export interface LayoutLine {
  words: LayoutWord[];
  scale: number;
}

export interface TextBlockLayout {
  lines: LayoutLine[];
  alignment: 'left' | 'center';
}

export interface WordVisualState {
  visible: boolean;
  scale: number;
  contrast: number; // 0..1 (0.35 -> 1.0)
}

export const VIVID_PALETTE = [
  '#e9eaec', // light gray/white (always first, matches 00:01-00:02)
  '#f97316', // saturated orange (matches 00:03-00:04)
  '#facc15', // saturated yellow (matches 00:05-00:06)
  '#ef4444', // saturated red
  '#3b82f6', // saturated blue
  '#22c55e', // saturated green
  '#ec4899', // vivid pink
  '#14b8a6', // teal
  '#a855f7', // violet
];

const MONOCHROME_PALETTE = ['#eceef0', '#d4d4d8', '#27272a', '#f4f4f5', '#3f3f46'];

function hashString(str: string): number {
  let h = 2166136261;
  for (let i = 0; i < str.length; i++) {
    h ^= str.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

function clamp(v: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, v));
}

export function hexToRgb(hex: string): [number, number, number] {
  const clean = hex.replace('#', '');
  if (clean.length !== 6) return [236, 238, 240];
  return [
    parseInt(clean.slice(0, 2), 16),
    parseInt(clean.slice(2, 4), 16),
    parseInt(clean.slice(4, 6), 16),
  ];
}

export function rgbToHex(r: number, g: number, b: number): string {
  const toHex = (n: number) => clamp(Math.round(n), 0, 255).toString(16).padStart(2, '0');
  return `#${toHex(r)}${toHex(g)}${toHex(b)}`;
}

export function lerpHex(hexA: string, hexB: string, t: number): string {
  const k = clamp(t, 0, 1);
  const [r1, g1, b1] = hexToRgb(hexA);
  const [r2, g2, b2] = hexToRgb(hexB);
  return rgbToHex(r1 + (r2 - r1) * k, g1 + (g2 - g1) * k, b1 + (b2 - b1) * k);
}

export function relativeLuminance(hex: string): number {
  const [r8, g8, b8] = hexToRgb(hex);
  const toLin = (c: number) => {
    const s = c / 255;
    return s <= 0.03928 ? s / 12.92 : Math.pow((s + 0.055) / 1.055, 2.4);
  };
  return 0.2126 * toLin(r8) + 0.7152 * toLin(g8) + 0.0722 * toLin(b8);
}

export function contrastRatio(hexA: string, hexB: string): number {
  const l1 = relativeLuminance(hexA);
  const l2 = relativeLuminance(hexB);
  const lighter = Math.max(l1, l2);
  const darker = Math.min(l1, l2);
  return (lighter + 0.05) / (darker + 0.05);
}

export function getReadableTextColor(
  bgHex: string,
  mode: FisheyeStyleSettings['textColorMode'] = 'auto'
): string {
  if (mode === 'black') return '#111114';
  if (mode === 'white') return '#f8fafc';
  const dark = '#111114';
  const light = '#f8fafc';
  const cDark = contrastRatio(bgHex, dark);
  const cLight = contrastRatio(bgHex, light);
  return cDark >= cLight ? dark : light;
}

export function getGroupBackgroundColor(
  groupIndex: number,
  colorMode: FisheyeStyleSettings['colorMode'],
  trackId = 'default',
  options?: {
    singleColor?: string;
    coverPalette?: { highlight?: string; secondary?: string; lyric?: string };
  }
): string {
  if (groupIndex < 0) return '#e9eaec';
  if (colorMode === 'single') {
    return options?.singleColor || '#e9eaec';
  }
  if (colorMode === 'monochrome') {
    return MONOCHROME_PALETTE[groupIndex % MONOCHROME_PALETTE.length];
  }
  if (colorMode === 'cover') {
    const coverColors = [
      options?.coverPalette?.highlight || '#f97316',
      options?.coverPalette?.secondary || '#3b82f6',
      '#e9eaec',
      options?.coverPalette?.lyric || '#facc15',
    ].filter((c, i, arr) => arr.indexOf(c) === i);
    if (coverColors.length === 0) return '#e9eaec';
    return coverColors[groupIndex % coverColors.length];
  }

  // Vivid sequence: deterministic per track, starts with light gray/white, never repeats back-to-back
  if (groupIndex === 0) return VIVID_PALETTE[0];
  const seed = hashString(trackId || 'default');
  let prevIdx = 0;
  let currentIdx = 0;
  for (let g = 1; g <= groupIndex; g++) {
    const step = 1 + ((seed + g * 7) % (VIVID_PALETTE.length - 1));
    currentIdx = (prevIdx + step) % VIVID_PALETTE.length;
    if (currentIdx === prevIdx) {
      currentIdx = (prevIdx + 1) % VIVID_PALETTE.length;
    }
    prevIdx = currentIdx;
  }
  return VIVID_PALETTE[currentIdx];
}

/**
 * Splits lines into Fisheye groups (splitting lines > 8 words into two groups).
 */
export function buildFisheyeGroups(lines: SyncedLyricLine[]): FisheyeGroup[] {
  const groups: FisheyeGroup[] = [];
  let gIdx = 0;

  for (let i = 0; i < lines.length; i++) {
    const line = lines[i];
    const nextLine = lines[i + 1];
    const lineEnd = line.end || (nextLine ? nextLine.start : line.start + 3.2);

    const rawWords: FisheyeWord[] =
      line.words && line.words.length > 0
        ? line.words.map((w, wi) => ({
            text: w.text,
            start: w.start,
            end: w.end || Math.max(w.start + 0.3, lineEnd),
            wordIndex: wi,
          }))
        : line.text
            .trim()
            .split(/\s+/)
            .filter(Boolean)
            .map((text, wi, arr) => {
              const span = Math.max(0.5, lineEnd - line.start);
              const step = span / Math.max(1, arr.length);
              const start = line.start + wi * step;
              return {
                text,
                start,
                end: start + step,
                wordIndex: wi,
              };
            });

    if (rawWords.length === 0) continue;

    // Split lines over 8 words into two balanced groups
    if (rawWords.length > 8) {
      const mid = Math.ceil(rawWords.length / 2);
      const firstHalf = rawWords.slice(0, mid);
      const secondHalf = rawWords.slice(mid);
      groups.push({
        groupIndex: gIdx++,
        lineIndex: i,
        words: firstHalf,
        startTime: firstHalf[0].start,
        endTime: firstHalf[firstHalf.length - 1].end + 0.15,
        rawText: firstHalf.map((w) => w.text).join(' '),
      });
      groups.push({
        groupIndex: gIdx++,
        lineIndex: i,
        words: secondHalf,
        startTime: secondHalf[0].start,
        endTime: secondHalf[secondHalf.length - 1].end + 0.15,
        rawText: secondHalf.map((w) => w.text).join(' '),
      });
    } else {
      groups.push({
        groupIndex: gIdx++,
        lineIndex: i,
        words: rawWords,
        startTime: rawWords[0].start,
        endTime: rawWords[rawWords.length - 1].end + 0.15,
        rawText: rawWords.map((w) => w.text).join(' '),
      });
    }
  }

  return groups;
}

export function findActiveFisheyeGroup(
  groups: FisheyeGroup[],
  timeSec: number,
  spinDurationSec = 0.3
): {
  group: FisheyeGroup | null;
  isInstrumentalGap: boolean;
  inSpinWindow: boolean;
  spinProgress: number; // 0..1
} {
  if (groups.length === 0) {
    return { group: null, isInstrumentalGap: true, inSpinWindow: false, spinProgress: 0 };
  }

  for (let i = 0; i < groups.length; i++) {
    const g = groups[i];
    const next = groups[i + 1];
    const effectiveEnd = next ? Math.min(g.endTime + 2.5, next.startTime) : g.endTime + 1.5;

    if (timeSec >= g.startTime && timeSec < effectiveEnd) {
      const gapToNext = next ? next.startTime - timeSec : 99;
      const inSpin = Boolean(next) && gapToNext <= spinDurationSec;
      const spinProgress = inSpin
        ? clamp((spinDurationSec - gapToNext) / Math.max(0.05, spinDurationSec), 0, 1)
        : 0;
      const displayGroup = inSpin && spinProgress >= 0.5 && next ? next : g;
      return {
        group: displayGroup,
        isInstrumentalGap: false,
        inSpinWindow: inSpin,
        spinProgress,
      };
    }

    if (timeSec >= effectiveEnd && (!next || timeSec < next.startTime)) {
      return {
        group: null,
        isInstrumentalGap: true,
        inSpinWindow: false,
        spinProgress: 0,
      };
    }
  }

  return { group: null, isInstrumentalGap: true, inSpinWindow: false, spinProgress: 0 };
}

function hyphenateLongWord(word: string): [string, string] | null {
  if (word.length < 10 || word.includes('-')) return null;
  const splitAt = Math.ceil(word.length * 0.55);
  return [`${word.slice(0, splitAt)}-`, word.slice(splitAt)];
}

const LINE_SCALES = [0.7, 1.0, 0.85, 0.7] as const;

/**
 * Pure layout function: produces up to 4 lines of 1-3 words each with size hierarchy and italic/bold rules.
 */
export function layoutTextBlock(
  words: FisheyeWord[],
  options?: {
    maxLines?: number;
    hyphenate?: boolean;
    letterCase?: 'lowercase' | 'as_written';
    alignment?: 'left' | 'center';
  }
): TextBlockLayout {
  const maxLines = clamp(options?.maxLines ?? 4, 1, 4);
  const hyphenate = options?.hyphenate ?? true;
  const letterCase = options?.letterCase ?? 'lowercase';
  const alignment = options?.alignment ?? 'left';

  if (words.length === 0) {
    return { lines: [], alignment };
  }

  // Expand optional hyphenated breaks for very long words
  const expanded: FisheyeWord[] = [];
  for (const w of words) {
    const text = letterCase === 'lowercase' ? w.text.toLowerCase() : w.text;
    const hyph = hyphenate ? hyphenateLongWord(text) : null;
    if (hyph) {
      const mid = (w.start + w.end) * 0.5;
      expanded.push({ text: hyph[0], start: w.start, end: mid, wordIndex: w.wordIndex });
      expanded.push({ text: hyph[1], start: mid, end: w.end, wordIndex: w.wordIndex });
    } else {
      expanded.push({ ...w, text });
    }
  }

  // Bucket into up to maxLines lines of 1-3 words
  const buckets: FisheyeWord[][] = [];
  let cursor = 0;
  const targetPerLine = Math.max(1, Math.min(3, Math.ceil(expanded.length / maxLines)));

  while (cursor < expanded.length && buckets.length < maxLines) {
    const remainingLines = maxLines - buckets.length;
    const remainingWords = expanded.length - cursor;
    const take =
      remainingLines === 1
        ? Math.min(3, remainingWords)
        : Math.min(3, Math.max(1, Math.min(targetPerLine, Math.ceil(remainingWords / remainingLines))));
    buckets.push(expanded.slice(cursor, cursor + take));
    cursor += take;
  }

  // If any words left over (rare), append to last line
  if (cursor < expanded.length && buckets.length > 0) {
    buckets[buckets.length - 1].push(...expanded.slice(cursor));
  }

  const lines: LayoutLine[] = buckets.map((bucket, lineIdx) => {
    const lineScale = LINE_SCALES[Math.min(lineIdx, LINE_SCALES.length - 1)];
    const isBigLine = lineScale >= 0.99;

    const layoutWords: LayoutWord[] = bucket.map((w, wi) => {
      const isFirstSmallWord = wi === 0 && bucket.length > 1 && lineScale < 0.99;
      const wordScale = isFirstSmallWord ? lineScale * 0.88 : lineScale;
      return {
        text: w.text,
        start: w.start,
        end: w.end,
        wordIndex: w.wordIndex,
        scale: wordScale,
        weight: isBigLine ? 800 : 700,
        italic: isFirstSmallWord,
      };
    });

    return { words: layoutWords, scale: lineScale };
  });

  return { lines, alignment };
}

export function computeWordVisualState(
  wordStart: number,
  currentTime: number,
  buildDurationSec = 0.35,
  mode: 'dim_to_dark' | 'pop' = 'dim_to_dark'
): WordVisualState {
  const dt = currentTime - wordStart;
  if (dt < 0) {
    return { visible: false, scale: 0.9, contrast: 0 };
  }
  const p = clamp(dt / Math.max(0.05, buildDurationSec), 0, 1);
  const eased = 1 - Math.pow(1 - p, 2);

  if (mode === 'pop') {
    const overshoot = p < 0.7 ? 0.65 + (p / 0.7) * 0.42 : 1.07 - ((p - 0.7) / 0.3) * 0.07;
    return { visible: true, scale: clamp(overshoot, 0.65, 1.08), contrast: 1 };
  }

  return {
    visible: true,
    scale: 0.9 + 0.1 * eased,
    contrast: 0.35 + 0.65 * eased,
  };
}

// ============================================================================
// Pure-TypeScript Mirror of the WebGL Shader Math (for unit tests & CSS fallback)
// ============================================================================

export interface Vec3 {
  x: number;
  y: number;
  z: number;
}

export function resolveLatticeSpacing(
  density: FisheyeStyleSettings['tileDensity'],
  tuningLonDeg = 90,
  tuningLatDeg = 50
): { lonStepDeg: number; latStepDeg: number } {
  if (density === 'sparse') return { lonStepDeg: tuningLonDeg * 1.25, latStepDeg: tuningLatDeg * 1.25 };
  if (density === 'dense') return { lonStepDeg: tuningLonDeg * 0.78, latStepDeg: tuningLatDeg * 0.78 };
  return { lonStepDeg: tuningLonDeg, latStepDeg: tuningLatDeg };
}

/**
 * Equidistant fisheye projection: maps normalized screen UV in [-1, 1] (aspect-adjusted)
 * to a 3D unit view ray. Center (0, 0) maps to (0, 0, 1).
 */
export function fisheyeRayFromUv(u: number, v: number, fovDeg: number): Vec3 | null {
  const r = Math.hypot(u, v);
  const halfFovRad = ((clamp(fovDeg, 60, 180) * Math.PI) / 180) * 0.5;
  const theta = r * halfFovRad;
  if (theta > Math.PI * 0.99) return null;
  if (r < 1e-6) return { x: 0, y: 0, z: 1 };
  const sinT = Math.sin(theta);
  return {
    x: (u / r) * sinT,
    y: (v / r) * sinT,
    z: Math.cos(theta),
  };
}

export function rotateRayYawPitchRoll(
  ray: Vec3,
  yawDeg: number,
  pitchDeg: number,
  rollDeg: number
): Vec3 {
  const yaw = (yawDeg * Math.PI) / 180;
  const pitch = (pitchDeg * Math.PI) / 180;
  const roll = (rollDeg * Math.PI) / 180;

  // Roll around Z
  const cr = Math.cos(roll);
  const sr = Math.sin(roll);
  const x1 = ray.x * cr - ray.y * sr;
  const y1 = ray.x * sr + ray.y * cr;
  const z1 = ray.z;

  // Pitch around X
  const cp = Math.cos(pitch);
  const sp = Math.sin(pitch);
  const x2 = x1;
  const y2 = y1 * cp - z1 * sp;
  const z2 = y1 * sp + z1 * cp;

  // Yaw around Y
  const cy = Math.cos(yaw);
  const sy = Math.sin(yaw);
  return {
    x: x2 * cy + z2 * sy,
    y: y2,
    z: -x2 * sy + z2 * cy,
  };
}

export function rayToLonLat(ray: Vec3): { lonRad: number; latRad: number } {
  const lonRad = Math.atan2(ray.x, ray.z);
  const latRad = Math.asin(clamp(ray.y, -1, 1));
  return { lonRad, latRad };
}

export function lookupLatticeCell(
  lonRad: number,
  latRad: number,
  lonStepDeg = 90,
  latStepDeg = 50,
  rowOffset = 0.5
): { col: number; row: number; cellU: number; cellV: number; inBounds: boolean } {
  const lonStep = (lonStepDeg * Math.PI) / 180;
  const latStep = (latStepDeg * Math.PI) / 180;

  const row = Math.round(latRad / latStep) || 0;
  const oddRow = Math.abs(row) % 2 === 1;
  const offset = oddRow ? rowOffset * lonStep : 0;

  // Wrap longitude smoothly around [-PI, PI] relative to cell center
  let shiftedLon = lonRad - offset;
  shiftedLon = Math.atan2(Math.sin(shiftedLon), Math.cos(shiftedLon));

  const col = Math.round(shiftedLon / lonStep) || 0;
  const cellCenterLon = col * lonStep;
  const cellCenterLat = row * latStep;

  let dLon = shiftedLon - cellCenterLon;
  dLon = Math.atan2(Math.sin(dLon), Math.cos(dLon));
  const dLat = latRad - cellCenterLat;

  // Add cell padding (0.82 active area) so adjacent copies never touch
  const padScale = 0.82;
  const cellU = dLon / (lonStep * padScale) + 0.5;
  const cellV = -dLat / (latStep * padScale) + 0.5;
  const inBounds = cellU >= 0 && cellU <= 1 && cellV >= 0 && cellV <= 1;

  return { col, row, cellU, cellV, inBounds };
}

export function evaluateSway(
  timeSec: number,
  amount = 1,
  yawAmp = 3,
  pitchAmp = 3,
  rollAmp = 2,
  periodSec = 8
): { yawDeg: number; pitchDeg: number; rollDeg: number } {
  if (amount <= 0) return { yawDeg: 0, pitchDeg: 0, rollDeg: 0 };
  const w1 = (2 * Math.PI) / Math.max(2, periodSec);
  const w2 = (2 * Math.PI) / Math.max(2, periodSec * 1.23);
  const w3 = (2 * Math.PI) / Math.max(2, periodSec * 0.87);
  return {
    yawDeg: Math.sin(timeSec * w1) * yawAmp * amount,
    pitchDeg: Math.cos(timeSec * w2 + 0.7) * pitchAmp * amount,
    rollDeg: Math.sin(timeSec * w3 + 1.4) * rollAmp * amount,
  };
}

export function evaluateSpinTimeline(
  progress01: number,
  spinAngleDeg = 135
): { yawDeg: number; rollDeg: number; blurAmount: number; pastPeak: boolean } {
  const p = clamp(progress01, 0, 1);
  // Ease-in-out cubic
  const eased = p < 0.5 ? 4 * p * p * p : 1 - Math.pow(-2 * p + 2, 3) / 2;
  const blurAmount = Math.sin(p * Math.PI); // peaks at 0.5
  return {
    yawDeg: eased * spinAngleDeg,
    rollDeg: Math.sin(p * Math.PI) * 8,
    blurAmount,
    pastPeak: p >= 0.5,
  };
}

