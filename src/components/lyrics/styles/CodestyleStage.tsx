'use client';

import React, { useEffect, useRef } from 'react';
import { SyncedLyricLine } from '@/lib/lyrics/providers/types';
import { getWordChromaInfo } from '@/lib/lyrics/chroma';
import { WordVisualCue } from '../visuals/WordVisualCue';
import { VisualCueTimeline, VisualStyle } from '@/lib/lyrics/visuals/types';

interface CodestyleStageProps {
  lines: SyncedLyricLine[];
  activeLineIndex: number;
  activeWordIndex: number;
  showIcons?: boolean;
  wordImagesEnabled?: boolean;
  visualStyle?: VisualStyle;
  visualTimeline?: VisualCueTimeline;
  chromaEnabled?: boolean;
  chromaVividness?: number;
  trackId?: string;
}

export default function CodestyleStage({
  lines,
  activeLineIndex,
  activeWordIndex,
  showIcons = false,
  wordImagesEnabled = true,
  visualStyle = 'illustrated',
  visualTimeline,
  chromaEnabled = false,
  chromaVividness = 80,
  trackId,
}: CodestyleStageProps) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const activeLineRef = useRef<HTMLDivElement | null>(null);

  // Auto-scroll active line to center
  useEffect(() => {
    if (activeLineRef.current) {
      activeLineRef.current.scrollIntoView({
        behavior: 'smooth',
        block: 'center',
      });
    }
  }, [activeLineIndex]);

  if (!lines || lines.length === 0) {
    return (
      <div className="w-full h-full min-h-[300px] flex items-center justify-center p-8 text-center text-zinc-500">
        <p className="text-sm font-medium tracking-wide animate-pulse">Waiting for vocals...</p>
      </div>
    );
  }

  return (
    <div className="w-full h-full flex flex-col items-center justify-center p-4 sm:p-8 select-none">
      {/* Editor Window Chrome */}
      <div className="w-full max-w-3xl h-[480px] rounded-2xl bg-[#0c0c0c] border border-[#222222] shadow-2xl flex flex-col overflow-hidden font-mono text-xs sm:text-sm">
        {/* Titlebar / Tab */}
        <div className="flex items-center justify-between px-4 py-2.5 bg-[#141414] border-b border-[#222222] select-none">
          <div className="flex items-center gap-2">
            <div className="w-3 h-3 rounded-full bg-[#ff5f56]" />
            <div className="w-3 h-3 rounded-full bg-[#ffbd2e]" />
            <div className="w-3 h-3 rounded-full bg-[#27c93f]" />
            <span className="ml-3 text-[11px] text-zinc-400 font-medium flex items-center gap-1.5">
              <span className="text-blue-400">fn</span> song_lyrics.chill
            </span>
          </div>
          <div className="text-[10px] text-zinc-500">UTF-8 • LRCLIB</div>
        </div>

        {/* Code Content Area with Line Numbers Gutter */}
        <div
          ref={containerRef}
          className="flex-1 overflow-y-auto p-4 space-y-2 scrollbar-thin scrollbar-thumb-zinc-800"
        >
          {lines.map((line, lIdx) => {
            const isCurrentLine = lIdx === activeLineIndex;
            const isPastLine = lIdx < activeLineIndex;

            return (
              <div
                key={`code-line-${lIdx}`}
                ref={isCurrentLine ? activeLineRef : null}
                className={`flex items-start gap-4 px-2 py-1 rounded transition-colors duration-200 ${
                  isCurrentLine ? 'bg-white/[0.04]' : ''
                }`}
              >
                {/* Line Number Gutter */}
                <span
                  style={
                    chromaEnabled && isCurrentLine
                      ? {
                          color: getWordChromaInfo(trackId, lIdx, Math.max(0, activeWordIndex), chromaVividness).hex,
                        }
                      : undefined
                  }
                  className={`w-7 text-right select-none font-mono text-xs shrink-0 ${
                    !chromaEnabled && isCurrentLine
                      ? 'text-[var(--highlight,#ef4444)] font-bold'
                      : isCurrentLine
                      ? 'font-bold'
                      : 'text-zinc-600'
                  }`}
                >
                  {String(lIdx + 1).padStart(2, '0')}
                </span>

                {/* Line Code / Words */}
                <div className="flex-1 flex flex-wrap items-center gap-x-2 gap-y-1">
                  {line.words.map((w, wIdx) => {
                    const isWordActive = isCurrentLine && wIdx === activeWordIndex;
                    const isWordPast = isPastLine || (isCurrentLine && wIdx < activeWordIndex);

                    const chroma = chromaEnabled
                      ? getWordChromaInfo(trackId, lIdx, wIdx, chromaVividness)
                      : null;

                    let wordColor: string | undefined;
                    let textShadow: string | undefined;
                    let opacityVal: number | undefined;

                    if (chroma) {
                      wordColor = chroma.hex;
                      if (isWordActive) {
                        textShadow = chroma.glowShadowSm;
                        opacityVal = 1.0;
                      } else if (isWordPast) {
                        opacityVal = 0.55;
                      } else if (isCurrentLine) {
                        opacityVal = 0.85;
                      } else {
                        opacityVal = 0.45;
                      }
                    }

                    return (
                      <span
                        key={`code-word-${wIdx}-${w.text}`}
                        style={
                          chroma
                            ? {
                                color: wordColor,
                                textShadow,
                                opacity: opacityVal,
                              }
                            : undefined
                        }
                        className={`inline-flex items-center gap-1 transition-all duration-150 rounded px-1.5 py-0.5 ${
                          chroma
                            ? isWordActive
                              ? 'font-black'
                              : ''
                            : isWordActive
                            ? 'text-[var(--highlight,#ef4444)] font-black active-glyph-glow-sm'
                            : isWordPast
                            ? 'text-zinc-500 opacity-60'
                            : isCurrentLine
                            ? 'text-zinc-300'
                            : 'text-zinc-500'
                        }`}
                      >
                        <span>{w.text}</span>
                        {/* Blinking cursor for active word (matches word's Chroma color) */}
                        {isWordActive && (
                          <span
                            style={chroma ? { backgroundColor: chroma.hex } : undefined}
                            className={`w-1.5 h-3.5 animate-pulse inline-block ${
                              !chroma ? 'bg-[var(--highlight,#ef4444)]' : ''
                            }`}
                          />
                        )}
                        {/* Inline comment visual if enabled (not recolored unless line mode) */}
                        {isWordActive && (
                          <span className="inline-flex items-center gap-1 text-xs bg-black/40 px-1.5 py-0.5 rounded text-zinc-300 select-none">
                            <span className="text-[10px] text-zinc-500 font-mono">{'/*'}</span>
                            <WordVisualCue
                              cue={visualTimeline?.getCue(lIdx, wIdx)}
                              visualStyle={visualStyle}
                              enabled={wordImagesEnabled ?? showIcons}
                              size={16}
                              chromaColor={chroma?.hex}
                            />
                            <span className="text-[10px] text-zinc-500 font-mono">*/</span>
                          </span>
                        )}
                      </span>
                    );
                  })}
                </div>
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
}
