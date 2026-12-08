'use client';

import React, { useEffect, useMemo, useRef, useState } from 'react';
import type { SyncedLyricLine } from '@/lib/lyrics/providers/types';
import {
  DEFAULT_RETRO_PHONE_SETTINGS,
  type RetroPhoneStyleSettings,
  type RetroPhoneThemeColor,
} from '@/lib/lyrics/settings';
import { usePlayback } from '@/context/PlaybackContext';
import { useBeatEnergy } from '@/hooks/useBeatEnergy';
import { StyledLyricEmoji } from '@/components/lyrics/visuals/StyledLyricEmoji';
import { getEmojiForLyricWord } from '@/lib/lyrics/emojiMap';

export const RETRO_PHONE_COLORS: Record<
  Exclude<RetroPhoneThemeColor, 'custom'>,
  { label: string; bg: string; glow: string }
> = {
  crimson: { label: 'Crimson Red', bg: '#d60909', glow: 'rgba(214, 9, 9, 0.38)' },
  nokia_green: { label: 'Nokia Green', bg: '#9bbc0f', glow: 'rgba(155, 188, 15, 0.35)' },
  amber: { label: 'Amber LCD', bg: '#f59e0b', glow: 'rgba(245, 158, 11, 0.35)' },
  cyan: { label: 'Ice Cyan', bg: '#22d3ee', glow: 'rgba(34, 211, 238, 0.35)' },
  lavender: { label: 'Lavender', bg: '#a78bfa', glow: 'rgba(167, 139, 250, 0.35)' },
  paper: { label: 'Paper White', bg: '#e5e7eb', glow: 'rgba(229, 231, 235, 0.28)' },
};

interface RetroPhoneStageProps {
  lines: SyncedLyricLine[];
  activeLineIndex: number;
  activeWordIndex: number;
  effectiveTimeRef: React.MutableRefObject<number>;
  retroPhoneSettings?: RetroPhoneStyleSettings;
  textSize?: number;
  trackTitle?: string;
  trackArtist?: string;
  artworkUrl?: string;
  isInstrumental?: boolean;
}

function getContrastInk(hex: string): string {
  const clean = hex.replace('#', '');
  if (clean.length !== 6) return '#09090b';
  const r = parseInt(clean.slice(0, 2), 16);
  const g = parseInt(clean.slice(2, 4), 16);
  const b = parseInt(clean.slice(4, 6), 16);
  const luminance = (0.299 * r + 0.587 * g + 0.114 * b) / 255;
  return luminance < 0.22 ? '#f4f4f5' : '#09090b';
}

function formatTrackClock(sec: number): string {
  if (!Number.isFinite(sec) || sec < 0) return '00:00';
  const m = Math.floor(sec / 60);
  const s = Math.floor(sec % 60);
  return `${m < 10 ? '0' : ''}${m}:${s < 10 ? '0' : ''}${s}`;
}

function formatLiveClock(d: Date): string {
  const hh = d.getHours();
  const mm = d.getMinutes();
  return `${hh < 10 ? '0' : ''}${hh}:${mm < 10 ? '0' : ''}${mm}`;
}

export default function RetroPhoneStage({
  lines,
  activeLineIndex,
  activeWordIndex,
  effectiveTimeRef,
  retroPhoneSettings = DEFAULT_RETRO_PHONE_SETTINGS,
  textSize = 100,
  trackTitle = 'MyuJiku',
  trackArtist = 'Unknown Artist',
  artworkUrl,
  isInstrumental = false,
}: RetroPhoneStageProps) {
  const { currentTime } = usePlayback();
  const beatEnergy = useBeatEnergy();
  const beatEnergyRef = useRef(0);
  useEffect(() => {
    beatEnergyRef.current = beatEnergy;
  }, [beatEnergy]);

  const bezelRef = useRef<HTMLDivElement | null>(null);
  const [revealedWordCount, setRevealedWordCount] = useState<number>(999);
  const [liveClock, setLiveClock] = useState<string>(() => formatLiveClock(new Date()));
  const [clearedLines, setClearedLines] = useState(false);

  const rp = { ...DEFAULT_RETRO_PHONE_SETTINGS, ...retroPhoneSettings };

  // Smooth zero-rerender Screen Shake + Wave motion on the phone bezel
  useEffect(() => {
    let raf = 0;
    const reduced =
      typeof window !== 'undefined' &&
      window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;

    const animate = (now: number) => {
      const el = bezelRef.current;
      if (el) {
        if (reduced || (typeof document !== 'undefined' && document.hidden)) {
          el.style.transform = '';
        } else {
          const t = now / 1000;
          let tx = 0;
          let ty = 0;
          let rot = 0;

          if (rp.waveEnabled && (rp.waveIntensity ?? 40) > 0) {
            const wAmp = ((rp.waveIntensity ?? 40) / 100) * 8;
            const wSpd = ((rp.waveSpeed ?? 100) / 100) * 1.8;
            ty += Math.sin(t * wSpd) * wAmp;
            tx += Math.cos(t * wSpd * 0.7) * (wAmp * 0.45);
            rot += Math.sin(t * wSpd * 0.85) * ((rp.waveIntensity ?? 40) / 100) * 1.8;
          }

          if (rp.shakeEnabled && (rp.shakeIntensity ?? 35) > 0) {
            const baseAmp = ((rp.shakeIntensity ?? 35) / 100) * 6;
            const beatMul = rp.shakeBeatSync
              ? 0.45 + Math.max(0, beatEnergyRef.current - 0.35) * 2.2
              : 1.0;
            const amp = baseAmp * beatMul;
            tx += (Math.sin(t * 47.3) * 0.6 + Math.cos(t * 73.1) * 0.4) * amp;
            ty += (Math.cos(t * 53.7) * 0.6 + Math.sin(t * 61.9) * 0.4) * amp;
            rot += Math.sin(t * 41.2) * (amp * 0.28);
          }

          el.style.transform = `translate3d(${tx.toFixed(2)}px, ${ty.toFixed(2)}px, 0) rotate(${rot.toFixed(2)}deg)`;
        }
      }
      raf = requestAnimationFrame(animate);
    };

    raf = requestAnimationFrame(animate);
    return () => {
      cancelAnimationFrame(raf);
      if (bezelRef.current) bezelRef.current.style.transform = '';
    };
  }, [rp.waveEnabled, rp.waveIntensity, rp.waveSpeed, rp.shakeEnabled, rp.shakeIntensity, rp.shakeBeatSync]);

  const currentLine = activeLineIndex >= 0 ? lines[activeLineIndex] : undefined;
  const nextLine = activeLineIndex >= 0 ? lines[activeLineIndex + 1] : undefined;

  useEffect(() => {
    const id = setInterval(() => {
      setLiveClock(formatLiveClock(new Date()));
    }, 15000);
    return () => clearInterval(id);
  }, []);

  useEffect(() => {
    queueMicrotask(() => setClearedLines(false));
  }, [activeLineIndex, trackTitle]);

  useEffect(() => {
    if (!currentLine || rp.revealMode === 'line') {
      queueMicrotask(() => setRevealedWordCount(999));
      return;
    }
    const words = currentLine.text.trim().split(/\s+/).filter(Boolean);
    if (words.length <= 1) {
      queueMicrotask(() => setRevealedWordCount(words.length));
      return;
    }

    let raf = 0;
    const update = () => {
      if (currentLine.words && currentLine.words.length > 0) {
        const t = effectiveTimeRef.current;
        let count = 0;
        for (const w of currentLine.words) {
          if (t >= w.start) count++;
        }
        setRevealedWordCount(Math.max(1, count));
      } else if (activeWordIndex >= 0) {
        setRevealedWordCount(Math.max(1, activeWordIndex + 1));
      } else {
        const lineStart = currentLine.start;
        const lineEnd = nextLine ? nextLine.start : currentLine.end || lineStart + 3.2;
        const span = Math.max(0.6, Math.min(4.5, lineEnd - lineStart));
        const progress = Math.max(
          0,
          Math.min(1, (effectiveTimeRef.current - lineStart) / (span * 0.85))
        );
        setRevealedWordCount(Math.max(1, Math.ceil(progress * words.length)));
      }
      raf = requestAnimationFrame(update);
    };
    raf = requestAnimationFrame(update);
    return () => cancelAnimationFrame(raf);
  }, [currentLine, nextLine, activeWordIndex, effectiveTimeRef, rp.revealMode]);

  const lcdBg =
    rp.themeColor === 'custom'
      ? rp.customBgColor || '#d60909'
      : RETRO_PHONE_COLORS[rp.themeColor]?.bg || '#d60909';

  const lcdGlow =
    rp.themeColor === 'custom'
      ? `${lcdBg}55`
      : RETRO_PHONE_COLORS[rp.themeColor]?.glow || 'rgba(214, 9, 9, 0.38)';

  const ink = useMemo(() => getContrastInk(lcdBg), [lcdBg]);
  const words = useMemo(
    () => (currentLine ? currentLine.text.trim().split(/\s+/).filter(Boolean) : []),
    [currentLine]
  );

  const visibleWords =
    rp.revealMode === 'line' ? words : words.slice(0, Math.max(1, revealedWordCount));

  const frameMaxWidth =
    rp.frameSize === 'compact'
      ? 'max-w-[380px]'
      : rp.frameSize === 'wide'
      ? 'max-w-[540px]'
      : 'max-w-[460px]';

  const scale = Math.max(0.7, Math.min(1.5, textSize / 100));
  const clockDisplay = rp.clockMode === 'track' ? formatTrackClock(currentTime) : liveClock;
  const centerFooter = rp.footerLabel.trim() || trackArtist || 'myujiku';

  return (
    <div className="w-full flex items-center justify-center py-4 px-2 select-none">
      {/* Outer Phone Bezel */}
      <div
        ref={bezelRef}
        className={`relative w-full ${frameMaxWidth} aspect-square rounded-[46px] bg-[#060608] p-3.5 sm:p-5 border border-white/10 will-change-transform`}
        style={{
          boxShadow: `0 24px 70px rgba(0,0,0,0.85), 0 0 48px ${lcdGlow}`,
          fontFamily: 'var(--font-silkscreen), var(--font-geist-mono), monospace',
          ['--rp-wave-px' as string]: `${Math.round(((rp.waveIntensity ?? 40) / 100) * 9)}px`,
        }}
      >
        {rp.waveEnabled && (rp.waveIntensity ?? 40) > 0 && (
          <style>{`
            @keyframes rpWordWave {
              0%, 100% { transform: translateY(0px); }
              50% { transform: translateY(calc(var(--rp-wave-px, 4px) * -1)); }
            }
          `}</style>
        )}
        {/* Inner Monochrome LCD Screen */}
        <div
          className="relative w-full h-full rounded-[32px] overflow-hidden flex flex-col justify-between px-4 sm:px-5 py-3.5 sm:py-4"
          style={{
            backgroundColor: lcdBg,
            color: ink,
            boxShadow: 'inset 0 0 18px rgba(0,0,0,0.22)',
          }}
        >
          {/* Optional Pixel Dot-Matrix Grid */}
          {rp.lcdGrid && (
            <div
              className="pointer-events-none absolute inset-0 z-10"
              style={{
                opacity: Math.max(0, Math.min(1, (rp.lcdGridIntensity ?? 35) / 100)) * 0.35,
                backgroundImage:
                  'linear-gradient(to right, rgba(0,0,0,0.35) 1px, transparent 1px), linear-gradient(to bottom, rgba(0,0,0,0.35) 1px, transparent 1px)',
                backgroundSize: '3px 3px',
              }}
            />
          )}

          {/* Top Status Bar */}
          <div className="relative z-20 flex items-start justify-between gap-2">
            {/* Left: Signal Tower + Bars + Envelope */}
            <div className="flex items-center gap-1.5 pt-0.5">
              {/* Antenna + Signal Bars */}
              <svg width="34" height="16" viewBox="0 0 34 16" fill="none" stroke={ink} strokeWidth="1.6">
                <path d="M5 14V5M2 5l3 3 3-3M2 5h6" strokeLinecap="square" />
                <rect x="11" y="11" width="2.5" height="3" fill={ink} stroke="none" />
                <rect x="15" y="9" width="2.5" height="5" fill={ink} stroke="none" />
                <rect x="19" y="7" width="2.5" height="7" fill={ink} stroke="none" />
                <rect x="23" y="5" width="2.5" height="9" fill={ink} stroke="none" />
                <rect x="27" y="3" width="2.5" height="11" fill={ink} stroke="none" />
              </svg>
              {/* SMS Envelope */}
              <svg width="16" height="12" viewBox="0 0 16 12" fill="none" stroke={ink} strokeWidth="1.5">
                <rect x="1" y="1" width="14" height="10" />
                <path d="M1 2l7 5 7-5" />
              </svg>
            </div>

            {/* Center Sky Motif */}
            <div className="flex flex-col items-center justify-center min-h-[42px]">
              {rp.skyArt === 'moon_clouds' && (
                <div className="flex flex-col items-center">
                  <svg width="24" height="24" viewBox="0 0 24 24" fill="none">
                    <path
                      d="M15.5 3.5A8.5 8.5 0 1 0 20.5 16.5A6.8 6.8 0 0 1 15.5 3.5Z"
                      fill="#ffffff"
                      style={{ filter: 'drop-shadow(0 0 5px rgba(255,255,255,0.85))' }}
                    />
                  </svg>
                  <svg width="92" height="22" viewBox="0 0 92 22" fill="none" stroke={ink} strokeWidth="1.4" className="-mt-1">
                    <path d="M8 14h24c2 0 3.5-1.5 3.5-3.2 0-1.6-1.2-3-2.8-3.2-.6-2.4-2.8-4.1-5.4-4.1-2.2 0-4.1 1.2-5 3-.8-.5-1.7-.8-2.7-.8-2.6 0-4.8 1.9-5.2 4.4-1.7.3-3 1.7-3 3.4 0 .2 0 .4.1.5H8z" />
                    <path d="M36 19h28c2 0 3.5-1.4 3.5-3 0-1.5-1.1-2.8-2.6-3-.6-2.2-2.7-3.8-5.1-3.8-2 0-3.8 1.1-4.7 2.8-.7-.4-1.6-.7-2.5-.7-2.4 0-4.4 1.8-4.8 4.1-1.6.3-2.8 1.6-2.8 3.1v.5H36z" />
                    <path d="M62 12h22c1.6 0 2.8-1.2 2.8-2.6 0-1.4-1-2.5-2.3-2.7-.5-2-2.2-3.4-4.3-3.4-1.7 0-3.2.9-4 2.3-.6-.4-1.3-.6-2-.6-2 0-3.7 1.5-4 3.5-1.3.2-2.2 1.3-2.2 2.6v.9z" />
                  </svg>
                </div>
              )}
              {rp.skyArt === 'sun_clouds' && (
                <div className="flex flex-col items-center">
                  <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="#ffffff" strokeWidth="2">
                    <circle cx="12" cy="12" r="5" fill="#ffffff" />
                    <path d="M12 2v3M12 19v3M2 12h3M19 12h3M5 5l2 2M17 17l2 2M19 5l-2 2M7 17l-2 2" />
                  </svg>
                </div>
              )}
              {rp.skyArt === 'stars' && (
                <div className="flex items-center gap-3 pt-1">
                  <span className="text-white text-xs drop-shadow">+</span>
                  <span className="text-white text-sm drop-shadow">*</span>
                  <span className="text-white text-xs drop-shadow">+</span>
                </div>
              )}
            </div>

            {/* Right: Clock + Battery */}
            <div className="flex items-center gap-1.5 pt-0.5 text-xs sm:text-sm font-bold tracking-wider">
              <span>{clockDisplay}</span>
              <svg width="24" height="12" viewBox="0 0 24 12" fill="none" stroke={ink} strokeWidth="1.6">
                <rect x="3" y="1" width="20" height="10" rx="1" />
                <rect x="1" y="4" width="2" height="4" fill={ink} stroke="none" />
                <rect x="5" y="3" width="3.5" height="6" fill={ink} stroke="none" />
                <rect x="9.5" y="3" width="3.5" height="6" fill={ink} stroke="none" />
                <rect x="14" y="3" width="3.5" height="6" fill={ink} stroke="none" />
                <rect x="18.5" y="3" width="2.5" height="6" fill={ink} stroke="none" />
              </svg>
            </div>
          </div>

          {/* Center Main Lyric Display */}
          <div className="relative z-20 flex-1 flex items-center py-2 pr-14 sm:pr-20">
            {clearedLines ? (
              <p className="text-xs opacity-60 tracking-widest">_ READY</p>
            ) : isInstrumental ? (
              <div className="space-y-1">
                <p
                  className="font-bold leading-snug tracking-tight"
                  style={{ fontSize: `${1.35 * scale}rem` }}
                >
                  [ INSTRUMENTAL ]
                </p>
                <p className="text-xs opacity-75 truncate">{trackTitle}</p>
              </div>
            ) : visibleWords.length > 0 ? (
              <div
                className="font-bold leading-[1.22] tracking-tight break-words"
                style={{ fontSize: `${1.45 * scale}rem` }}
              >
                {visibleWords.map((word, idx) => {
                  const emoji = rp.showEmojis !== false ? getEmojiForLyricWord(word) : null;
                  return (
                    <span
                      key={`${activeLineIndex}-${idx}`}
                      className="inline-flex items-center gap-1.5 mr-[0.38em]"
                      style={
                        rp.waveEnabled && (rp.waveIntensity ?? 40) > 0
                          ? {
                              animation: `rpWordWave ${(1.8 * 100) / Math.max(50, rp.waveSpeed ?? 100)}s ease-in-out infinite`,
                              animationDelay: `${idx * -0.15}s`,
                            }
                          : undefined
                      }
                    >
                      <span>{word}</span>
                      {emoji && (
                        <StyledLyricEmoji
                          emoji={emoji}
                          variant="pixel_lcd"
                          sizePx={Math.round(26 * scale)}
                          monochromeDark={ink === '#09090b'}
                        />
                      )}
                    </span>
                  );
                })}
              </div>
            ) : (
              <div className="space-y-1">
                <p
                  className="font-bold leading-snug tracking-tight"
                  style={{ fontSize: `${1.25 * scale}rem` }}
                >
                  {trackTitle}
                </p>
                <p className="text-xs opacity-75">{trackArtist}</p>
              </div>
            )}
          </div>

          {/* Bottom-Right Artwork Cutout / Card */}
          {rp.showArtwork && artworkUrl && (
            <div
              className={`absolute right-3.5 sm:right-4 bottom-11 sm:bottom-12 z-20 overflow-hidden border-2 ${
                rp.artworkStyle === 'circle'
                  ? 'w-16 h-16 sm:w-20 sm:h-20 rounded-full'
                  : 'w-16 h-20 sm:w-20 sm:h-24 rounded-lg'
              }`}
              style={{
                borderColor: ink,
                backgroundColor: '#000000',
              }}
            >
              <img
                src={artworkUrl}
                alt={trackTitle}
                className={`w-full h-full object-cover ${
                  rp.artworkStyle === 'dithered' ? 'grayscale contrast-150 brightness-110' : ''
                }`}
              />
            </div>
          )}

          {/* Bottom Soft-Key Bar */}
          {rp.showSoftKeys && (
            <div
              className="relative z-20 pt-2 border-t-2 flex items-center justify-between text-xs sm:text-sm font-bold tracking-wide"
              style={{ borderColor: ink }}
            >
              <button
                type="button"
                onClick={() => setClearedLines(false)}
                className="cursor-pointer hover:opacity-70 transition-opacity lowercase"
              >
                menu
              </button>
              <span className="text-[11px] sm:text-xs opacity-90 truncate max-w-[50%]">
                {centerFooter}
              </span>
              <button
                type="button"
                onClick={() => setClearedLines((v) => !v)}
                className="cursor-pointer hover:opacity-70 transition-opacity lowercase"
              >
                clear
              </button>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

