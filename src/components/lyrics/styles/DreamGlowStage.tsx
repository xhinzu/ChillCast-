'use client';

import React, { useEffect, useMemo, useState } from 'react';
import type { SyncedLyricLine } from '@/lib/lyrics/providers/types';
import {
  DEFAULT_DREAMGLOW_SETTINGS,
  type DreamGlowMotif,
  type DreamGlowStyleSettings,
  type LyricsFont,
} from '@/lib/lyrics/settings';
import { useBeatEnergy } from '@/hooks/useBeatEnergy';

interface DreamGlowStageProps {
  lines: SyncedLyricLine[];
  activeLineIndex: number;
  activeWordIndex: number;
  effectiveTimeRef?: React.MutableRefObject<number>;
  dreamglowSettings?: DreamGlowStyleSettings;
  font?: LyricsFont;
  textSize?: number;
  trackTitle?: string;
  trackArtist?: string;
  palette?: { highlight?: string; secondary?: string; lyric?: string };
}

const Y2K_GRADIENTS = [
  'radial-gradient(circle at 30% 30%, #f9a8d4 0%, #ec4899 55%, #be185d 100%)',
  'radial-gradient(circle at 70% 35%, #60a5fa 0%, #2563eb 55%, #1e1b4b 100%)',
  'radial-gradient(circle at 50% 45%, #4f46e5 0%, #1e1b4b 60%, #050510 100%)',
  'radial-gradient(circle at 40% 60%, #c084fc 0%, #7c3aed 55%, #2e1065 100%)',
  'radial-gradient(circle at 60% 30%, #2dd4bf 0%, #0284c7 60%, #0f172a 100%)',
  'radial-gradient(circle at 50% 50%, #f472b6 0%, #a855f7 60%, #3b0764 100%)',
];

const MIDNIGHT_GRADIENTS = [
  'radial-gradient(circle at 50% 50%, #312e81 0%, #090914 85%)',
  'radial-gradient(circle at 35% 35%, #581c87 0%, #05050a 85%)',
  'radial-gradient(circle at 65% 40%, #1e3a8a 0%, #060812 85%)',
];

const PASTEL_GRADIENTS = [
  'radial-gradient(circle at 35% 35%, #fbcfe8 0%, #f472b6 70%, #db2777 100%)',
  'radial-gradient(circle at 65% 40%, #ddd6fe 0%, #a78bfa 70%, #7c3aed 100%)',
  'radial-gradient(circle at 50% 50%, #bae6fd 0%, #38bdf8 70%, #0284c7 100%)',
];

const AUTO_MOTIF_SEQUENCE: Exclude<DreamGlowMotif, 'auto'>[] = [
  'glow_text',
  'cross_axis',
  'orbit_ring',
  'eye_lens',
  'wave_ribbon',
  'imessage_chat',
];

export default function DreamGlowStage({
  lines,
  activeLineIndex,
  activeWordIndex,
  effectiveTimeRef,
  dreamglowSettings = DEFAULT_DREAMGLOW_SETTINGS,
  textSize = 100,
  trackTitle = 'MyuJiku',
  trackArtist = 'Unknown Artist',
  palette,
}: DreamGlowStageProps) {
  const ds = { ...DEFAULT_DREAMGLOW_SETTINGS, ...dreamglowSettings };
  const beatEnergy = useBeatEnergy();
  const [reducedMotion, setReducedMotion] = useState(false);
  const [revealedCount, setRevealedCount] = useState(999);

  useEffect(() => {
    if (typeof window === 'undefined' || !window.matchMedia) return;
    const mq = window.matchMedia('(prefers-reduced-motion: reduce)');
    const update = () => setReducedMotion(mq.matches);
    update();
    mq.addEventListener?.('change', update);
    return () => mq.removeEventListener?.('change', update);
  }, []);

  const currentLine = activeLineIndex >= 0 ? lines[activeLineIndex] : undefined;
  const prevLine = activeLineIndex > 0 ? lines[activeLineIndex - 1] : undefined;
  const nextLine = activeLineIndex >= 0 ? lines[activeLineIndex + 1] : undefined;

  useEffect(() => {
    if (!currentLine) {
      queueMicrotask(() => setRevealedCount(999));
      return;
    }
    const words = currentLine.text.trim().split(/\s+/).filter(Boolean);
    if (words.length <= 1) {
      queueMicrotask(() => setRevealedCount(words.length));
      return;
    }
    let raf = 0;
    const update = () => {
      if (effectiveTimeRef && currentLine.words && currentLine.words.length > 0) {
        const t = effectiveTimeRef.current;
        let c = 0;
        for (const w of currentLine.words) {
          if (t >= w.start) c++;
        }
        setRevealedCount(Math.max(1, c));
      } else if (activeWordIndex >= 0) {
        setRevealedCount(Math.max(1, activeWordIndex + 1));
      } else if (effectiveTimeRef) {
        const start = currentLine.start;
        const end = nextLine ? nextLine.start : currentLine.end || start + 3.0;
        const span = Math.max(0.5, Math.min(4.0, end - start));
        const p = Math.max(0, Math.min(1, (effectiveTimeRef.current - start) / (span * 0.85)));
        setRevealedCount(Math.max(1, Math.ceil(p * words.length)));
      }
      raf = requestAnimationFrame(update);
    };
    raf = requestAnimationFrame(update);
    return () => cancelAnimationFrame(raf);
  }, [currentLine, nextLine, activeWordIndex, effectiveTimeRef]);

  const rawText = currentLine?.text || trackTitle;
  const formattedText = ds.letterCase === 'lowercase' ? rawText.toLowerCase() : rawText;
  const words = useMemo(() => formattedText.trim().split(/\s+/).filter(Boolean), [formattedText]);
  const visibleWords = words.slice(0, Math.max(1, revealedCount));
  const displayPhrase = visibleWords.join(' ') || formattedText;

  const prevFormatted = prevLine
    ? ds.letterCase === 'lowercase'
      ? prevLine.text.toLowerCase()
      : prevLine.text
    : trackArtist;

  const lineIdxSafe = Math.max(0, activeLineIndex);
  const activeMotif: Exclude<DreamGlowMotif, 'auto'> =
    ds.motifMode === 'auto'
      ? AUTO_MOTIF_SEQUENCE[lineIdxSafe % AUTO_MOTIF_SEQUENCE.length]
      : ds.motifMode;

  const bgGradient = useMemo(() => {
    if (ds.paletteTheme === 'cover' && palette) {
      const h = palette.highlight || '#ec4899';
      const s = palette.secondary || '#3b82f6';
      return `radial-gradient(circle at 40% 40%, ${h} 0%, ${s} 65%, #090914 100%)`;
    }
    const list =
      ds.paletteTheme === 'midnight_neon'
        ? MIDNIGHT_GRADIENTS
        : ds.paletteTheme === 'pastel_pop'
        ? PASTEL_GRADIENTS
        : Y2K_GRADIENTS;
    return list[lineIdxSafe % list.length];
  }, [ds.paletteTheme, palette, lineIdxSafe]);

  const scale = Math.max(0.7, Math.min(1.5, textSize / 100));
  const glowPx = Math.round(((ds.glowIntensity ?? 75) / 100) * 28);
  const pulse =
    ds.kineticMotion && !reducedMotion ? 1 + Math.max(0, beatEnergy - 0.35) * 0.08 : 1;

  const glowShadow = ds.chromaticEcho
    ? `0 0 ${glowPx}px rgba(255,255,255,0.9), -3px 0 ${Math.round(glowPx * 0.4)}px rgba(96,165,250,0.65), 3px 0 ${Math.round(glowPx * 0.4)}px rgba(244,114,182,0.65)`
    : `0 0 ${glowPx}px rgba(255,255,255,0.9)`;

  // iMessage Chat motif (uses clean light gray background like 00:09 in Video-14814.mp4)
  if (activeMotif === 'imessage_chat') {
    return (
      <div className="relative flex-1 self-stretch w-full h-full min-h-[340px] bg-[#f4f4f6] flex flex-col justify-center items-center p-6 sm:p-10 overflow-hidden select-none">
        <div className="sr-only" aria-live="polite">{rawText}</div>
        <div className="w-full max-w-lg space-y-4">
          <div className="flex justify-start">
            <div className="px-5 py-3 rounded-3xl rounded-bl-md bg-[#e5e5ea] text-zinc-800 text-base sm:text-xl font-medium shadow-sm max-w-[80%]">
              {prevFormatted || '...'}
            </div>
          </div>
          <div className="flex justify-end">
            <div
              className="px-6 py-3.5 rounded-3xl rounded-br-md bg-[#007aff] text-white font-semibold shadow-md max-w-[82%] transition-transform duration-150"
              style={{
                fontSize: `${1.45 * scale}rem`,
                transform: `scale(${pulse})`,
              }}
            >
              {displayPhrase}
            </div>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div
      className="relative flex-1 self-stretch w-full h-full min-h-[340px] flex items-center justify-center overflow-hidden select-none p-6"
      style={{
        background: activeMotif === 'eye_lens' ? '#07060d' : bgGradient,
      }}
    >
      <div className="sr-only" aria-live="polite">{rawText}</div>

      {/* Subtle Starry Specks */}
      {ds.showStars && (
        <div
          className="pointer-events-none absolute inset-0 opacity-45"
          style={{
            backgroundImage:
              'radial-gradient(1.5px 1.5px at 20% 25%, #fff 100%, transparent), radial-gradient(1.5px 1.5px at 78% 18%, #fff 100%, transparent), radial-gradient(1px 1px at 45% 75%, #fff 100%, transparent), radial-gradient(1.5px 1.5px at 85% 68%, #fff 100%, transparent), radial-gradient(1px 1px at 14% 72%, #fff 100%, transparent)',
          }}
        />
      )}

      {/* Motif: Wave Ribbon */}
      {activeMotif === 'wave_ribbon' && (
        <svg viewBox="0 0 1200 400" preserveAspectRatio="none" className="pointer-events-none absolute inset-x-0 top-1/2 -translate-y-1/2 w-full h-44 opacity-45">
          <path d="M0 120 Q 300 40 600 120 T 1200 120 L 1200 280 Q 900 350 600 280 T 0 280 Z" fill="#0f172a" />
        </svg>
      )}

      {/* Motif: Eye Lens Aperture */}
      {activeMotif === 'eye_lens' && (
        <div
          className="pointer-events-none absolute w-[86%] max-w-2xl h-56 sm:h-72 rounded-[100%] border border-purple-300/35"
          style={{
            background: bgGradient,
            boxShadow: `0 0 ${glowPx * 1.6}px rgba(168, 85, 247, 0.55)`,
          }}
        />
      )}

      {/* Motif: Orbit Ring (repeated glowing word ring around center phrase) */}
      {activeMotif === 'orbit_ring' && (
        <div
          className={`pointer-events-none absolute w-72 h-72 sm:w-96 sm:h-96 rounded-full flex items-center justify-center ${
            ds.kineticMotion && !reducedMotion ? 'animate-[spin_18s_linear_infinite]' : ''
          }`}
        >
          {Array.from({ length: 8 }).map((_, i) => {
            const deg = (i / 8) * 360;
            const ringWord = words[words.length - 1] || 'forever';
            return (
              <span
                key={i}
                className="absolute text-lg sm:text-2xl font-bold tracking-wider text-white/55"
                style={{
                  transform: `rotate(${deg}deg) translateY(-135px)`,
                  textShadow: `0 0 ${Math.round(glowPx * 0.6)}px rgba(165, 180, 252, 0.8)`,
                }}
              >
                {ringWord}
              </span>
            );
          })}
        </div>
      )}

      {/* Motif: Cross Axis (hero word + vertical trailing phrase) */}
      {activeMotif === 'cross_axis' ? (
        <div
          className="relative z-20 flex flex-col items-center justify-center gap-3 text-center transition-transform duration-150"
          style={{ transform: `scale(${pulse})` }}
        >
          <h2
            className="font-bold tracking-tight text-white leading-none"
            style={{
              fontSize: `${3.2 * scale}rem`,
              textShadow: glowShadow,
            }}
          >
            {visibleWords[visibleWords.length - 1] || displayPhrase}
          </h2>
          {prevFormatted && (
            <p
              className="text-sm sm:text-base font-medium text-white/80 tracking-wide"
              style={{
                writingMode: 'vertical-rl',
                transform: 'rotate(180deg)',
                maxHeight: '140px',
                textShadow: glowShadow,
              }}
            >
              {prevFormatted}
            </p>
          )}
        </div>
      ) : (
        /* Default Glowing Kinetic Text */
        <div
          className="relative z-20 max-w-2xl text-center transition-transform duration-150"
          style={{ transform: `scale(${pulse})` }}
        >
          <h2
            className="font-bold tracking-tight text-white leading-[1.12] break-words"
            style={{
              fontSize: `${2.8 * scale}rem`,
              textShadow: glowShadow,
            }}
          >
            {displayPhrase}
          </h2>
        </div>
      )}
    </div>
  );
}

