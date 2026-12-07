'use client';

import React from 'react';
import { ensureContrastStyle, type CollageSceneRenderProps } from '@/lib/lyrics/collage-director';

export interface ScenePackProps extends CollageSceneRenderProps {
  templateId: string;
}

function CloudSkyScene({ phrase, progress, fontFamily, textSizePct, variant }: CollageSceneRenderProps) {
  const scale = Math.max(0.7, Math.min(2.0, textSizePct / 100));
  return (
    <div
      className="relative w-full h-full flex items-center justify-center overflow-hidden p-6"
      style={{ background: 'radial-gradient(circle, #e0f2fe 0%, #38bdf8 65%, #0369a1 100%)' }}
    >
      <svg viewBox="0 0 400 200" className="absolute inset-0 w-full h-full opacity-80 pointer-events-none" fill="#ffffff">
        <ellipse cx="90" cy="60" rx="58" ry="22" />
        <ellipse cx="300" cy="145" rx="72" ry="25" />
      </svg>
      <h2
        className="relative z-10 font-black uppercase text-center max-w-[86%] break-words"
        style={{
          fontFamily,
          color: '#0f172a',
          fontSize: `${3.0 * scale}rem`,
          transform: variant === 'quick' ? undefined : `translateY(${(0.5 - progress) * 14}px)`,
        }}
      >
        {phrase}
      </h2>
    </div>
  );
}

function ClockRoomScene({ phrase, progress, palette, fontFamily, textSizePct, variant }: CollageSceneRenderProps) {
  const scale = Math.max(0.7, Math.min(2.0, textSizePct / 100));
  const contrast = ensureContrastStyle('#f8fafc', '#09090b');
  const deg = variant === 'quick' ? 45 : Math.round(progress * 360);
  return (
    <div className="relative w-full h-full flex items-center justify-center overflow-hidden bg-[#07070a] p-6">
      <svg viewBox="0 0 200 200" className="absolute w-64 h-64 opacity-25 pointer-events-none" fill="none" stroke={palette.accent} strokeWidth="3">
        <circle cx="100" cy="100" r="88" />
        <line x1="100" y1="100" x2="100" y2="32" transform={`rotate(${deg} 100 100)`} />
        <line x1="100" y1="100" x2="152" y2="100" transform={`rotate(${deg * 0.25} 100 100)`} />
      </svg>
      <h2 className="relative z-10 italic text-center max-w-[85%] break-words" style={{ fontFamily, color: contrast.color, fontSize: `${3.1 * scale}rem` }}>
        {phrase}
      </h2>
    </div>
  );
}

function FloralPaperScene({ phrase, palette, fontFamily, textSizePct }: CollageSceneRenderProps) {
  const scale = Math.max(0.7, Math.min(2.0, textSizePct / 100));
  return (
    <div className="relative w-full h-full flex items-center justify-center overflow-hidden bg-[#0f172a] p-6">
      <svg viewBox="0 0 300 200" className="absolute inset-0 w-full h-full opacity-35 pointer-events-none" fill="none" stroke={palette.accent} strokeWidth="2.5">
        <path d="M20 180 Q 80 120, 140 160 T 280 90" stroke="#22c55e" />
        <circle cx="70" cy="60" r="18" fill={palette.accent} stroke="none" />
        <circle cx="240" cy="140" r="22" fill={palette.accent2} stroke="none" />
      </svg>
      <h2 className="relative z-10 italic text-white text-center max-w-[85%] break-words" style={{ fontFamily, fontSize: `${3.0 * scale}rem` }}>
        {phrase}
      </h2>
    </div>
  );
}

function CometTrailScene({ phrase, progress, palette, fontFamily, textSizePct, variant }: CollageSceneRenderProps) {
  const scale = Math.max(0.7, Math.min(2.0, textSizePct / 100));
  const x = variant === 'quick' ? 50 : Math.round(progress * 80 + 10);
  return (
    <div className="relative w-full h-full flex items-center justify-center overflow-hidden bg-[#050510] p-6">
      <div
        className="absolute h-1.5 w-48 rounded-full pointer-events-none"
        style={{
          left: `${x}%`,
          top: '32%',
          background: `linear-gradient(90deg, transparent, ${palette.accent}, #ffffff)`,
          boxShadow: `0 0 24px ${palette.accent}`,
        }}
      />
      <h2 className="relative z-10 italic text-white text-center max-w-[86%] break-words" style={{ fontFamily, fontSize: `${3.0 * scale}rem`, textShadow: `0 0 16px ${palette.accent}` }}>
        {phrase}
      </h2>
    </div>
  );
}

function PixelTilesRunnerScene({ phrase, progress, palette, fontFamily, textSizePct, artworkUrl, coverArtInScenes, variant }: CollageSceneRenderProps) {
  const scale = Math.max(0.7, Math.min(2.0, textSizePct / 100));
  const runX = variant === 'quick' ? 40 : Math.round(progress * 70 + 10);
  return (
    <div className="relative w-full h-full flex flex-col items-center justify-center overflow-hidden bg-white p-6 gap-4">
      {coverArtInScenes && artworkUrl && (
        <div className="flex gap-1.5 opacity-80">
          {[0, 1, 2, 3].map((i) => (
            <img key={i} src={artworkUrl} alt="" className="w-10 h-10 object-cover border border-black" />
          ))}
        </div>
      )}
      <h2 className="relative z-10 font-serif font-bold text-black text-center max-w-[86%] break-words" style={{ fontFamily, fontSize: `${2.9 * scale}rem` }}>
        {phrase}
      </h2>
      <div className="w-full max-w-md h-1 bg-black relative">
        <div className="w-4 h-6 bg-black absolute -top-6" style={{ left: `${runX}%`, backgroundColor: palette.accent }} />
      </div>
    </div>
  );
}

function StarFieldScene({ phrase, palette, fontFamily, textSizePct }: CollageSceneRenderProps) {
  const scale = Math.max(0.7, Math.min(2.0, textSizePct / 100));
  return (
    <div
      className="relative w-full h-full flex items-center justify-center overflow-hidden p-6"
      style={{ background: 'radial-gradient(circle, #27272a 0%, #09090b 100%)' }}
    >
      <svg viewBox="0 0 300 200" className="absolute inset-0 w-full h-full opacity-35 pointer-events-none" stroke="#ffffff" fill="none">
        <path d="M50 40 L55 55 L70 60 L55 65 L50 80 L45 65 L30 60 L45 55 Z" />
        <path d="M240 120 L244 132 L256 136 L244 140 L240 152 L236 140 L224 136 L236 132 Z" />
      </svg>
      <h2 className="relative z-10 italic text-white text-center max-w-[85%] break-words" style={{ fontFamily, fontSize: `${3.0 * scale}rem`, textShadow: `0 0 18px ${palette.accent}` }}>
        {phrase}
      </h2>
    </div>
  );
}

function NeonSignScene({ phrase, palette, fontFamily, textSizePct }: CollageSceneRenderProps) {
  const scale = Math.max(0.7, Math.min(2.0, textSizePct / 100));
  return (
    <div className="relative w-full h-full flex items-center justify-center overflow-hidden bg-[#0c0a09] p-6">
      <div className="px-6 py-4 rounded-2xl border-2" style={{ borderColor: palette.accent, boxShadow: `0 0 24px ${palette.accent}66` }}>
        <h2
          className="font-black uppercase text-center break-words"
          style={{
            fontFamily,
            color: '#ffffff',
            fontSize: `${2.9 * scale}rem`,
            textShadow: `0 0 8px #fff, 0 0 20px ${palette.accent}, 0 0 38px ${palette.accent}`,
          }}
        >
          {phrase}
        </h2>
      </div>
    </div>
  );
}

export default function CollageScenesC(props: ScenePackProps) {
  switch (props.templateId) {
    case 'cloud_sky':
      return <CloudSkyScene {...props} />;
    case 'clock_room':
      return <ClockRoomScene {...props} />;
    case 'floral_paper':
      return <FloralPaperScene {...props} />;
    case 'comet_trail':
      return <CometTrailScene {...props} />;
    case 'pixel_tiles_runner':
      return <PixelTilesRunnerScene {...props} />;
    case 'star_field':
      return <StarFieldScene {...props} />;
    case 'neon_sign':
      return <NeonSignScene {...props} />;
    default:
      return <CloudSkyScene {...props} />;
  }
}

