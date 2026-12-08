'use client';

import React, { useEffect, useRef, useState } from 'react';
import type { SyncedLyricLine } from '@/lib/lyrics/providers/types';
import type { LyricsSettings } from '@/lib/lyrics/settings';

interface SilhouetteStageProps {
  lines: SyncedLyricLine[];
  activeIndex: number;
  isPlaying: boolean;
  settings: LyricsSettings;
}

export function SilhouetteStage({
  lines,
  activeIndex,
  isPlaying,
  settings,
}: SilhouetteStageProps) {
  const sil = settings.silhouette;
  const glowColor = sil.glowColor || '#ef4444';
  const glowIntensity = sil.glowIntensity ?? 85;
  const textMode = sil.textMode ?? 'behind';
  const invertContrast = sil.invertContrast ?? false;
  const flashOnLine = sil.flashOnLine ?? true;
  const silhouetteScale = sil.silhouetteScale ?? 1.0;
  const showEmojis = sil.showEmojis ?? true;

  const videoRef = useRef<HTMLVideoElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const maskCanvasRef = useRef<HTMLCanvasElement | null>(null);

  const [flashActive, setFlashActive] = useState(false);

  const activeLine = activeIndex >= 0 && activeIndex < lines.length ? lines[activeIndex] : null;
  const activeText = activeLine?.text?.trim() || '';

  // Pulse/flash on new lyric line
  useEffect(() => {
    if (!flashOnLine || activeIndex < 0) return;
    const t0 = queueMicrotask(() => setFlashActive(true));
    void t0;
    const timer = window.setTimeout(() => setFlashActive(false), 160);
    return () => window.clearTimeout(timer);
  }, [activeIndex, flashOnLine]);

  // Sync video playback with isPlaying
  useEffect(() => {
    const video = videoRef.current;
    if (!video) return;
    if (isPlaying) {
      video.play().catch(() => {});
    } else {
      video.pause();
    }
  }, [isPlaying]);

  // Render Bad Apple silhouette + changeable-color rim glow onto canvas
  useEffect(() => {
    const video = videoRef.current;
    const canvas = canvasRef.current;
    if (!video || !canvas) return;

    const ctx = canvas.getContext('2d', { willReadFrequently: false });
    if (!ctx) return;

    if (!maskCanvasRef.current) {
      maskCanvasRef.current = document.createElement('canvas');
      maskCanvasRef.current.width = 480;
      maskCanvasRef.current.height = 360;
    }
    const maskCanvas = maskCanvasRef.current;
    const maskCtx = maskCanvas.getContext('2d', { willReadFrequently: true });
    if (!maskCtx) return;

    let rafId = 0;

    const renderFrame = () => {
      if (video.readyState >= 2) {
        const mw = maskCanvas.width;
        const mh = maskCanvas.height;
        maskCtx.drawImage(video, 0, 0, mw, mh);

        const imgData = maskCtx.getImageData(0, 0, mw, mh);
        const data = imgData.data;

        // Convert Bad Apple black-and-white frame into pure black silhouette + transparent bg
        for (let i = 0; i < data.length; i += 4) {
          const luma = data[i] * 0.299 + data[i + 1] * 0.587 + data[i + 2] * 0.114;
          if (luma < 128) {
            data[i] = 5;
            data[i + 1] = 5;
            data[i + 2] = 7;
            data[i + 3] = 255;
          } else {
            data[i + 3] = 0;
          }
        }
        maskCtx.putImageData(imgData, 0, 0);

        const cw = canvas.width;
        const ch = canvas.height;
        ctx.clearRect(0, 0, cw, ch);

        const drawW = cw * silhouetteScale;
        const drawH = ch * silhouetteScale;
        const dx = (cw - drawW) / 2;
        const dy = (ch - drawH) / 2;

        const blurPx = (glowIntensity / 100) * 28;
        const rimOffset = Math.max(2, (glowIntensity / 100) * 5);

        // 1. Crisp outer glow + rim light behind the silhouette
        ctx.save();
        ctx.shadowColor = glowColor;
        ctx.shadowBlur = blurPx;
        ctx.shadowOffsetX = -rimOffset;
        ctx.shadowOffsetY = 0;
        ctx.drawImage(maskCanvas, dx, dy, drawW, drawH);

        ctx.shadowOffsetX = rimOffset;
        ctx.shadowOffsetY = -rimOffset * 0.5;
        ctx.drawImage(maskCanvas, dx, dy, drawW, drawH);
        ctx.restore();

        // 2. Pure black silhouette on top
        ctx.drawImage(maskCanvas, dx, dy, drawW, drawH);
      }

      rafId = requestAnimationFrame(renderFrame);
    };

    rafId = requestAnimationFrame(renderFrame);
    return () => cancelAnimationFrame(rafId);
  }, [glowColor, glowIntensity, silhouetteScale]);

  const bgClass = invertContrast
    ? flashActive
      ? 'bg-zinc-200'
      : 'bg-[#f3f3f5]'
    : flashActive
      ? 'bg-zinc-900'
      : 'bg-[#08080a]';

  // Dynamic font size so short punchy lines fill the screen like the reference video
  const wordCount = activeText ? activeText.split(/\s+/).length : 0;
  const charCount = activeText.length;
  const baseScale = (settings.textSize || 100) / 100;
  let fontSizeClamp = 'clamp(3.2rem, 11vw, 9.5rem)';
  if (charCount <= 8 && wordCount <= 2) {
    fontSizeClamp = 'clamp(5rem, 18vw, 15rem)';
  } else if (charCount <= 22) {
    fontSizeClamp = 'clamp(3.8rem, 13vw, 11rem)';
  } else if (charCount > 45) {
    fontSizeClamp = 'clamp(2.2rem, 6.5vw, 5.5rem)';
  }

  return (
    <div
      className={`relative w-full h-full overflow-hidden flex items-center justify-center transition-colors duration-150 select-none ${bgClass}`}
    >
      {/* Hidden source video for Bad Apple silhouette */}
      <video
        ref={videoRef}
        src="/lyrics/silhouette/bad-apple.mp4"
        muted
        loop
        autoPlay
        playsInline
        preload="auto"
        className="hidden"
      />

      {/* Giant Lyric Text Layer */}
      {activeText && (
        <div
          className={`absolute inset-0 flex items-center justify-center px-6 text-center pointer-events-none transition-transform duration-150 ${
            textMode === 'behind' ? 'z-0' : 'z-20'
          } ${flashActive ? 'scale-[1.03]' : 'scale-100'}`}
          style={{
            transform: `scale(${baseScale * (flashActive ? 1.03 : 1)})`,
          }}
        >
          <div
            className="font-black uppercase tracking-tighter leading-[0.86] break-words max-w-[92vw]"
            style={{
              fontSize: fontSizeClamp,
              color: glowColor,
              textShadow:
                textMode === 'front'
                  ? `0 0 24px ${glowColor}66, 0 4px 18px rgba(0,0,0,0.85)`
                  : `0 0 32px ${glowColor}44`,
            }}
          >
            {activeText}
          </div>
        </div>
      )}

      {/* Bad Apple Silhouette Canvas with Changeable Rim Glow */}
      <canvas
        ref={canvasRef}
        width={960}
        height={720}
        className="relative z-10 w-full h-full object-contain pointer-events-none"
      />
    </div>
  );
}
