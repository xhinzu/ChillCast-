'use client';

import React, { useEffect, useMemo, useRef, useState } from 'react';
import dynamic from 'next/dynamic';
import type { SyncedLyricLine } from '@/lib/lyrics/providers/types';
import {
  buildDooreyeGroups,
  findActiveDooreyeGroup,
  getDooreyeBgColor,
  getDooreyeTextColor,
  layoutDooreyeBlock,
} from '@/lib/lyrics/dooreye-engine';
import {
  DEFAULT_DOOREYE_SETTINGS,
  type DooreyeStyleSettings,
  type LyricsFont,
  type LyricsQuality,
} from '@/lib/lyrics/settings';
import DooreyeCssFallback from './DooreyeCssFallback';
import { getEmojiForLyricWord } from '@/lib/lyrics/emojiMap';

const DooreyeWebGLCanvas = dynamic(() => import('./DooreyeWebGLCanvas'), { ssr: false });

interface DooreyeStageProps {
  lines: SyncedLyricLine[];
  activeLineIndex: number;
  effectiveTimeRef?: React.MutableRefObject<number>;
  dooreyeSettings?: DooreyeStyleSettings;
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
  // Canvas 2D ctx.font cannot parse CSS var(...) — always return concrete font names
  const map: Record<LyricsFont, string> = {
    inter: '"Montserrat", "Inter", "Segoe UI", Arial, sans-serif',
    nunito: '"Nunito", "Montserrat", sans-serif',
    newsreader: '"Newsreader", Georgia, serif',
    arimo: '"Arimo", Arial, sans-serif',
    nunito_sans: '"Nunito Sans", "Montserrat", sans-serif',
    jost: '"Jost", "Montserrat", sans-serif',
    playfair: '"Playfair Display", Georgia, serif',
  };
  return (font && map[font]) || '"Montserrat", "Segoe UI", Arial, sans-serif';
}

export default function DooreyeStage({
  lines,
  activeLineIndex,
  effectiveTimeRef,
  dooreyeSettings = DEFAULT_DOOREYE_SETTINGS,
  quality = 'auto',
  font = 'inter',
  textSize = 100,
  cameraMovementEnabled = true,
  chromaEnabled = false,
  chromaVividness = 80,
  trackId,
  palette,
}: DooreyeStageProps) {
  const localTimeRef = useRef(0);
  const timeRef = effectiveTimeRef || localTimeRef;

  const [webglFailed, setWebglFailed] = useState(false);
  const [reducedMotion, setReducedMotion] = useState(false);
  const [activeGroupIdx, setActiveGroupIdx] = useState<number>(-1);
  const [isInstrumentalGap, setIsInstrumentalGap] = useState(false);
  const [spinState, setSpinState] = useState<{ active: boolean; progress: number }>({
    active: false,
    progress: 0,
  });

  const ds = { ...DEFAULT_DOOREYE_SETTINGS, ...dooreyeSettings };

  useEffect(() => {
    if (typeof document === 'undefined') return;
    if (!document.getElementById('myujiku-dooreye-montserrat')) {
      const link = document.createElement('link');
      link.id = 'myujiku-dooreye-montserrat';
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

  const groups = useMemo(() => buildDooreyeGroups(lines), [lines]);

  useEffect(() => {
    if (!effectiveTimeRef && activeLineIndex >= 0 && lines[activeLineIndex]) {
      localTimeRef.current = lines[activeLineIndex].start + 0.05;
    }
  }, [activeLineIndex, lines, effectiveTimeRef]);

  useEffect(() => {
    let raf = 0;
    let lastGIdx = -999;
    let lastGap = false;
    let lastSpinActive = false;

    const tick = () => {
      const t = timeRef.current;
      const found = findActiveDooreyeGroup(groups, t, 0.28);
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
  }, [groups, timeRef]);

  const activeGroup = useMemo(
    () => (activeGroupIdx >= 0 ? groups[activeGroupIdx] || null : null),
    [groups, activeGroupIdx]
  );

  const layout = useMemo(() => {
    const words = (activeGroup?.words || []).map((w) => {
      if (ds.showEmojis === false) return w;
      const em = getEmojiForLyricWord(w.text);
      return em ? { ...w, text: `${w.text} ${em}` } : w;
    });
    return layoutDooreyeBlock(words, {
      maxLines: ds.maxLines,
      letterCase: ds.letterCase,
      alignment: ds.alignment,
    });
  }, [activeGroup, ds.maxLines, ds.letterCase, ds.alignment, ds.showEmojis]);

  const colorIdx = isInstrumentalGap ? Math.max(0, activeGroupIdx) + 1 : Math.max(0, activeGroupIdx);
  const bgHex = useMemo(
    () =>
      getDooreyeBgColor(colorIdx, ds.colorMode, trackId, {
        singleColor: ds.singleColor,
        coverPalette: palette,
      }),
    [colorIdx, ds.colorMode, trackId, ds.singleColor, palette]
  );

  const textHex = useMemo(() => getDooreyeTextColor(bgHex, ds.textColorMode), [bgHex, ds.textColorMode]);
  const fontFamily = useMemo(() => resolveFontFamily(font), [font]);
  const useCssFallback = quality === 'low' || webglFailed;

  return (
    <div className="relative flex-1 self-stretch w-full h-full min-h-[340px] overflow-hidden select-none">
      <div className="sr-only" aria-live="polite">
        {activeGroup?.rawText || ''}
      </div>

      {useCssFallback ? (
        <DooreyeCssFallback
          layout={layout}
          bgHex={bgHex}
          textHex={textHex}
          currentTimeRef={timeRef}
          fontFamily={fontFamily}
          textSizePct={textSize}
          settings={ds}
          cameraMovementEnabled={cameraMovementEnabled}
          reducedMotion={reducedMotion}
          chromaEnabled={chromaEnabled}
          chromaVividness={chromaVividness}
          trackId={trackId}
          spinState={spinState}
        />
      ) : (
        <DooreyeWebGLCanvas
          layout={layout}
          bgHex={bgHex}
          textHex={textHex}
          groupKey={`${trackId || 't'}-${activeGroupIdx}-${isInstrumentalGap ? 'gap' : 'vox'}`}
          currentTimeRef={timeRef}
          fontFamily={fontFamily}
          textSizePct={textSize}
          settings={ds}
          quality={quality}
          cameraMovementEnabled={cameraMovementEnabled}
          reducedMotion={reducedMotion}
          chromaEnabled={chromaEnabled}
          chromaVividness={chromaVividness}
          trackId={trackId}
          spinState={spinState}
          onWebglFailed={() => setWebglFailed(true)}
        />
      )}
    </div>
  );
}

