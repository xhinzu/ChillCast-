'use client';

import React, { useEffect, useMemo, useRef, useState } from 'react';
import dynamic from 'next/dynamic';
import type { SyncedLyricLine } from '@/lib/lyrics/providers/types';
import {
  buildCollageTimeline,
  COLLAGE_SCENE_CATALOG,
  findActiveCollageCue,
  getCollagePalette,
  resolveFontFamilyForKind,
  type CollageSceneCue,
  type CollageTransitionType,
} from '@/lib/lyrics/collage-director';
import {
  DEFAULT_COLLAGE_SETTINGS,
  type CollageStyleSettings,
  type LyricsQuality,
} from '@/lib/lyrics/settings';
import { FlashBudget } from '@/lib/lyrics/visuals/effects/FlashBudget';
import { useBeatEnergy } from '@/hooks/useBeatEnergy';
import { findEmojisInText, StyledLyricEmoji } from '@/components/lyrics/visuals/StyledLyricEmoji';

const CollageScenesA = dynamic(() => import('./collage/CollageScenesA'), { ssr: false });
const CollageScenesB = dynamic(() => import('./collage/CollageScenesB'), { ssr: false });
const CollageScenesC = dynamic(() => import('./collage/CollageScenesC'), { ssr: false });

interface CollageStageProps {
  lines: SyncedLyricLine[];
  activeLineIndex: number;
  effectiveTimeRef?: React.MutableRefObject<number>;
  collageSettings?: CollageStyleSettings;
  quality?: LyricsQuality;
  textSize?: number;
  trackId?: string;
  trackTitle?: string;
  trackArtist?: string;
  artworkUrl?: string;
  palette?: { highlight?: string; secondary?: string; lyric?: string };
  isInstrumental?: boolean;
}

function renderScenePack(
  cue: CollageSceneCue,
  progress: number,
  cs: CollageStyleSettings,
  quality: LyricsQuality,
  textSizePct: number,
  artworkUrl?: string
) {
  const fontFamily = resolveFontFamilyForKind(cue.fontKind, cs.fontSet);
  const props = {
    templateId: cue.templateId,
    phrase: cue.phrase.text,
    words: cue.phrase.words,
    progress,
    duration: cue.phrase.duration,
    seed: cue.seed,
    palette: cue.palette,
    tags: cue.matchedTag ? [cue.matchedTag] : [],
    intensity: cs.intensity,
    quality,
    variant: cue.phrase.variant,
    fontFamily,
    textSizePct,
    artworkUrl,
    coverArtInScenes: cs.coverArtInScenes,
  };
  if (cue.pack === 'A') return <CollageScenesA {...props} />;
  if (cue.pack === 'B') return <CollageScenesB {...props} />;
  return <CollageScenesC {...props} />;
}

export default function CollageStage({
  lines,
  activeLineIndex,
  effectiveTimeRef,
  collageSettings = DEFAULT_COLLAGE_SETTINGS,
  quality = 'auto',
  textSize = 100,
  trackId,
  trackTitle = 'MyuJiku',
  trackArtist = 'Unknown Artist',
  artworkUrl,
  palette,
  isInstrumental = false,
}: CollageStageProps) {
  const localTimeRef = useRef(0);
  const timeRef = effectiveTimeRef || localTimeRef;
  const flashBudgetRef = useRef(new FlashBudget());
  const beatEnergy = useBeatEnergy();

  const [reducedMotion, setReducedMotion] = useState(false);
  const [activeCue, setActiveCue] = useState<CollageSceneCue | null>(null);
  const [nextCue, setNextCue] = useState<CollageSceneCue | null>(null);
  const [progress, setProgress] = useState(0);
  const [cutFx, setCutFx] = useState<{ type: CollageTransitionType; flash: boolean; shakeX: number; shakeY: number }>({
    type: 'hard',
    flash: false,
    shakeX: 0,
    shakeY: 0,
  });

  const cs: CollageStyleSettings = {
    ...DEFAULT_COLLAGE_SETTINGS,
    ...collageSettings,
    enabledCategories: {
      ...DEFAULT_COLLAGE_SETTINGS.enabledCategories,
      ...(collageSettings?.enabledCategories || {}),
    },
  };

  // Load open-licensed fonts ONLY when Collage is active
  useEffect(() => {
    if (typeof document === 'undefined') return;
    if (!document.getElementById('myujiku-collage-fonts')) {
      const link = document.createElement('link');
      link.id = 'myujiku-collage-fonts';
      link.rel = 'stylesheet';
      link.href =
        'https://fonts.googleapis.com/css2?family=Archivo+Black&family=Anton&family=Caveat:wght@700&family=Cormorant+Garamond:ital,wght@0,700;1,700&family=Press+Start+2P&family=Space+Mono:wght@700&family=Unbounded:wght@800&display=swap';
      document.head.appendChild(link);
    }
  }, []);

  useEffect(() => {
    if (typeof window === 'undefined' || !window.matchMedia) return;
    const mq = window.matchMedia('(prefers-reduced-motion: reduce)');
    const update = () => setReducedMotion(mq.matches);
    update();
    mq.addEventListener?.('change', update);
    return () => mq.removeEventListener?.('change', update);
  }, []);

  const effectiveIntensity = reducedMotion ? 'calm' : cs.intensity;

  const timeline = useMemo(
    () =>
      buildCollageTimeline(lines, {
        trackId,
        trackTitle,
        seed: cs.seed,
        maxWordsPerPhrase: cs.maxWordsPerPhrase,
        intensity: effectiveIntensity,
        paletteMode: cs.paletteMode,
        titleCard: cs.titleCard,
        enabledCategories: cs.enabledCategories,
        reducedMotion,
        coverPalette: palette,
      }),
    [
      lines,
      trackId,
      trackTitle,
      cs.seed,
      cs.maxWordsPerPhrase,
      effectiveIntensity,
      cs.paletteMode,
      cs.titleCard,
      cs.enabledCategories,
      reducedMotion,
      palette,
    ]
  );

  // Sync local time fallback if effectiveTimeRef isn't provided
  useEffect(() => {
    if (!effectiveTimeRef && activeLineIndex >= 0 && lines[activeLineIndex]) {
      localTimeRef.current = lines[activeLineIndex].start + 0.05;
    }
  }, [activeLineIndex, lines, effectiveTimeRef]);

  // Pre-mount & hard-cut loop (pauses when tab is hidden)
  useEffect(() => {
    let raf = 0;
    let lastCueId = '';
    let fpsFrames = 0;
    let fpsLast = performance.now();
    let cutTimeout: ReturnType<typeof setTimeout> | null = null;

    const tick = (now: number) => {
      if (typeof document !== 'undefined' && document.hidden) {
        raf = requestAnimationFrame(tick);
        return;
      }

      const t = timeRef.current;
      const found = findActiveCollageCue(timeline, t, 0.3);

      if (found.active && found.active.id !== lastCueId) {
        lastCueId = found.active.id;
        setActiveCue(found.active);

        const tr = reducedMotion || effectiveIntensity === 'calm' ? 'hard' : found.active.transition;
        const allowFlash =
          tr === 'flash' && flashBudgetRef.current.requestFlash(now).allowed;
        const shakeScale =
          effectiveIntensity === 'chaos' ? 7 : effectiveIntensity === 'normal' ? 3 : 0;

        setCutFx({
          type: tr,
          flash: allowFlash,
          shakeX: shakeScale ? (Math.random() - 0.5) * shakeScale * 2 : 0,
          shakeY: shakeScale ? (Math.random() - 0.5) * shakeScale * 2 : 0,
        });

        if (cutTimeout) clearTimeout(cutTimeout);
        cutTimeout = setTimeout(() => {
          setCutFx({ type: 'hard', flash: false, shakeX: 0, shakeY: 0 });
        }, 120);
      } else if (!found.active && lastCueId !== '') {
        lastCueId = '';
        setActiveCue(null);
      }

      setNextCue(found.next);
      setProgress(found.progress);

      fpsFrames++;
      if (now - fpsLast >= 500) {
        const fps = Math.round((fpsFrames * 1000) / (now - fpsLast));
        if (typeof window !== 'undefined') {
          window.dispatchEvent(new CustomEvent('myujiku_collage_fps', { detail: fps }));
        }
        fpsFrames = 0;
        fpsLast = now;
      }

      raf = requestAnimationFrame(tick);
    };

    raf = requestAnimationFrame(tick);
    return () => {
      cancelAnimationFrame(raf);
      if (cutTimeout) clearTimeout(cutTimeout);
    };
  }, [timeline, timeRef, reducedMotion, effectiveIntensity]);

  // Developer preview template override
  const previewCue: CollageSceneCue | null = useMemo(() => {
    if (!cs.devPreviewTemplate) return null;
    const tpl = COLLAGE_SCENE_CATALOG.find((t) => t.id === cs.devPreviewTemplate);
    if (!tpl) return null;
    const pol = tpl.polarity === 'both' ? 'light' : tpl.polarity;
    return {
      id: `preview-${tpl.id}`,
      phrase: {
        index: 0,
        lineIndex: 0,
        text: activeCue?.phrase.text || 'into the sky',
        words: activeCue?.phrase.words || [{ text: 'into', start: 0, end: 0.4 }, { text: 'the', start: 0.4, end: 0.7 }, { text: 'sky', start: 0.7, end: 1.2 }],
        startTime: 0,
        endTime: 1.2,
        duration: 1.2,
        variant: 'normal',
      },
      templateId: tpl.id,
      category: tpl.category,
      pack: tpl.pack,
      polarity: pol,
      fontKind: tpl.fontKind,
      palette: getCollagePalette(pol, cs.paletteMode, 1, cs.seed, palette),
      matchedTag: tpl.tags[0] || null,
      transition: 'hard',
      seed: cs.seed,
      fullLineText: activeCue?.fullLineText || 'fall into the sky',
    };
  }, [cs.devPreviewTemplate, cs.paletteMode, cs.seed, palette, activeCue]);

  const displayCue = previewCue || activeCue;
  const beatBoost =
    cs.beatSync && !reducedMotion && effectiveIntensity !== 'calm'
      ? Math.max(0, beatEnergy - 0.55) * 8
      : 0;

  const transformStyle: React.CSSProperties = {
    transform:
      cutFx.type === 'zoom_punch'
        ? `scale(1.12) translate(${cutFx.shakeX}px, ${cutFx.shakeY}px)`
        : cutFx.type === 'whip_pan'
        ? `translateX(-4%) translate(${cutFx.shakeX}px, ${cutFx.shakeY}px)`
        : `translate(${cutFx.shakeX + (beatBoost ? Math.sin(progress * 24) * beatBoost * 0.5 : 0)}px, ${cutFx.shakeY}px)`,
    filter:
      cutFx.type === 'glitch' && cs.glitchAmount > 0 && !reducedMotion
        ? `hue-rotate(${Math.round((cs.glitchAmount / 100) * 90)}deg) contrast(1.2)`
        : cutFx.type === 'whip_pan'
        ? 'blur(2px)'
        : undefined,
  };

  return (
    <div className="relative w-full h-full min-h-[340px] overflow-hidden select-none bg-black">
      {/* Screen-reader live region */}
      <div className="sr-only" aria-live="polite">
        {displayCue?.fullLineText || trackTitle}
      </div>

      {/* Active Scene */}
      <div className="relative w-full h-full transition-transform duration-75" style={transformStyle}>
        {displayCue ? (
          renderScenePack(displayCue, progress, cs, quality, textSize, artworkUrl)
        ) : (
          /* Calm empty / instrumental state */
          <div className="w-full h-full flex flex-col items-center justify-center bg-[#09090b] text-white p-6 text-center gap-2">
            <p className="text-xs uppercase tracking-[0.25em] text-zinc-400">
              {isInstrumental ? 'Instrumental' : 'Collage'}
            </p>
            <h2 className="text-2xl sm:text-4xl font-black tracking-tight">{trackTitle}</h2>
            <p className="text-xs text-zinc-400">{trackArtist}</p>
          </div>
        )}
      </div>

      {/* Pre-mounted Next Scene (~300ms before cut) */}
      {nextCue && !previewCue && (
        <div className="hidden" aria-hidden="true">
          {renderScenePack(nextCue, 0, cs, quality, textSize, artworkUrl)}
        </div>
      )}

      {/* Mini Caption */}
      {cs.miniCaption && displayCue && (
        <div className="pointer-events-none absolute top-3 left-1/2 -translate-x-1/2 z-30 px-3 py-0.5 rounded-full bg-black/45 backdrop-blur-sm text-[10px] font-mono text-white/75 truncate max-w-[82%]">
          {displayCue.phrase.text}
        </div>
      )}

      {/* Style-Matched Lyric Emojis */}
      {cs.showEmojis !== false && displayCue && (() => {
        const emojis = findEmojisInText(displayCue.phrase.text, 2);
        if (emojis.length === 0) return null;
        const isPixelScene =
          displayCue.templateId === 'retro_crt' || displayCue.templateId === 'pixel_tiles_runner';
        return (
          <div className="pointer-events-none absolute bottom-4 right-5 z-30 flex items-center gap-2">
            {emojis.map((em) => (
              <StyledLyricEmoji
                key={em}
                emoji={em}
                variant={isPixelScene ? 'pixel_color' : 'collage'}
                sizePx={isPixelScene ? 32 : 26}
                accentColor={displayCue.palette.accent}
              />
            ))}
          </div>
        );
      })()}

      {/* Soft Photosensitivity-Safe Flash Overlay (<= 0.35 opacity) */}
      {cutFx.flash && (
        <div className="pointer-events-none absolute inset-0 z-40 bg-white opacity-30" />
      )}
    </div>
  );
}
