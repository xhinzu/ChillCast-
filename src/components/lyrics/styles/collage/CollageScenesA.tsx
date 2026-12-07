'use client';

import React, { useEffect, useRef } from 'react';
import { ensureContrastStyle, type CollageSceneRenderProps } from '@/lib/lyrics/collage-director';

export interface ScenePackProps extends CollageSceneRenderProps {
  templateId: string;
}

function ConfettiFallScene({
  phrase,
  progress,
  seed,
  palette,
  intensity,
  quality,
  variant,
  fontFamily,
  textSizePct,
}: CollageSceneRenderProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const contrast = ensureContrastStyle(palette.fg, palette.bg);
  const scale = Math.max(0.7, Math.min(2.0, textSizePct / 100));

  useEffect(() => {
    if (quality === 'low') return;
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const count = intensity === 'chaos' ? 42 : intensity === 'calm' ? 14 : 26;
    const pool = Array.from({ length: count }, (_, i) => ({
      x: ((seed * 17 + i * 73) % 100) / 100,
      y: ((seed * 31 + i * 41) % 100) / 100,
      vy: 0.25 + ((i * 19) % 10) * 0.04,
      size: 6 + (i % 10),
      rot: (i * 0.7) % Math.PI,
      color: i % 3 === 0 ? palette.accent : i % 3 === 1 ? palette.accent2 : '#facc15',
      circle: i % 2 === 0,
    }));

    let raf = 0;
    let t = 0;
    const draw = () => {
      if (document.hidden) {
        raf = requestAnimationFrame(draw);
        return;
      }
      const w = (canvas.width = canvas.clientWidth || 640);
      const h = (canvas.height = canvas.clientHeight || 480);
      ctx.clearRect(0, 0, w, h);
      t += 0.016;
      for (const p of pool) {
        const py = ((p.y + t * p.vy) % 1.1) * h;
        const px = p.x * w + Math.sin(t * 2 + p.rot) * 14;
        ctx.save();
        ctx.translate(px, py);
        ctx.rotate(p.rot + t * 1.4);
        ctx.fillStyle = p.color;
        if (p.circle) {
          ctx.beginPath();
          ctx.arc(0, 0, p.size * 0.5, 0, Math.PI * 2);
          ctx.fill();
        } else {
          ctx.fillRect(-p.size * 0.5, -p.size * 0.5, p.size, p.size);
        }
        ctx.restore();
      }
      raf = requestAnimationFrame(draw);
    };
    raf = requestAnimationFrame(draw);
    return () => cancelAnimationFrame(raf);
  }, [seed, palette.accent, palette.accent2, intensity, quality]);

  return (
    <div className="relative w-full h-full flex items-center justify-center overflow-hidden p-6" style={{ backgroundColor: palette.bg }}>
      {quality !== 'low' && <canvas ref={canvasRef} className="absolute inset-0 w-full h-full pointer-events-none" />}
      <svg viewBox="0 0 400 260" className="absolute inset-0 w-full h-full opacity-25 pointer-events-none" fill="none" stroke={palette.accent} strokeWidth="3">
        <path d="M20 40 Q 90 10, 150 60 T 290 45 T 380 70" />
        <path d="M10 210 Q 110 170, 210 220 T 390 190" stroke={palette.accent2} />
      </svg>
      <h2
        className="relative z-10 font-black tracking-tight text-center leading-none max-w-[85%] break-words"
        style={{
          fontFamily,
          color: contrast.color,
          textShadow: contrast.textShadow,
          fontSize: `${3.2 * scale}rem`,
          transform: variant === 'quick' ? undefined : `scale(${0.92 + progress * 0.12})`,
        }}
      >
        {phrase}.
      </h2>
    </div>
  );
}

function HalftonePosterScene({ phrase, palette, fontFamily, textSizePct, artworkUrl, coverArtInScenes }: CollageSceneRenderProps) {
  const scale = Math.max(0.7, Math.min(2.0, textSizePct / 100));
  const contrast = ensureContrastStyle(palette.accent, palette.bg);
  return (
    <div className="relative w-full h-full flex items-center justify-center overflow-hidden p-6" style={{ backgroundColor: palette.bg }}>
      {coverArtInScenes && artworkUrl && (
        <img
          src={artworkUrl}
          alt=""
          className="absolute inset-0 w-full h-full object-cover opacity-25 grayscale contrast-150 mix-blend-multiply"
        />
      )}
      <div
        className="absolute inset-0 opacity-25 pointer-events-none"
        style={{
          backgroundImage: `radial-gradient(${palette.fg} 1.5px, transparent 1.5px)`,
          backgroundSize: '12px 12px',
        }}
      />
      <div
        className="relative z-10 px-6 py-4 border-4 shadow-2xl -rotate-2 max-w-[88%]"
        style={{ backgroundColor: palette.bg, borderColor: palette.fg }}
      >
        <h2
          className="font-black uppercase tracking-tight leading-none text-center break-words"
          style={{
            fontFamily,
            color: contrast.color,
            textShadow: contrast.textShadow,
            fontSize: `${3.4 * scale}rem`,
          }}
        >
          {phrase}
        </h2>
      </div>
    </div>
  );
}

function StampSpeedScene({ phrase, progress, palette, fontFamily, textSizePct, variant }: CollageSceneRenderProps) {
  const scale = Math.max(0.7, Math.min(2.0, textSizePct / 100));
  const contrast = ensureContrastStyle(palette.fg, palette.bg);
  return (
    <div className="relative w-full h-full flex items-center justify-center overflow-hidden p-6" style={{ backgroundColor: palette.bg }}>
      <svg viewBox="0 0 400 400" className="absolute w-[120%] h-[120%] opacity-20 pointer-events-none" fill="none" stroke={palette.fg} strokeWidth="2">
        {Array.from({ length: 18 }).map((_, i) => {
          const a = (i / 18) * Math.PI * 2;
          return <line key={i} x1={200 + Math.cos(a) * 60} y1={200 + Math.sin(a) * 60} x2={200 + Math.cos(a) * 200} y2={200 + Math.sin(a) * 200} />;
        })}
      </svg>
      <div
        className="relative z-10 px-7 py-3 border-4 border-dashed rotate-2 max-w-[86%]"
        style={{
          borderColor: palette.fg,
          transform: variant === 'quick' ? 'rotate(2deg)' : `rotate(2deg) scale(${1.12 - progress * 0.12})`,
        }}
      >
        <h2
          className="font-black uppercase tracking-wider text-center leading-none break-words"
          style={{ fontFamily, color: contrast.color, textShadow: contrast.textShadow, fontSize: `${3.1 * scale}rem` }}
        >
          {phrase}
        </h2>
      </div>
    </div>
  );
}

function SunburstExtrudeScene({ phrase, palette, fontFamily, textSizePct }: CollageSceneRenderProps) {
  const scale = Math.max(0.7, Math.min(2.0, textSizePct / 100));
  return (
    <div
      className="relative w-full h-full flex items-center justify-center overflow-hidden p-6"
      style={{
        background: `repeating-conic-gradient(from 0deg, ${palette.bg} 0deg 15deg, ${palette.accent2}33 15deg 30deg)`,
      }}
    >
      <h2
        className="relative z-10 font-black uppercase text-center leading-none max-w-[88%] break-words"
        style={{
          fontFamily,
          color: palette.accent,
          fontSize: `${3.3 * scale}rem`,
          textShadow: `3px 3px 0 ${palette.fg}, 6px 6px 0 ${palette.accent2}`,
        }}
      >
        {phrase}
      </h2>
    </div>
  );
}

function NumberSpinScene({ phrase, progress, palette, fontFamily, textSizePct, variant }: CollageSceneRenderProps) {
  const scale = Math.max(0.7, Math.min(2.0, textSizePct / 100));
  const contrast = ensureContrastStyle('#ffffff', '#b91c1c');
  return (
    <div
      className="relative w-full h-full flex items-center justify-center overflow-hidden p-6"
      style={{ background: 'radial-gradient(circle, #ef4444 0%, #991b1b 100%)' }}
    >
      <div
        className="absolute w-64 h-64 rounded-full border-4 border-white/30 flex items-center justify-center pointer-events-none"
        style={{ transform: variant === 'quick' ? undefined : `rotate(${Math.round(progress * 180)}deg)` }}
      >
        <span className="text-white/25 font-mono text-6xl font-black">0123</span>
      </div>
      <h2
        className="relative z-10 font-black text-center leading-none max-w-[86%] break-words"
        style={{ fontFamily, color: contrast.color, textShadow: contrast.textShadow, fontSize: `${3.2 * scale}rem` }}
      >
        {phrase}
      </h2>
    </div>
  );
}

function RansomCutoutScene({ phrase, seed, palette, fontFamily, textSizePct }: CollageSceneRenderProps) {
  const scale = Math.max(0.7, Math.min(2.0, textSizePct / 100));
  const chars = phrase.split('');
  const scraps = ['#facc15', '#ef4444', '#3b82f6', '#22c55e', '#f4f4f5'];
  return (
    <div className="relative w-full h-full flex items-center justify-center overflow-hidden p-6" style={{ backgroundColor: palette.bg }}>
      <div className="flex flex-wrap items-center justify-center gap-1.5 max-w-[90%]">
        {chars.map((ch, idx) => {
          if (ch === ' ') return <span key={idx} className="w-3" />;
          const bg = scraps[(seed + idx) % scraps.length];
          const tilt = ((seed + idx * 13) % 15) - 7;
          return (
            <span
              key={idx}
              className="inline-block px-2 py-1 font-black uppercase shadow-md"
              style={{
                backgroundColor: bg,
                color: '#09090b',
                fontFamily,
                fontSize: `${2.2 * scale}rem`,
                transform: `rotate(${tilt}deg)`,
              }}
            >
              {ch}
            </span>
          );
        })}
      </div>
    </div>
  );
}

function TitleScrambleScene({ phrase, progress, palette, fontFamily, textSizePct }: CollageSceneRenderProps) {
  const scale = Math.max(0.7, Math.min(2.0, textSizePct / 100));
  const colors = ['#ef4444', '#3b82f6', '#facc15', '#22c55e', '#ec4899'];
  const chars = phrase.split('');
  return (
    <div className="relative w-full h-full flex items-center justify-center overflow-hidden p-6" style={{ backgroundColor: palette.bg }}>
      <div className="flex flex-wrap items-center justify-center gap-1 max-w-[88%]">
        {chars.map((ch, i) => {
          const offset = (1 - Math.min(1, progress * 1.4)) * (((i % 2 === 0 ? 1 : -1) * 18));
          return (
            <span
              key={i}
              className="font-black uppercase inline-block"
              style={{
                fontFamily,
                fontSize: `${2.8 * scale}rem`,
                color: colors[i % colors.length],
                transform: `translateY(${offset}px)`,
              }}
            >
              {ch === ' ' ? '\u00A0' : ch}
            </span>
          );
        })}
      </div>
    </div>
  );
}

function OutroFadeScene({ phrase, progress, fontFamily, textSizePct }: CollageSceneRenderProps) {
  const scale = Math.max(0.7, Math.min(2.0, textSizePct / 100));
  return (
    <div
      className="relative w-full h-full flex items-center justify-center overflow-hidden p-6"
      style={{ backgroundColor: '#f8fafc' }}
    >
      <h2
        className="font-serif italic text-center leading-tight max-w-[85%] break-words"
        style={{
          fontFamily,
          color: '#09090b',
          opacity: Math.max(0.15, 1 - progress * 0.8),
          fontSize: `${2.8 * scale}rem`,
        }}
      >
        {phrase}
      </h2>
    </div>
  );
}

export default function CollageScenesA(props: ScenePackProps) {
  switch (props.templateId) {
    case 'confetti_fall':
      return <ConfettiFallScene {...props} />;
    case 'halftone_poster':
      return <HalftonePosterScene {...props} />;
    case 'stamp_speed':
      return <StampSpeedScene {...props} />;
    case 'sunburst_extrude':
      return <SunburstExtrudeScene {...props} />;
    case 'number_spin':
      return <NumberSpinScene {...props} />;
    case 'ransom_cutout':
      return <RansomCutoutScene {...props} />;
    case 'title_scramble':
      return <TitleScrambleScene {...props} />;
    case 'outro_fade':
      return <OutroFadeScene {...props} />;
    default:
      return <ConfettiFallScene {...props} />;
  }
}

