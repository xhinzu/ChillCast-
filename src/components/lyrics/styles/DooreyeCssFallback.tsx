'use client';

import React, { useEffect, useState } from 'react';
import {
  computeDooreyeWordState,
  evaluateDooreyeSpin,
  evaluateDooreyeSway,
  lerpHex,
  type DooreyeBlockLayout,
} from '@/lib/lyrics/dooreye-engine';
import type { DooreyeStyleSettings } from '@/lib/lyrics/settings';
import { getWordChromaInfo } from '@/lib/lyrics/chroma';

interface DooreyeCssFallbackProps {
  layout: DooreyeBlockLayout;
  bgHex: string;
  textHex: string;
  currentTimeRef: React.MutableRefObject<number>;
  fontFamily: string;
  textSizePct: number;
  settings: DooreyeStyleSettings;
  cameraMovementEnabled: boolean;
  reducedMotion: boolean;
  chromaEnabled: boolean;
  chromaVividness: number;
  trackId?: string;
  spinState: { active: boolean; progress: number };
}

const RING_COPIES = [
  { yaw: -62, pitch: 0 },
  { yaw: 62, pitch: 0 },
  { yaw: 0, pitch: 44 },
  { yaw: 0, pitch: -44 },
  { yaw: -48, pitch: 38 },
  { yaw: 48, pitch: 38 },
  { yaw: -48, pitch: -38 },
  { yaw: 48, pitch: -38 },
];

export default function DooreyeCssFallback({
  layout,
  bgHex,
  textHex,
  currentTimeRef,
  fontFamily,
  textSizePct,
  settings,
  cameraMovementEnabled,
  reducedMotion,
  chromaEnabled,
  chromaVividness,
  trackId,
  spinState,
}: DooreyeCssFallbackProps) {
  const [tickTime, setTickTime] = useState(0);
  const [sway, setSway] = useState({ yawDeg: 0, pitchDeg: 0, rollDeg: 0 });

  useEffect(() => {
    let raf = 0;
    const loop = (now: number) => {
      if (typeof document === 'undefined' || !document.hidden) {
        setTickTime(currentTimeRef.current);
        if (cameraMovementEnabled && !reducedMotion && settings.cameraSway > 0) {
          setSway(evaluateDooreyeSway(now / 1000, settings.cameraSway));
        } else {
          setSway({ yawDeg: 0, pitchDeg: 0, rollDeg: 0 });
        }
      }
      raf = requestAnimationFrame(loop);
    };
    raf = requestAnimationFrame(loop);
    return () => cancelAnimationFrame(raf);
  }, [currentTimeRef, cameraMovementEnabled, reducedMotion, settings.cameraSway]);

  const scale = Math.max(0.7, Math.min(1.5, textSizePct / 100));
  const spin =
    cameraMovementEnabled && !reducedMotion && settings.spinTransition && spinState.active
      ? evaluateDooreyeSpin(spinState.progress)
      : { yawDeg: 0, rollDeg: 0, blurAmount: 0 };

  const renderBlock = (opacity = 1) => (
    <div
      className={`flex flex-col gap-0.5 ${layout.alignment === 'center' ? 'items-center text-center' : 'items-start text-left'}`}
      style={{ fontFamily, opacity }}
    >
      {layout.lines.map((line, li) => (
        <div key={li} className="flex flex-wrap items-baseline gap-x-2 leading-[1.02]">
          {line.words.map((w, wi) => {
            const vs = computeDooreyeWordState(w.start, tickTime, 0.35);
            if (!vs.visible) return null;
            const target = chromaEnabled
              ? getWordChromaInfo(trackId, li, w.wordIndex, chromaVividness).hex
              : textHex;
            return (
              <span
                key={`${li}-${wi}-${w.text}`}
                style={{
                  fontSize: `${2.7 * line.scale * scale}rem`,
                  fontWeight: w.weight,
                  fontStyle: w.italic ? 'italic' : 'normal',
                  color: lerpHex(bgHex, target, vs.contrast),
                  transform: `scale(${vs.scale})`,
                  display: 'inline-block',
                }}
              >
                {w.text}
              </span>
            );
          })}
        </div>
      ))}
    </div>
  );

  const vigPct = (settings.vignetteStrength ?? 85) / 100;

  return (
    <div
      className="relative w-full h-full overflow-hidden flex items-center justify-center"
      style={{
        backgroundColor: bgHex,
        perspective: `${Math.round(760 - (settings.fovDeg - 100) * 3)}px`,
      }}
    >
      <div
        className="relative w-full h-full flex items-center justify-center"
        style={{
          transformStyle: 'preserve-3d',
          transform: `rotateY(${sway.yawDeg + spin.yawDeg}deg) rotateX(${sway.pitchDeg}deg) rotateZ(${sway.rollDeg + spin.rollDeg}deg)`,
          filter: spin.blurAmount > 0.05 ? `blur(${(spin.blurAmount * 3).toFixed(1)}px)` : undefined,
        }}
      >
        <div className="relative z-20 max-w-[44%]">{renderBlock(1)}</div>

        {settings.showCopies &&
          RING_COPIES.map((pos, idx) => (
            <div
              key={idx}
              aria-hidden="true"
              className="absolute pointer-events-none max-w-[34%]"
              style={{
                transform: `rotateY(${pos.yaw}deg) rotateX(${pos.pitch}deg) translateZ(-220px) scale(0.48)`,
                opacity: 0.72,
              }}
            >
              {renderBlock(0.9)}
            </div>
          ))}
      </div>

      {/* Strong Peephole Vignette */}
      <div
        className="pointer-events-none absolute inset-0 z-30"
        style={{
          background: `radial-gradient(circle at 50% 50%, transparent 28%, rgba(0, 0, 0, ${(0.95 * vigPct).toFixed(2)}) 100%)`,
        }}
      />
    </div>
  );
}

