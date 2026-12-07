'use client';

import React, { useEffect, useRef } from 'react';
import {
  computeWordVisualState,
  evaluateSpinTimeline,
  evaluateSway,
  hexToRgb,
  lerpHex,
  resolveLatticeSpacing,
  type TextBlockLayout,
} from '@/lib/lyrics/fisheye-sphere';
import type { FisheyeStyleSettings, LyricsQuality } from '@/lib/lyrics/settings';
import { getWordChromaInfo } from '@/lib/lyrics/chroma';

interface FisheyeWebGLCanvasProps {
  layout: TextBlockLayout;
  bgHex: string;
  textHex: string;
  groupKey: string;
  currentTimeRef: React.MutableRefObject<number>;
  fontFamily: string;
  textSizePct: number;
  settings: FisheyeStyleSettings;
  quality: LyricsQuality;
  cameraMovementEnabled: boolean;
  reducedMotion: boolean;
  chromaEnabled: boolean;
  chromaVividness: number;
  trackId?: string;
  spinState: { active: boolean; progress: number };
  onWebglFailed: () => void;
  onFpsUpdate?: (fps: number) => void;
}

const VERT_SRC = `#version 300 es
in vec2 aPos;
out vec2 vUv;
void main() {
  vUv = aPos;
  gl_Position = vec4(aPos, 0.0, 1.0);
}
`;

const FRAG_SRC = `#version 300 es
precision highp float;

in vec2 vUv;
out vec4 fragColor;

uniform sampler2D uTile;
uniform vec2 uResolution;
uniform float uFovRad;
uniform float uYaw;
uniform float uPitch;
uniform float uRoll;
uniform float uLonStep;
uniform float uLatStep;
uniform float uRowOffset;
uniform float uShowCopies;
uniform vec3 uBgColor;
uniform float uVignette;
uniform float uBlurAmount;
uniform int uBlurTaps;
uniform float uFilmGrain;
uniform float uTime;
uniform float uCrossfade;

const float PI = 3.14159265359;

vec3 rotateRay(vec3 r, float yaw, float pitch, float roll) {
  float cr = cos(roll), sr = sin(roll);
  vec3 r1 = vec3(r.x * cr - r.y * sr, r.x * sr + r.y * cr, r.z);
  float cp = cos(pitch), sp = sin(pitch);
  vec3 r2 = vec3(r1.x, r1.y * cp - r1.z * sp, r1.y * sp + r1.z * cp);
  float cy = cos(yaw), sy = sin(yaw);
  return vec3(r2.x * cy + r2.z * sy, r2.y, -r2.x * sy + r2.z * cy);
}

vec4 sampleSphere(vec2 p, float yaw, float pitch, float roll) {
  float r = length(p);
  float theta = r * (uFovRad * 0.5);
  vec3 ray = r < 1e-5
    ? vec3(0.0, 0.0, 1.0)
    : vec3((p.x / r) * sin(theta), (p.y / r) * sin(theta), cos(theta));

  vec3 rot = rotateRay(ray, yaw, pitch, roll);

  // Compute analytic derivatives in uniform control flow BEFORE any early return
  float xzSq = max(1e-4, rot.x * rot.x + rot.z * rot.z);
  vec3 dRotX = dFdx(rot);
  vec3 dRotY = dFdy(rot);
  float dLonDx = (rot.z * dRotX.x - rot.x * dRotX.z) / xzSq;
  float dLonDy = (rot.z * dRotY.x - rot.x * dRotY.z) / xzSq;
  float cosLat = max(0.12, sqrt(max(0.0, 1.0 - rot.y * rot.y)));
  float dLatDx = dRotX.y / cosLat;
  float dLatDy = dRotY.y / cosLat;

  if (theta > PI * 0.96) {
    return vec4(0.0);
  }

  float lon = atan(rot.x, rot.z);
  float lat = asin(clamp(rot.y, -0.999, 0.999));

  float row = floor(lat / uLatStep + 0.5);
  float oddRow = mod(abs(row), 2.0);
  float offset = oddRow > 0.5 ? uRowOffset * uLonStep : 0.0;

  float shiftedLon = lon - offset;
  shiftedLon = atan(sin(shiftedLon), cos(shiftedLon));
  float col = floor(shiftedLon / uLonStep + 0.5);

  if (uShowCopies < 0.5 && (abs(row) > 0.5 || abs(col) > 0.5)) {
    return vec4(0.0);
  }

  float dLon = shiftedLon - col * uLonStep;
  dLon = atan(sin(dLon), cos(dLon));
  float dLat = lat - row * uLatStep;

  float pad = 0.82;
  vec2 cellUv = vec2(dLon / (uLonStep * pad) + 0.5, -dLat / (uLonStep * pad * 0.6667) + 0.5);

  if (cellUv.x <= 0.0 || cellUv.x >= 1.0 || cellUv.y <= 0.0 || cellUv.y >= 1.0) {
    return vec4(0.0);
  }

  vec2 gradX = clamp(vec2(dLonDx / (uLonStep * pad), -dLatDx / (uLonStep * pad * 0.6667)), vec2(-0.25), vec2(0.25));
  vec2 gradY = clamp(vec2(dLonDy / (uLonStep * pad), -dLatDy / (uLonStep * pad * 0.6667)), vec2(-0.25), vec2(0.25));

  float edgeMask = smoothstep(0.0, 0.025, cellUv.x) * smoothstep(1.0, 0.975, cellUv.x)
                 * smoothstep(0.0, 0.025, cellUv.y) * smoothstep(1.0, 0.975, cellUv.y);
  vec4 tex = textureGrad(uTile, cellUv, gradX, gradY);
  float a = tex.a * edgeMask;
  vec3 rgb = tex.a > 0.005 ? tex.rgb / tex.a : tex.rgb;
  return vec4(rgb, a);
}

void main() {
  float aspect = uResolution.x / max(1.0, uResolution.y);
  vec2 p = vec2(vUv.x * aspect, vUv.y);
  float maxDim = max(aspect, 1.0);
  p /= maxDim;

  vec4 textSample = vec4(0.0);
  if (uBlurAmount > 0.02 && uBlurTaps > 1) {
    int taps = clamp(uBlurTaps, 2, 8);
    float totalW = 0.0;
    for (int i = 0; i < 8; i++) {
      if (i >= taps) break;
      float fi = (float(i) / float(taps - 1)) - 0.5;
      float yawOff = fi * uBlurAmount * 0.28;
      float w = 1.0 - abs(fi) * 0.6;
      textSample += sampleSphere(p, uYaw + yawOff, uPitch, uRoll) * w;
      totalW += w;
    }
    textSample /= max(0.001, totalW);
  } else {
    textSample = sampleSphere(p, uYaw, uPitch, uRoll);
  }

  // Radial vignette (bright center, edges darkened)
  float dist = length(vUv * vec2(aspect * 0.72, 0.85));
  float vig = smoothstep(0.12, 1.12, dist) * uVignette;
  vec3 vigColor = mix(uBgColor, uBgColor * 0.38, vig);

  vec3 finalRgb = mix(vigColor, textSample.rgb, clamp(textSample.a * uCrossfade, 0.0, 1.0));

  if (uFilmGrain > 0.5) {
    float n = fract(sin(dot(gl_FragCoord.xy + fract(uTime) * 100.0, vec2(12.9898, 78.233))) * 43758.5453);
    finalRgb += (n - 0.5) * 0.032;
  }

  fragColor = vec4(clamp(finalRgb, 0.0, 1.0), 1.0);
}
`;

export default function FisheyeWebGLCanvas({
  layout,
  bgHex,
  textHex,
  groupKey,
  currentTimeRef,
  fontFamily,
  textSizePct,
  settings,
  quality,
  cameraMovementEnabled,
  reducedMotion,
  chromaEnabled,
  chromaVividness,
  trackId,
  spinState,
  onWebglFailed,
  onFpsUpdate,
}: FisheyeWebGLCanvasProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const tileCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const glStateRef = useRef<{
    gl: WebGL2RenderingContext;
    program: WebGLProgram;
    tex: WebGLTexture;
    uniforms: Record<string, WebGLUniformLocation | null>;
  } | null>(null);

  const propsRef = useRef({
    layout,
    bgHex,
    textHex,
    groupKey,
    fontFamily,
    textSizePct,
    settings,
    quality,
    cameraMovementEnabled,
    reducedMotion,
    chromaEnabled,
    chromaVividness,
    trackId,
    spinState,
  });
  useEffect(() => {
    propsRef.current = {
      layout,
      bgHex,
      textHex,
      groupKey,
      fontFamily,
      textSizePct,
      settings,
      quality,
      cameraMovementEnabled,
      reducedMotion,
      chromaEnabled,
      chromaVividness,
      trackId,
      spinState,
    };
  }, [
    layout,
    bgHex,
    textHex,
    groupKey,
    fontFamily,
    textSizePct,
    settings,
    quality,
    cameraMovementEnabled,
    reducedMotion,
    chromaEnabled,
    chromaVividness,
    trackId,
    spinState,
  ]);

  const autoScaleRef = useRef(1.0);
  const fontReadyRef = useRef(false);
  const lastDrawKeyRef = useRef('');
  const crossfadeStartRef = useRef<number>(0);
  const prevGroupKeyRef = useRef<string>(groupKey);

  useEffect(() => {
    if (prevGroupKeyRef.current !== groupKey) {
      prevGroupKeyRef.current = groupKey;
      crossfadeStartRef.current = performance.now();
    }
  }, [groupKey]);

  // Initialize WebGL2 context once
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const gl = canvas.getContext('webgl2', { antialias: true, alpha: false, powerPreference: 'high-performance' });
    if (!gl) {
      onWebglFailed();
      return;
    }

    const compile = (type: number, src: string) => {
      const sh = gl.createShader(type);
      if (!sh) return null;
      gl.shaderSource(sh, src);
      gl.compileShader(sh);
      if (!gl.getShaderParameter(sh, gl.COMPILE_STATUS)) {
        gl.deleteShader(sh);
        return null;
      }
      return sh;
    };

    const vs = compile(gl.VERTEX_SHADER, VERT_SRC);
    const fs = compile(gl.FRAGMENT_SHADER, FRAG_SRC);
    if (!vs || !fs) {
      onWebglFailed();
      return;
    }

    const program = gl.createProgram();
    if (!program) {
      onWebglFailed();
      return;
    }
    gl.attachShader(program, vs);
    gl.attachShader(program, fs);
    gl.linkProgram(program);
    if (!gl.getProgramParameter(program, gl.LINK_STATUS)) {
      onWebglFailed();
      return;
    }

    const buf = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, buf);
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]), gl.STATIC_DRAW);
    const loc = gl.getAttribLocation(program, 'aPos');
    gl.enableVertexAttribArray(loc);
    gl.vertexAttribPointer(loc, 2, gl.FLOAT, false, 0, 0);

    const tex = gl.createTexture()!;
    gl.bindTexture(gl.TEXTURE_2D, tex);
    gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, true);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, 1, 1, 0, gl.RGBA, gl.UNSIGNED_BYTE, new Uint8Array([0, 0, 0, 0]));
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    lastDrawKeyRef.current = '';

    const aniso =
      gl.getExtension('EXT_texture_filter_anisotropic') ||
      gl.getExtension('WEBKIT_EXT_texture_filter_anisotropic');
    if (aniso) {
      const maxAniso = gl.getParameter(aniso.MAX_TEXTURE_MAX_ANISOTROPY_EXT) || 4;
      gl.texParameterf(gl.TEXTURE_2D, aniso.TEXTURE_MAX_ANISOTROPY_EXT, Math.min(8, maxAniso));
    }

    const uniformNames = [
      'uTile',
      'uResolution',
      'uFovRad',
      'uYaw',
      'uPitch',
      'uRoll',
      'uLonStep',
      'uLatStep',
      'uRowOffset',
      'uShowCopies',
      'uBgColor',
      'uVignette',
      'uBlurAmount',
      'uBlurTaps',
      'uFilmGrain',
      'uTime',
      'uCrossfade',
    ];
    const uniforms: Record<string, WebGLUniformLocation | null> = {};
    for (const u of uniformNames) {
      uniforms[u] = gl.getUniformLocation(program, u);
    }

    glStateRef.current = { gl, program, tex, uniforms };

    // Ensure fonts are loaded before drawing crisp tile text
    if (typeof document !== 'undefined' && document.fonts) {
      void document.fonts.load('700 48px Montserrat').then(() => {
        fontReadyRef.current = true;
        lastDrawKeyRef.current = '';
      });
    } else {
      fontReadyRef.current = true;
    }

    return () => {
      gl.deleteTexture(tex);
      gl.deleteProgram(program);
      gl.deleteShader(vs);
      gl.deleteShader(fs);
      glStateRef.current = null;
    };
  }, [onWebglFailed]);

  // Main render loop (pauses when tab is hidden)
  useEffect(() => {
    let raf = 0;
    let fpsFrames = 0;
    let fpsLast = performance.now();
    let lowFpsAccumMs = 0;

    const drawTileIfNeeded = (nowTimeSec: number) => {
      const state = glStateRef.current;
      if (!state) return;
      const p = propsRef.current;
      const buildSec = Math.max(0.08, (p.settings.tuning?.wordBuildMs ?? 350) / 1000);

      // Build a signature of currently visible words & whether any word is actively fading in
      let activeAnimating = false;
      const visSig: string[] = [];
      for (const line of p.layout.lines) {
        for (const w of line.words) {
          const vs = computeWordVisualState(w.start, nowTimeSec, buildSec, p.settings.wordBuildIn);
          if (vs.visible) {
            const qContrast = Math.round(vs.contrast * 24);
            const qScale = Math.round(vs.scale * 40);
            visSig.push(`${w.text}:${qContrast}:${qScale}`);
            if (nowTimeSec - w.start < buildSec) activeAnimating = true;
          }
        }
      }

      const qMul = p.quality === 'high' ? 1.0 : autoScaleRef.current;
      const drawKey = `${p.groupKey}|${p.bgHex}|${p.textHex}|${p.textSizePct}|${p.fontFamily}|${p.chromaEnabled}|${qMul.toFixed(2)}|${visSig.join(',')}`;
      if (!activeAnimating && drawKey === lastDrawKeyRef.current) {
        return;
      }
      lastDrawKeyRef.current = drawKey;

      const tileW = Math.round(1536 * qMul);
      const tileH = Math.round(1024 * qMul);
      if (!tileCanvasRef.current) {
        tileCanvasRef.current = document.createElement('canvas');
      }
      const tc = tileCanvasRef.current;
      if (tc.width !== tileW || tc.height !== tileH) {
        tc.width = tileW;
        tc.height = tileH;
      }
      const ctx = tc.getContext('2d');
      if (!ctx) return;

      ctx.clearRect(0, 0, tileW, tileH);

      if (p.layout.lines.length > 0) {
        let basePx = 112 * qMul * Math.max(0.7, Math.min(1.5, p.textSizePct / 100));
        const lineHeightFactor = 1.08;

        // Auto-fit horizontally so long phrases never clip off the tile
        let maxLineW = 1;
        for (const line of p.layout.lines) {
          let lw = 0;
          for (const w of line.words) {
            const px = Math.round(basePx * w.scale);
            ctx.font = `${w.italic ? 'italic ' : ''}${w.weight} ${px}px ${p.fontFamily}`;
            lw += ctx.measureText(`${w.text} `).width;
          }
          if (lw > maxLineW) maxLineW = lw;
        }
        const maxAllowedW = p.layout.alignment === 'center' ? tileW * 0.78 : tileW * 0.64;
        if (maxLineW > maxAllowedW) {
          basePx *= maxAllowedW / maxLineW;
        }

        const totalHeight = p.layout.lines.reduce((acc, l) => acc + basePx * l.scale * lineHeightFactor, 0);

        // Sit slightly left of center as in the reference
        const anchorX = p.layout.alignment === 'center' ? tileW * 0.5 : tileW * 0.24;
        let cursorY = tileH * 0.5 - totalHeight * 0.5;

        for (let li = 0; li < p.layout.lines.length; li++) {
          const line = p.layout.lines[li];
          const lineH = basePx * line.scale * lineHeightFactor;
          cursorY += lineH * 0.82;

          // Measure line width if centered
          let cursorX = anchorX;
          if (p.layout.alignment === 'center') {
            let totalW = 0;
            for (const w of line.words) {
              const px = Math.round(basePx * w.scale);
              ctx.font = `${w.italic ? 'italic ' : ''}${w.weight} ${px}px ${p.fontFamily}`;
              totalW += ctx.measureText(`${w.text} `).width;
            }
            cursorX = tileW * 0.5 - totalW * 0.5;
          }

          for (let wi = 0; wi < line.words.length; wi++) {
            const w = line.words[wi];
            const vs = computeWordVisualState(w.start, nowTimeSec, buildSec, p.settings.wordBuildIn);
            if (!vs.visible) continue;

            const px = Math.round(basePx * w.scale);
            ctx.font = `${w.italic ? 'italic ' : ''}${w.weight} ${px}px ${p.fontFamily}`;

            let targetHex = p.textHex;
            if (p.chromaEnabled) {
              targetHex = getWordChromaInfo(p.trackId, li, w.wordIndex, p.chromaVividness).hex;
            }
            const wordColor = lerpHex(p.bgHex, targetHex, vs.contrast);
            ctx.fillStyle = wordColor;
            ctx.shadowBlur = 0;
            ctx.textBaseline = 'alphabetic';

            ctx.save();
            ctx.translate(cursorX, cursorY);
            ctx.scale(vs.scale, vs.scale);
            ctx.fillText(w.text, 0, 0);
            ctx.restore();

            cursorX += ctx.measureText(`${w.text} `).width;
          }

          cursorY += lineH * 0.18;
        }
      }

      const { gl, tex } = state;
      gl.bindTexture(gl.TEXTURE_2D, tex);
      gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, true);
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, tc);
      gl.generateMipmap(gl.TEXTURE_2D);
    };

    const render = (now: number) => {
      if (typeof document !== 'undefined' && document.hidden) {
        raf = requestAnimationFrame(render);
        return;
      }

      const canvas = canvasRef.current;
      const state = glStateRef.current;
      if (!canvas || !state) {
        raf = requestAnimationFrame(render);
        return;
      }

      const p = propsRef.current;
      const rect = canvas.getBoundingClientRect();
      const baseDpr = typeof window !== 'undefined' ? Math.min(2, window.devicePixelRatio || 1) : 1;
      const dpr = p.quality === 'high' ? baseDpr : Math.min(baseDpr, 1.5 * autoScaleRef.current);
      const targetW = Math.max(2, Math.floor(rect.width * dpr));
      const targetH = Math.max(2, Math.floor(rect.height * dpr));
      if (canvas.width !== targetW || canvas.height !== targetH) {
        canvas.width = targetW;
        canvas.height = targetH;
      }

      drawTileIfNeeded(currentTimeRef.current);

      const { gl, program, tex, uniforms } = state;
      gl.viewport(0, 0, canvas.width, canvas.height);
      gl.useProgram(program);
      gl.activeTexture(gl.TEXTURE0);
      gl.bindTexture(gl.TEXTURE_2D, tex);

      const allowMotion = p.cameraMovementEnabled && !p.reducedMotion;
      const sway = allowMotion
        ? evaluateSway(
            now / 1000,
            p.settings.cameraSway,
            p.settings.tuning?.swayYawDeg ?? 3,
            p.settings.tuning?.swayPitchDeg ?? 3,
            p.settings.tuning?.swayRollDeg ?? 2,
            p.settings.tuning?.swayPeriodSec ?? 8
          )
        : { yawDeg: 0, pitchDeg: 0, rollDeg: 0 };

      let spinYaw = 0;
      let spinRoll = 0;
      let blurAmount = 0;
      if (allowMotion && p.settings.spinTransition && p.spinState.active) {
        const sp = evaluateSpinTimeline(p.spinState.progress, p.settings.tuning?.spinAngleDeg ?? 135);
        spinYaw = sp.yawDeg;
        spinRoll = sp.rollDeg;
        blurAmount = sp.blurAmount;
      }

      // Crossfade fallback when camera movement is off or reduced motion is on
      let crossfade = 1.0;
      if (!allowMotion || !p.settings.spinTransition) {
        const elapsed = now - crossfadeStartRef.current;
        if (elapsed < 120) {
          crossfade = Math.max(0.1, elapsed / 120);
        }
      }

      const { lonStepDeg, latStepDeg } = resolveLatticeSpacing(
        p.settings.tileDensity,
        p.settings.tuning?.lonStepDeg ?? 90,
        p.settings.tuning?.latStepDeg ?? 50
      );
      const [r, g, b] = hexToRgb(p.bgHex);

      gl.uniform1i(uniforms.uTile, 0);
      gl.uniform2f(uniforms.uResolution, canvas.width, canvas.height);
      gl.uniform1f(uniforms.uFovRad, (p.settings.fovDeg * Math.PI) / 180);
      gl.uniform1f(uniforms.uYaw, ((sway.yawDeg + spinYaw) * Math.PI) / 180);
      gl.uniform1f(uniforms.uPitch, (sway.pitchDeg * Math.PI) / 180);
      gl.uniform1f(uniforms.uRoll, ((sway.rollDeg + spinRoll) * Math.PI) / 180);
      gl.uniform1f(uniforms.uLonStep, (lonStepDeg * Math.PI) / 180);
      gl.uniform1f(uniforms.uLatStep, (latStepDeg * Math.PI) / 180);
      gl.uniform1f(uniforms.uRowOffset, p.settings.tuning?.rowOffset ?? 0.5);
      gl.uniform1f(uniforms.uShowCopies, p.settings.showSurroundingCopies ? 1.0 : 0.0);
      gl.uniform3f(uniforms.uBgColor, r / 255, g / 255, b / 255);
      gl.uniform1f(uniforms.uVignette, (p.settings.vignetteStrength ?? 45) / 100);
      gl.uniform1f(uniforms.uBlurAmount, blurAmount);
      gl.uniform1i(uniforms.uBlurTaps, autoScaleRef.current < 0.85 ? 4 : 7);
      gl.uniform1f(uniforms.uFilmGrain, p.settings.filmGrain ? 1.0 : 0.0);
      gl.uniform1f(uniforms.uTime, now / 1000);
      gl.uniform1f(uniforms.uCrossfade, crossfade);

      gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);

      // FPS monitoring & Auto quality scaling
      fpsFrames++;
      const dt = now - fpsLast;
      if (dt >= 500) {
        const fps = Math.round((fpsFrames * 1000) / dt);
        onFpsUpdate?.(fps);
        if (p.quality === 'auto') {
          if (fps < 45) {
            lowFpsAccumMs += dt;
            if (lowFpsAccumMs >= 2000 && autoScaleRef.current > 0.65) {
              autoScaleRef.current = 0.65;
              lastDrawKeyRef.current = '';
            }
          } else {
            lowFpsAccumMs = 0;
          }
        } else {
          autoScaleRef.current = 1.0;
        }
        fpsFrames = 0;
        fpsLast = now;
      }

      raf = requestAnimationFrame(render);
    };

    raf = requestAnimationFrame(render);
    return () => cancelAnimationFrame(raf);
  }, [currentTimeRef, onFpsUpdate]);

  return <canvas ref={canvasRef} className="w-full h-full block" />;
}

