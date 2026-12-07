import type { SyncedLyricLine } from './providers/types';
import type { DooreyeStyleSettings } from './settings';

export interface DooreyeWord {
  text: string;
  start: number;
  end: number;
  wordIndex: number;
}

export interface DooreyeGroup {
  groupIndex: number;
  lineIndex: number;
  words: DooreyeWord[];
  startTime: number;
  endTime: number;
  rawText: string;
}

export interface DooreyeLayoutWord {
  text: string;
  start: number;
  end: number;
  wordIndex: number;
  scale: number;
  weight: 600 | 700 | 800;
  italic: boolean;
}

export interface DooreyeLayoutLine {
  words: DooreyeLayoutWord[];
  scale: number;
}

export interface DooreyeBlockLayout {
  lines: DooreyeLayoutLine[];
  alignment: 'left' | 'center';
}

export const DOOREYE_VIVID_PALETTE = [
  '#eceef0', // bright white-gray
  '#f97316', // saturated orange
  '#facc15', // saturated yellow
  '#ef4444', // saturated red
  '#3b82f6', // saturated blue
  '#22c55e', // saturated green
  '#ec4899', // vivid pink
  '#14b8a6', // teal
];

const MONOCHROME_PALETTE = ['#eceef0', '#d4d4d8', '#27272a', '#f4f4f5'];

function clamp(v: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, v));
}

function hashString(str: string): number {
  let h = 2166136261;
  for (let i = 0; i < str.length; i++) {
    h ^= str.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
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

export function lerpHex(hexA: string, hexB: string, t: number): string {
  const k = clamp(t, 0, 1);
  const [r1, g1, b1] = hexToRgb(hexA);
  const [r2, g2, b2] = hexToRgb(hexB);
  const toHex = (n: number) => clamp(Math.round(n), 0, 255).toString(16).padStart(2, '0');
  return `#${toHex(r1 + (r2 - r1) * k)}${toHex(g1 + (g2 - g1) * k)}${toHex(b1 + (b2 - b1) * k)}`;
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
  return (Math.max(l1, l2) + 0.05) / (Math.min(l1, l2) + 0.05);
}

export function getDooreyeTextColor(
  bgHex: string,
  mode: DooreyeStyleSettings['textColorMode'] = 'auto'
): string {
  if (mode === 'black') return '#09090b';
  if (mode === 'white') return '#f8fafc';
  return contrastRatio(bgHex, '#09090b') >= contrastRatio(bgHex, '#f8fafc') ? '#09090b' : '#f8fafc';
}

export function getDooreyeBgColor(
  groupIndex: number,
  colorMode: DooreyeStyleSettings['colorMode'],
  trackId = 'default',
  options?: {
    singleColor?: string;
    coverPalette?: { highlight?: string; secondary?: string; lyric?: string };
  }
): string {
  if (groupIndex < 0) return '#eceef0';
  if (colorMode === 'single') return options?.singleColor || '#eceef0';
  if (colorMode === 'monochrome') return MONOCHROME_PALETTE[groupIndex % MONOCHROME_PALETTE.length];
  if (colorMode === 'cover') {
    const cols = [
      options?.coverPalette?.highlight || '#f97316',
      options?.coverPalette?.secondary || '#3b82f6',
      '#eceef0',
      options?.coverPalette?.lyric || '#facc15',
    ].filter((c, i, arr) => arr.indexOf(c) === i);
    return cols[groupIndex % cols.length] || '#eceef0';
  }
  if (groupIndex === 0) return DOOREYE_VIVID_PALETTE[0];
  const seed = hashString(trackId || 'default');
  let prev = 0;
  let cur = 0;
  for (let g = 1; g <= groupIndex; g++) {
    const step = 1 + ((seed + g * 7) % (DOOREYE_VIVID_PALETTE.length - 1));
    cur = (prev + step) % DOOREYE_VIVID_PALETTE.length;
    if (cur === prev) cur = (prev + 1) % DOOREYE_VIVID_PALETTE.length;
    prev = cur;
  }
  return DOOREYE_VIVID_PALETTE[cur];
}

export function buildDooreyeGroups(lines: SyncedLyricLine[]): DooreyeGroup[] {
  const groups: DooreyeGroup[] = [];
  let gIdx = 0;

  for (let i = 0; i < lines.length; i++) {
    const line = lines[i];
    const nextLine = lines[i + 1];
    const lineEnd = line.end || (nextLine ? nextLine.start : line.start + 3.2);

    const rawWords: DooreyeWord[] =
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
              return { text, start, end: start + step, wordIndex: wi };
            });

    if (rawWords.length === 0) continue;

    if (rawWords.length > 8) {
      const mid = Math.ceil(rawWords.length / 2);
      const a = rawWords.slice(0, mid);
      const b = rawWords.slice(mid);
      groups.push({
        groupIndex: gIdx++,
        lineIndex: i,
        words: a,
        startTime: a[0].start,
        endTime: a[a.length - 1].end + 0.15,
        rawText: a.map((w) => w.text).join(' '),
      });
      groups.push({
        groupIndex: gIdx++,
        lineIndex: i,
        words: b,
        startTime: b[0].start,
        endTime: b[b.length - 1].end + 0.15,
        rawText: b.map((w) => w.text).join(' '),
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

export function findActiveDooreyeGroup(
  groups: DooreyeGroup[],
  timeSec: number,
  spinDurationSec = 0.28
): {
  group: DooreyeGroup | null;
  isInstrumentalGap: boolean;
  inSpinWindow: boolean;
  spinProgress: number;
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
      return { group: null, isInstrumentalGap: true, inSpinWindow: false, spinProgress: 0 };
    }
  }

  return { group: null, isInstrumentalGap: true, inSpinWindow: false, spinProgress: 0 };
}

const LINE_SCALES = [0.76, 1.0, 0.88, 0.72] as const;

export function layoutDooreyeBlock(
  words: DooreyeWord[],
  options?: {
    maxLines?: number;
    letterCase?: 'lowercase' | 'as_written';
    alignment?: 'left' | 'center';
  }
): DooreyeBlockLayout {
  const maxLines = clamp(options?.maxLines ?? 4, 1, 4);
  const letterCase = options?.letterCase ?? 'lowercase';
  const alignment = options?.alignment ?? 'left';

  if (words.length === 0) return { lines: [], alignment };

  const normalized = words.map((w) => ({
    ...w,
    text: letterCase === 'lowercase' ? w.text.toLowerCase() : w.text,
  }));

  const buckets: DooreyeWord[][] = [];
  let cursor = 0;
  const targetPerLine = Math.max(1, Math.min(3, Math.ceil(normalized.length / maxLines)));

  while (cursor < normalized.length && buckets.length < maxLines) {
    const remLines = maxLines - buckets.length;
    const remWords = normalized.length - cursor;
    const take =
      remLines === 1
        ? Math.min(3, remWords)
        : Math.min(3, Math.max(1, Math.min(targetPerLine, Math.ceil(remWords / remLines))));
    buckets.push(normalized.slice(cursor, cursor + take));
    cursor += take;
  }
  if (cursor < normalized.length && buckets.length > 0) {
    buckets[buckets.length - 1].push(...normalized.slice(cursor));
  }

  const lines: DooreyeLayoutLine[] = buckets.map((bucket, lineIdx) => {
    const lineScale = LINE_SCALES[Math.min(lineIdx, LINE_SCALES.length - 1)];
    const isBig = lineScale >= 0.99;
    return {
      scale: lineScale,
      words: bucket.map((w, wi) => {
        const isFirstSmall = wi === 0 && bucket.length > 1 && lineScale < 0.99;
        return {
          text: w.text,
          start: w.start,
          end: w.end,
          wordIndex: w.wordIndex,
          scale: isFirstSmall ? lineScale * 0.9 : lineScale,
          weight: isBig ? 800 : 700,
          italic: isFirstSmall,
        };
      }),
    };
  });

  return { lines, alignment };
}

export function computeDooreyeWordState(
  wordStart: number,
  currentTime: number,
  buildDurationSec = 0.35
): { visible: boolean; scale: number; contrast: number } {
  const dt = currentTime - wordStart;
  if (dt < 0) return { visible: false, scale: 0.9, contrast: 0 };
  const p = clamp(dt / Math.max(0.05, buildDurationSec), 0, 1);
  const eased = 1 - Math.pow(1 - p, 2);
  return {
    visible: true,
    scale: 0.9 + 0.1 * eased,
    contrast: 0.35 + 0.65 * eased,
  };
}

export function evaluateDooreyeSway(timeSec: number, amount = 1): { yawDeg: number; pitchDeg: number; rollDeg: number } {
  if (amount <= 0) return { yawDeg: 0, pitchDeg: 0, rollDeg: 0 };
  return {
    yawDeg: Math.sin(timeSec * 0.78) * 3.0 * amount,
    pitchDeg: Math.cos(timeSec * 0.64 + 0.7) * 2.5 * amount,
    rollDeg: Math.sin(timeSec * 0.9 + 1.4) * 1.8 * amount,
  };
}

export function evaluateDooreyeSpin(progress01: number): { yawDeg: number; rollDeg: number; blurAmount: number } {
  const p = clamp(progress01, 0, 1);
  const eased = p < 0.5 ? 4 * p * p * p : 1 - Math.pow(-2 * p + 2, 3) / 2;
  return {
    yawDeg: eased * 135,
    rollDeg: Math.sin(p * Math.PI) * 8,
    blurAmount: Math.sin(p * Math.PI),
  };
}

