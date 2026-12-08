'use client';

import React, { useEffect, useRef } from 'react';
import { getEmojiForLyricWord } from '@/lib/lyrics/emojiMap';

export type StyledEmojiVariant =
  | 'pixel_lcd'   // 14x14 monochrome pixelated LCD ink (Retro Phone)
  | 'pixel_color' // 16x16 retro 16-bit pixelated color (Windows 98 / Collage pixel)
  | 'glow'        // Soft glowing drop shadow (Player)
  | 'collage'     // Tilted crisp sticker badge (Collage)
  | 'chat';       // Clean inline chat emoji (Chat Bubbles)

interface StyledLyricEmojiProps {
  emoji: string;
  variant: StyledEmojiVariant;
  sizePx?: number;
  monochromeDark?: boolean;
  accentColor?: string;
}

export function findEmojisInText(text: string, maxCount = 2): string[] {
  const words = text.trim().split(/\s+/);
  const found: string[] = [];
  for (const w of words) {
    const em = getEmojiForLyricWord(w);
    if (em && !found.includes(em)) {
      found.push(em);
      if (found.length >= maxCount) break;
    }
  }
  return found;
}

export function StyledLyricEmoji({
  emoji,
  variant,
  sizePx = 28,
  monochromeDark = true,
  accentColor,
}: StyledLyricEmojiProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const isPixel = variant === 'pixel_lcd' || variant === 'pixel_color';

  useEffect(() => {
    if (!isPixel) return;
    const canvas = canvasRef.current;
    if (!canvas) return;
    const grid = variant === 'pixel_lcd' ? 14 : 16;
    canvas.width = grid;
    canvas.height = grid;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    ctx.clearRect(0, 0, grid, grid);
    ctx.imageSmoothingEnabled = false;
    ctx.font = `${Math.round(grid * 0.84)}px "Apple Color Emoji", "Segoe UI Emoji", "Noto Color Emoji", sans-serif`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(emoji, grid / 2, grid / 2 + 1);
  }, [emoji, variant, isPixel]);

  if (isPixel) {
    return (
      <canvas
        ref={canvasRef}
        aria-hidden="true"
        className="inline-block align-middle shrink-0"
        style={{
          width: `${sizePx}px`,
          height: `${sizePx}px`,
          imageRendering: 'pixelated',
          filter:
            variant === 'pixel_lcd'
              ? monochromeDark
                ? 'grayscale(1) contrast(2.2) brightness(0.75)'
                : 'grayscale(1) contrast(2.2) invert(1)'
              : 'contrast(1.15)',
        }}
      />
    );
  }

  if (variant === 'glow') {
    return (
      <span
        aria-hidden="true"
        className="inline-block align-middle"
        style={{
          fontSize: `${sizePx}px`,
          lineHeight: 1,
          filter: 'drop-shadow(0 0 10px rgba(255,255,255,0.75))',
        }}
      >
        {emoji}
      </span>
    );
  }

  if (variant === 'collage') {
    return (
      <span
        aria-hidden="true"
        className="inline-flex items-center justify-center px-1.5 py-0.5 rounded-md border-2 border-black shadow-md rotate-3 align-middle"
        style={{
          fontSize: `${sizePx}px`,
          lineHeight: 1,
          backgroundColor: accentColor || '#ffffff',
        }}
      >
        {emoji}
      </span>
    );
  }

  return (
    <span
      aria-hidden="true"
      className="inline-block align-middle"
      style={{ fontSize: `${sizePx}px`, lineHeight: 1 }}
    >
      {emoji}
    </span>
  );
}

