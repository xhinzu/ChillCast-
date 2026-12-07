'use client';

import React, { useEffect, useMemo, useRef, useState } from 'react';
import dynamic from 'next/dynamic';
import type { SyncedLyricLine } from '@/lib/lyrics/providers/types';
import {
  buildFisheyeGroups,
  findActiveFisheyeGroup,
  getGroupBackgroundColor,
  getReadableTextColor,
  layoutTextBlock,
} from '@/lib/lyrics/fisheye-sphere';
import {
  DEFAULT_FISHEYE_SETTINGS,
  type FisheyeStyleSettings,
  type LyricsFont,
  type LyricsQuality,
} from '@/lib/lyrics/settings';
import FisheyeCssFallback from './FisheyeCssFallback';

const FisheyeWebGLCanvas = dynamic(() => import('./FisheyeWebGLCanvas'), {
  ssr: false,
});

interface FisheyeStageProps {
  lines: SyncedLyricLine[];
  activeLineIndex: number;
  activeWordIndex: number;
  effectiveTimeRef?: React.MutableRefObject<number>;
  fisheyeSettings?: FisheyeStyleSettings;
  quality?: LyricsQuality;
  font?: LyricsFont;
  textSize?: number;
  cameraMovementEnabled?: boolean;
  chromaEnabled?: boolean;
  chromaVividness?: number;
  trackId?: string;
  palette?: { highlight?: string; secondary?: string; lyric?: string };
}

function resolveFontFamily(font?: LyricsFont): string {
  if (!font || font === 'inter') {
    return '"Montserrat", var(--font-jost, sans-serif), var(--font-inter, sans-serif)';
  }
  const map: Record<LyricsFont, string> = {
    inter: '"Montserrat", var(--font-inter, sans-serif)',
    nunito: 'var(--font-nunito, sans-serif)',
    newsreader: 'var(--font-newsreader, serif)',
    arimo: 'var(--font-arimo, sans-serif)',
    nunito_sans: 'var(--font-nunito-sans, sans-serif)',
    jost: 'var(--font-jost, sans-serif)',
    playfair: 'var(--font-playfair, serif)',
  };
  return map[font] || '"Montserrat", sans-serif';
}

export default function FisheyeStage({
  lines,
  activeLineIndex,
  effectiveTimeRef,
  fisheyeSettings = DEFAULT_FISHEYE_SETTINGS,
  quality = 'auto',
  font = 'inter',
  textSize = 100,
  cameraMovementEnabled = true,
  chromaEnabled = false,
  chromaVividness = 80,
  trackId,
  palette,
}: FisheyeStageProps) {
  const localTimeRef = useRef(0);
  const timeRef = effectiveTimeRef || localTimeRef;

  const [webglFailed, setWebglFailed] = useState(false);
  const [reducedMotion, setReducedMotion] = useState(false);
  const [activeGroupIdx, setActiveGroupIdx] = useState<number>(-1);
  const [isInstrumentalGap, setIsInstrumentalGap] = useState<boolean>(false);
  const [spinState, setSpinState] = useState<{ active: boolean; progress: number }>({
    active: false,
    progress: 0,
  });

  const fs = {
    ...DEFAULT_FISHEYE_SETTINGS,
    ...fisheyeSettings,
    tuning: { ...DEFAULT_FISHEYE_SETTINGS.tuning, ...(fisheyeSettings?.tuning || {}) },
  };

  // Load open-licensed Montserrat font ONLY when Fisheye style is mounted
  useEffect(() => {
    if (typeof document === 'undefined') return;
    if (!document.getElementById('myujiku-fisheye-montserrat')) {
      const link = document.createElement('link');
      link.id = 'myujiku-fisheye-montserrat';
      link.rel = 'stylesheet';
      link.href =
        'https://fonts.googleapis.com/css2?family=Montserrat:ital,wght@0,600;0,700;0,800;1,500;1,600&display=swap';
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

  const groups = useMemo(() => buildFisheyeGroups(lines), [lines]);

  // Sync local time fallback if effectiveTimeRef wasn't passed
  useEffect(() => {
    if (!effectiveTimeRef && activeLineIndex >= 0 && lines[activeLineIndex]) {
      localTimeRef.current = lines[activeLineIndex].start + 0.05;
    }
  }, [activeLineIndex, lines, effectiveTimeRef]);

  // Track active group & spin transition at 60fps without rebuilding layout every frame
  useEffect(() => {
    let raf = 0;
    const spinSec = Math.max(0.12, (fs.tuning.spinDurationMs ?? 300) / 1000);
    let lastGIdx = -999;
    let lastGap = false;
    let lastSpinActive = false;

    const tick = () => {
      const t = timeRef.current;
      const found = findActiveFisheyeGroup(groups, t, spinSec);

      // Swap group/color at the spin peak (0.5) when spinning
      const nextIdx = found.group ? found.group.groupIndex : -1;
      if (nextIdx !== lastGIdx) {
        lastGIdx = nextIdx;
        setActiveGroupIdx(nextIdx);
      }
      if (found.isInstrumentalGap !== lastGap) {
        lastGap = found.isInstrumentalGap;
        setIsInstrumentalGap(found.isInstrumentalGap);
      }
      if (found.inSpinWindow || lastSpinActive) {
        lastSpinActive = found.inSpinWindow;
        setSpinState({ active: found.inSpinWindow, progress: found.spinProgress });
      }
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [groups, timeRef, fs.tuning.spinDurationMs]);

  const activeGroup = useMemo(
    () => (activeGroupIdx >= 0 ? groups[activeGroupIdx] || null : null),
    [groups, activeGroupIdx]
  );

  const layout = useMemo(
    () =>
      layoutTextBlock(activeGroup?.words || [], {
        maxLines: fs.maxLines,
        hyphenate: fs.hyphenate,
        letterCase: fs.letterCase,
        alignment: fs.alignment,
      }),
    [activeGroup, fs.maxLines, fs.hyphenate, fs.letterCase, fs.alignment]
  );

  const colorIndex = isInstrumentalGap ? Math.max(0, activeGroupIdx) + 1 : Math.max(0, activeGroupIdx);
  const bgHex = useMemo(
    () =>
      getGroupBackgroundColor(colorIndex, fs.colorMode, trackId, {
        singleColor: fs.singleColor,
        coverPalette: palette,
      }),
    [colorIndex, fs.colorMode, trackId, fs.singleColor, palette]
  );

  const textHex = useMemo(() => getReadableTextColor(bgHex, fs.textColorMode), [bgHex, fs.textColorMode]);
  const fontFamily = useMemo(() => resolveFontFamily(font), [font]);
  const useCssFallback = quality === 'low' || webglFailed;

  const handleFps = useMemo(
    () => (fps: number) => {
      if (typeof window !== 'undefined') {
        window.dispatchEvent(new CustomEvent('myujiku_fisheye_fps', { detail: fps }));
      }
    },
    []
  );

  return (
    <div className="relative flex-1 self-stretch w-full h-full min-h-[340px] overflow-hidden select-none">
      {/* Screen-reader live region */}
      <div className="sr-only" aria-live="polite">
        {activeGroup?.rawText || ''}
      </div>

      {useCssFallback ? (
        <FisheyeCssFallback
          layout={layout}
          bgHex={bgHex}
          textHex={textHex}
          currentTimeRef={timeRef}
          fontFamily={fontFamily}
          textSizePct={textSize}
          settings={fs}
          cameraMovementEnabled={cameraMovementEnabled}
          reducedMotion={reducedMotion}
          chromaEnabled={chromaEnabled}
          chromaVividness={chromaVividness}
          trackId={trackId}
          spinState={spinState}
        />
      ) : (
        <FisheyeWebGLCanvas
          layout={layout}
          bgHex={bgHex}
          textHex={textHex}
          groupKey={`${trackId || 't'}-${activeGroupIdx}-${isInstrumentalGap ? 'gap' : 'vox'}`}
          currentTimeRef={timeRef}
          fontFamily={fontFamily}
          textSizePct={textSize}
          settings={fs}
          quality={quality}
          cameraMovementEnabled={cameraMovementEnabled}
          reducedMotion={reducedMotion}
          chromaEnabled={chromaEnabled}
          chromaVividness={chromaVividness}
          trackId={trackId}
          spinState={spinState}
          onWebglFailed={() => setWebglFailed(true)}
          onFpsUpdate={handleFps}
        />
      )}
    </div>
  );
}
