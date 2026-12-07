'use client';

import React from 'react';
import { ensureContrastStyle, type CollageSceneRenderProps } from '@/lib/lyrics/collage-director';

export interface ScenePackProps extends CollageSceneRenderProps {
  templateId: string;
}

function TiledPatternScene({ phrase, palette, fontFamily, textSizePct }: CollageSceneRenderProps) {
  const scale = Math.max(0.7, Math.min(2.0, textSizePct / 100));
  const contrast = ensureContrastStyle(palette.fg, palette.bg);
  return (
    <div className="relative w-full h-full flex items-center justify-center overflow-hidden p-6" style={{ backgroundColor: palette.bg }}>
      <div className="absolute inset-0 grid grid-cols-4 gap-3 p-4 opacity-20 pointer-events-none overflow-hidden">
        {Array.from({ length: 16 }).map((_, i) => (
          <span key={i} className="text-xs font-mono uppercase truncate" style={{ color: palette.fg }}>
            {phrase}
          </span>
        ))}
      </div>
      <div className="relative z-10 px-5 py-2 border-2" style={{ backgroundColor: palette.bg, borderColor: palette.accent }}>
        <h2
          className="font-bold uppercase tracking-widest text-center break-words"
          style={{ fontFamily, color: contrast.color, textShadow: `3px 0 ${palette.accent}, -3px 0 ${palette.accent2}`, fontSize: `${2.8 * scale}rem` }}
        >
          {phrase}
        </h2>
      </div>
    </div>
  );
}

function RetroCrtScene({ phrase, palette, fontFamily, textSizePct, artworkUrl, coverArtInScenes }: CollageSceneRenderProps) {
  const scale = Math.max(0.7, Math.min(2.0, textSizePct / 100));
  return (
    <div className="relative w-full h-full flex items-center justify-center bg-[#141418] p-4 sm:p-8 overflow-hidden">
      <div className="relative w-full max-w-2xl h-[82%] rounded-3xl border-[10px] border-zinc-700 bg-gradient-to-b from-sky-500 to-sky-300 shadow-2xl overflow-hidden flex flex-col justify-between p-4">
        <div className="flex items-center justify-between text-[10px] font-mono text-white bg-black/35 px-2.5 py-1 rounded">
          <span>CH 03 // LIVE</span>
          <span>REC 00:24</span>
        </div>
        <div className="relative z-10 flex flex-col items-center justify-center text-center gap-2">
          <h2
            className="font-black uppercase tracking-wider leading-tight break-words"
            style={{
              fontFamily,
              fontSize: `${2.1 * scale}rem`,
              color: '#ffffff',
              textShadow: `2px 2px 0 #0f172a, 0 0 12px ${palette.accent}`,
            }}
          >
            {phrase}
          </h2>
          <span className="px-3 py-1 rounded bg-pink-500 text-white font-mono text-[10px] font-bold border-2 border-white">
            START
          </span>
        </div>
        {coverArtInScenes && artworkUrl && (
          <img src={artworkUrl} alt="" className="absolute right-4 bottom-4 w-16 h-16 rounded-lg border-2 border-white object-cover shadow-lg" />
        )}
        <div className="pointer-events-none absolute inset-0 opacity-20" style={{ backgroundImage: 'repeating-linear-gradient(0deg, #000 0 1px, transparent 1px 3px)' }} />
      </div>
    </div>
  );
}

function WebCheckerScene({ phrase, palette, fontFamily, textSizePct }: CollageSceneRenderProps) {
  const scale = Math.max(0.7, Math.min(2.0, textSizePct / 100));
  return (
    <div
      className="relative w-full h-full flex items-center justify-center overflow-hidden p-6"
      style={{
        backgroundColor: '#0f766e',
        backgroundImage:
          'linear-gradient(45deg, #0ea5e9 25%, transparent 25%), linear-gradient(-45deg, #0ea5e9 25%, transparent 25%), linear-gradient(45deg, transparent 75%, #0ea5e9 75%), linear-gradient(-45deg, transparent 75%, #0ea5e9 75%)',
        backgroundSize: '48px 48px',
        backgroundPosition: '0 0, 0 24px, 24px -24px, -24px 0',
      }}
    >
      <div className="relative z-10 w-full max-w-lg rounded-xl border-2 border-black bg-white shadow-[8px_8px_0_#000] overflow-hidden">
        <div className="px-3 py-1.5 bg-zinc-200 border-b-2 border-black text-[10px] font-mono text-zinc-700 truncate">
          https://myujiku.local/collage
        </div>
        <div className="p-6 text-center">
          <h2 className="font-black text-black break-words" style={{ fontFamily, fontSize: `${2.7 * scale}rem`, textShadow: `2px 2px 0 ${palette.accent}` }}>
            {phrase}
          </h2>
        </div>
      </div>
    </div>
  );
}

function TornArcScene({ phrase, progress, palette, fontFamily, textSizePct, variant }: CollageSceneRenderProps) {
  const scale = Math.max(0.7, Math.min(2.0, textSizePct / 100));
  return (
    <div className="relative w-full h-full flex items-center justify-center overflow-hidden p-6 bg-white">
      <div
        className="absolute inset-x-[-20%] h-44 bg-black"
        style={{
          transform: variant === 'quick' ? 'rotate(-6deg)' : `rotate(${-8 + progress * 10}deg)`,
        }}
      />
      <h2
        className="relative z-10 font-black uppercase text-white text-center max-w-[85%] break-words"
        style={{ fontFamily, fontSize: `${3.0 * scale}rem`, textShadow: `0 2px 10px ${palette.accent}` }}
      >
        {phrase}
      </h2>
    </div>
  );
}

function RepeatStackScene({ phrase, palette, fontFamily, textSizePct }: CollageSceneRenderProps) {
  const scale = Math.max(0.7, Math.min(2.0, textSizePct / 100));
  return (
    <div className="relative w-full h-full flex flex-col items-center justify-center overflow-hidden p-4 bg-[#272a18]">
      {[0.35, 0.65, 1, 0.65, 0.35].map((op, i) => (
        <h2
          key={i}
          className="font-black uppercase leading-[0.95] text-center truncate max-w-[92%]"
          style={{ fontFamily, color: '#facc15', opacity: op, fontSize: `${2.3 * scale}rem`, textShadow: `2px 0 ${palette.accent}` }}
        >
          {phrase}
        </h2>
      ))}
    </div>
  );
}

function FilmStripScene({ phrase, palette, fontFamily, textSizePct, artworkUrl, coverArtInScenes }: CollageSceneRenderProps) {
  const scale = Math.max(0.7, Math.min(2.0, textSizePct / 100));
  const contrast = ensureContrastStyle('#ffffff', '#09090b');
  return (
    <div className="relative w-full h-full flex items-center justify-between bg-[#09090b] overflow-hidden">
      <div className="w-7 h-full bg-amber-400/90 flex flex-col justify-around py-2 items-center">
        {Array.from({ length: 8 }).map((_, i) => <span key={i} className="w-3.5 h-4 bg-black rounded-sm" />)}
      </div>
      <div className="flex-1 flex flex-col items-center justify-center gap-3 px-4 text-center">
        {coverArtInScenes && artworkUrl && (
          <img src={artworkUrl} alt="" className="w-20 h-20 object-cover border-2 border-amber-400" />
        )}
        <h2 className="font-mono font-bold uppercase break-words max-w-[90%]" style={{ fontFamily, color: contrast.color, fontSize: `${2.6 * scale}rem`, textShadow: `0 0 12px ${palette.accent}` }}>
          {phrase}
        </h2>
      </div>
      <div className="w-7 h-full bg-amber-400/90 flex flex-col justify-around py-2 items-center">
        {Array.from({ length: 8 }).map((_, i) => <span key={i} className="w-3.5 h-4 bg-black rounded-sm" />)}
      </div>
    </div>
  );
}

function NotebookScene({ phrase, fontFamily, textSizePct }: CollageSceneRenderProps) {
  const scale = Math.max(0.7, Math.min(2.0, textSizePct / 100));
  return (
    <div
      className="relative w-full h-full flex items-center justify-center overflow-hidden p-8"
      style={{
        backgroundColor: '#fefce8',
        backgroundImage: 'repeating-linear-gradient(transparent 0 29px, #93c5fd 29px 30px)',
      }}
    >
      <div className="relative z-10 text-center max-w-[85%]">
        <h2 className="font-bold text-zinc-900 break-words" style={{ fontFamily, fontSize: `${3.3 * scale}rem` }}>
          {phrase}
        </h2>
        <svg viewBox="0 0 220 24" className="w-48 mx-auto mt-1" fill="none" stroke="#ef4444" strokeWidth="4" strokeLinecap="round">
          <path d="M8 14 Q 110 4, 212 16" />
        </svg>
      </div>
    </div>
  );
}

export default function CollageScenesB(props: ScenePackProps) {
  switch (props.templateId) {
    case 'tiled_pattern':
      return <TiledPatternScene {...props} />;
    case 'retro_crt':
      return <RetroCrtScene {...props} />;
    case 'web_checker':
      return <WebCheckerScene {...props} />;
    case 'torn_arc':
      return <TornArcScene {...props} />;
    case 'repeat_stack':
      return <RepeatStackScene {...props} />;
    case 'film_strip':
      return <FilmStripScene {...props} />;
    case 'notebook':
      return <NotebookScene {...props} />;
    default:
      return <TiledPatternScene {...props} />;
  }
}

