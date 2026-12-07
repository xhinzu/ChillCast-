'use client';

import React, { useEffect, useState } from 'react';
import {
  computeWordVisualState,
  evaluateSpinTimeline,
  evaluateSway,
  lerpHex,
  type TextBlockLayout,
} from '@/lib/lyrics/fisheye-sphere';
import type { FisheyeStyleSettings } from '@/lib/lyrics/settings';
import { getWordChromaInfo } from '@/lib/lyrics/chroma';

interface FisheyeCssFallbackProps {
  layout: TextBlockLayout;
  bgHex: string;
  textHex: string;
  currentTimeRef: React.MutableRefObject<number>;
  fontFamily: string;
  textSizePct: number;
  settings: FisheyeStyleSettings;
  cameraMovementEnabled: boolean;
  reducedMotion: boolean;
  chromaEnabled: boolean;
  chromaVividness: number;
  trackId?: string;
  spinState: { active: boolean; progress: number };
}

const RING_COPIES = [
  { yaw: -78, pitch: 0 },
  { yaw: 78, pitch: 0 },
  { yaw: 0, pitch: 48 },
  { yaw: 0, pitch: -48 },
  { yaw: -52, pitch: 38 },
  { yaw: 52, pitch: 38 },
  { yaw: -52, pitch: -38 },
  { yaw: 52, pitch: -38 },
];

export default function FisheyeCssFallback({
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
}: FisheyeCssFallbackProps) {
  const [tickTime, setTickTime] = useState(0);
  const [sway, setSway] = useState({ yawDeg: 0, pitchDeg: 0, rollDeg: 0 });

  useEffect(() => {
    let raf = 0;
    const loop = (now: number) => {
      if (typeof document === 'undefined' || !document.hidden) {
        setTickTime(currentTimeRef.current);
        if (cameraMovementEnabled && !reducedMotion && settings.cameraSway > 0) {
          setSway(evaluateSway(now / 1000, settings.cameraSway));
        } else {
          setSway({ yawDeg: 0, pitchDeg: 0, rollDeg: 0 });
        }
      }
      raf = requestAnimationFrame(loop);
    };
    raf = requestAnimationFrame(loop);
    return () => cancelAnimationFrame(raf);
  }, [currentTimeRef, cameraMovementEnabled, reducedMotion, settings.cameraSway]);

  const buildSec = Math.max(0.08, (settings.tuning?.wordBuildMs ?? 350) / 1000);
  const scale = Math.max(0.7, Math.min(1.5, textSizePct / 100));
  const spin =
    cameraMovementEnabled && !reducedMotion && settings.spinTransition && spinState.active
      ? evaluateSpinTimeline(spinState.progress, settings.tuning?.spinAngleDeg ?? 135)
      : { yawDeg: 0, rollDeg: 0, blurAmount: 0, pastPeak: false };

  const renderBlock = (opacity = 1) => (
    <div
      className={`flex flex-col gap-0.5 ${layout.alignment === 'center' ? 'items-center text-center' : 'items-start text-left'}`}
      style={{ fontFamily, opacity }}
    >
      {layout.lines.map((line, li) => (
        <div key={li} className="flex flex-wrap items-baseline gap-x-2 leading-[1.04]">
          {line.words.map((w, wi) => {
            const vs = computeWordVisualState(w.start, tickTime, buildSec, settings.wordBuildIn);
            if (!vs.visible) return null;
            const target = chromaEnabled
              ? getWordChromaInfo(trackId, li, w.wordIndex, chromaVividness).hex
              : textHex;
            return (
              <span
                key={`${li}-${wi}-${w.text}`}
                style={{
                  fontSize: `${2.3 * line.scale * scale}rem`,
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

  const vigPct = (settings.vignetteStrength ?? 45) / 100;

  return (
    <div
      className="relative w-full h-full overflow-hidden flex items-center justify-center"
      style={{
        backgroundColor: bgHex,
        perspective: `${Math.round(780 - (settings.fovDeg - 90) * 3.5)}px`,
      }}
    >
      {/* 3D Sphere Copies + Central Block */}
      <div
        className="relative w-full h-full flex items-center justify-center"
        style={{
          transformStyle: 'preserve-3d',
          transform: `rotateY(${sway.yawDeg + spin.yawDeg}deg) rotateX(${sway.pitchDeg}deg) rotateZ(${sway.rollDeg + spin.rollDeg}deg)`,
          filter: spin.blurAmount > 0.05 ? `blur(${(spin.blurAmount * 3).toFixed(1)}px)` : undefined,
        }}
      >
        {/* Central Block (slightly left of center) */}
        <div
          className="relative z-20 max-w-[42%]"
          style={{
            transform: layout.alignment === 'left' ? 'translateX(-12%) translateZ(0px)' : 'translateZ(0px)',
          }}
        >
          {renderBlock(1)}
        </div>

        {/* Surrounding Ring Copies */}
        {settings.showSurroundingCopies &&
          RING_COPIES.map((pos, idx) => (
            <div
              key={idx}
              aria-hidden="true"
              className="absolute pointer-events-none max-w-[32%]"
              style={{
                transform: `rotateY(${pos.yaw}deg) rotateX(${pos.pitch}deg) translateZ(-260px) scale(0.45)`,
                opacity: 0.62,
              }}
            >
              {renderBlock(0.85)}
            </div>
          ))}
      </div>

      {/* Radial Vignette Overlay */}
      <div
        className="pointer-events-none absolute inset-0 z-30"
        style={{
          background: `radial-gradient(circle at 50% 50%, transparent 18%, rgba(0, 0, 0, ${(0.62 * vigPct).toFixed(2)}) 100%)`,
        }}
      />
    </div>
  );
}

