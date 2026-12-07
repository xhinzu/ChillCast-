'use client';

import React, { useEffect, useRef } from 'react';
import {
  computeDooreyeWordState,
  evaluateDooreyeSpin,
  evaluateDooreyeSway,
  hexToRgb,
  lerpHex,
  type DooreyeBlockLayout,
} from '@/lib/lyrics/dooreye-engine';
import type { DooreyeStyleSettings, LyricsQuality } from '@/lib/lyrics/settings';
import { getWordChromaInfo } from '@/lib/lyrics/chroma';

interface DooreyeWebGLCanvasProps {
  layout: DooreyeBlockLayout;
  bgHex: string;
  textHex: string;
  groupKey: string;
  currentTimeRef: React.MutableRefObject<number>;
  fontFamily: string;
  textSizePct: number;
  settings: DooreyeStyleSettings;
  quality: LyricsQuality;
  cameraMovementEnabled: boolean;
  reducedMotion: boolean;
  chromaEnabled: boolean;
  chromaVividness: number;
  trackId?: string;
  spinState: { active: boolean; progress: number };
  onWebglFailed: () => void;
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
uniform float uShowCopies;
uniform vec3 uBgColor;
uniform float uVignette;
uniform float uBlurAmount;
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

vec4 samplePeephole(vec2 p, float yaw, float pitch, float roll) {
  float r = length(p);
  float theta = r * (uFovRad * 0.5);
  vec3 ray = r < 1e-5
    ? vec3(0.0, 0.0, 1.0)
    : vec3((p.x / r) * sin(theta), (p.y / r) * sin(theta), cos(theta));

  vec3 rot = rotateRay(ray, yaw, pitch, roll);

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
  float offset = oddRow > 0.5 ? 0.5 * uLonStep : 0.0;

  float shiftedLon = lon - offset;
  shiftedLon = atan(sin(shiftedLon), cos(shiftedLon));
  float col = floor(shiftedLon / uLonStep + 0.5);

  if (uShowCopies < 0.5 && (abs(row) > 0.5 || abs(col) > 0.5)) {
    return vec4(0.0);
  }

  float dLon = shiftedLon - col * uLonStep;
  dLon = atan(sin(dLon), cos(dLon));
  float dLat = lat - row * uLatStep;

  float pad = 0.88;
  vec2 cellUv = vec2(dLon / (uLonStep * pad) + 0.5, -dLat / (uLatStep * pad) + 0.5);

  if (cellUv.x <= 0.0 || cellUv.x >= 1.0 || cellUv.y <= 0.0 || cellUv.y >= 1.0) {
    return vec4(0.0);
  }

  vec2 gradX = clamp(vec2(dLonDx / (uLonStep * pad), -dLatDx / (uLatStep * pad)), vec2(-0.25), vec2(0.25));
  vec2 gradY = clamp(vec2(dLonDy / (uLonStep * pad), -dLatDy / (uLatStep * pad)), vec2(-0.25), vec2(0.25));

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
  // Keep vertical FOV consistent and aspect-correct on wide screens
  p *= 1.0;

  vec4 textSample = vec4(0.0);
  if (uBlurAmount > 0.02) {
    float totalW = 0.0;
    for (int i = 0; i < 6; i++) {
      float fi = (float(i) / 5.0) - 0.5;
      float yawOff = fi * uBlurAmount * 0.25;
      float w = 1.0 - abs(fi) * 0.6;
      textSample += samplePeephole(p, uYaw + yawOff, uPitch, uRoll) * w;
      totalW += w;
    }
    textSample /= max(0.001, totalW);
  } else {
    textSample = samplePeephole(p, uYaw, uPitch, uRoll);
  }

  // Strong peephole door-eye vignette: bright center, corners darken to near-black
  float dist = length(vUv * vec2(aspect * 0.62, 0.92));
  float vig = smoothstep(0.30, 1.05, dist) * uVignette;
  vec3 vigColor = mix(uBgColor, vec3(0.02), vig);

  vec3 finalRgb = mix(vigColor, textSample.rgb, clamp(textSample.a * uCrossfade, 0.0, 1.0));

  if (uFilmGrain > 0.5) {
    float n = fract(sin(dot(gl_FragCoord.xy + fract(uTime) * 100.0, vec2(12.9898, 78.233))) * 43758.5453);
    finalRgb += (n - 0.5) * 0.03;
  }

  fragColor = vec4(clamp(finalRgb, 0.0, 1.0), 1.0);
}
`;

export default function DooreyeWebGLCanvas({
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
}: DooreyeWebGLCanvasProps) {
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

  const lastDrawKeyRef = useRef('');
  const crossfadeStartRef = useRef<number>(0);
  const prevGroupKeyRef = useRef<string>(groupKey);

  useEffect(() => {
    if (prevGroupKeyRef.current !== groupKey) {
      prevGroupKeyRef.current = groupKey;
      crossfadeStartRef.current = performance.now();
    }
  }, [groupKey]);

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

    const aniso =
      gl.getExtension('EXT_texture_filter_anisotropic') ||
      gl.getExtension('WEBKIT_EXT_texture_filter_anisotropic');
    if (aniso) {
      const maxAniso = gl.getParameter(aniso.MAX_TEXTURE_MAX_ANISOTROPY_EXT) || 4;
      gl.texParameterf(gl.TEXTURE_2D, aniso.TEXTURE_MAX_ANISOTROPY_EXT, Math.min(8, maxAniso));
    }

    const names = [
      'uTile',
      'uResolution',
      'uFovRad',
      'uYaw',
      'uPitch',
      'uRoll',
      'uLonStep',
      'uLatStep',
      'uShowCopies',
      'uBgColor',
      'uVignette',
      'uBlurAmount',
      'uFilmGrain',
      'uTime',
      'uCrossfade',
    ];
    const uniforms: Record<string, WebGLUniformLocation | null> = {};
    for (const u of names) uniforms[u] = gl.getUniformLocation(program, u);

    lastDrawKeyRef.current = '';
    glStateRef.current = { gl, program, tex, uniforms };

    if (typeof document !== 'undefined' && document.fonts) {
      void document.fonts.load('700 48px Montserrat').then(() => {
        lastDrawKeyRef.current = '';
      });
    }

    return () => {
      gl.deleteTexture(tex);
      gl.deleteProgram(program);
      gl.deleteShader(vs);
      gl.deleteShader(fs);
      glStateRef.current = null;
    };
  }, [onWebglFailed]);

  useEffect(() => {
    let raf = 0;

    const drawTileIfNeeded = (nowTimeSec: number) => {
      const state = glStateRef.current;
      if (!state) return;
      const p = propsRef.current;

      let activeAnimating = false;
      const visSig: string[] = [];
      for (const line of p.layout.lines) {
        for (const w of line.words) {
          const vs = computeDooreyeWordState(w.start, nowTimeSec, 0.35);
          if (vs.visible) {
            visSig.push(`${w.text}:${Math.round(vs.contrast * 24)}:${Math.round(vs.scale * 40)}`);
            if (nowTimeSec - w.start < 0.35) activeAnimating = true;
          }
        }
      }

      const qMul = p.quality === 'high' ? 1.0 : 0.85;
      const drawKey = `${p.groupKey}|${p.bgHex}|${p.textHex}|${p.textSizePct}|${p.fontFamily}|${p.chromaEnabled}|${qMul}|${visSig.join(',')}`;
      if (!activeAnimating && drawKey === lastDrawKeyRef.current) return;
      lastDrawKeyRef.current = drawKey;

      const tileW = Math.round(1536 * qMul);
      const tileH = Math.round(1024 * qMul);
      if (!tileCanvasRef.current) tileCanvasRef.current = document.createElement('canvas');
      const tc = tileCanvasRef.current;
      if (tc.width !== tileW || tc.height !== tileH) {
        tc.width = tileW;
        tc.height = tileH;
      }
      const ctx = tc.getContext('2d');
      if (!ctx) return;

      ctx.clearRect(0, 0, tileW, tileH);

      if (p.layout.lines.length > 0) {
        let basePx = 220 * qMul * Math.max(0.7, Math.min(1.5, p.textSizePct / 100));
        const lineHeightFactor = 1.05;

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
        const maxAllowedW = tileW * 0.76;
        if (maxLineW > maxAllowedW) basePx *= maxAllowedW / maxLineW;

        const totalHeight = p.layout.lines.reduce((acc, l) => acc + basePx * l.scale * lineHeightFactor, 0);
        const maxAllowedH = tileH * 0.80;
        if (totalHeight > maxAllowedH) basePx *= maxAllowedH / totalHeight;

        // Recompute widest line after scaling so we can center the left-aligned block cleanly
        let finalMaxW = 0;
        for (const line of p.layout.lines) {
          let lw = 0;
          for (const w of line.words) {
            const px = Math.round(basePx * w.scale);
            ctx.font = `${w.italic ? 'italic ' : ''}${w.weight} ${px}px ${p.fontFamily}`;
            lw += ctx.measureText(`${w.text} `).width;
          }
          if (lw > finalMaxW) finalMaxW = lw;
        }

        const finalTotalH = p.layout.lines.reduce((acc, l) => acc + basePx * l.scale * lineHeightFactor, 0);
        let cursorY = tileH * 0.5 - finalTotalH * 0.5;
        const leftAnchor = tileW * 0.5 - finalMaxW * 0.5;

        for (let li = 0; li < p.layout.lines.length; li++) {
          const line = p.layout.lines[li];
          const lineH = basePx * line.scale * lineHeightFactor;
          cursorY += lineH * 0.82;

          let cursorX = leftAnchor;
          if (p.layout.alignment === 'center') {
            let totalW = 0;
            for (const w of line.words) {
              const px = Math.round(basePx * w.scale);
              ctx.font = `${w.italic ? 'italic ' : ''}${w.weight} ${px}px ${p.fontFamily}`;
              totalW += ctx.measureText(`${w.text} `).width;
            }
            cursorX = tileW * 0.5 - totalW * 0.5;
          }

          for (const w of line.words) {
            const vs = computeDooreyeWordState(w.start, nowTimeSec, 0.35);
            if (!vs.visible) continue;

            const px = Math.round(basePx * w.scale);
            ctx.font = `${w.italic ? 'italic ' : ''}${w.weight} ${px}px ${p.fontFamily}`;
            const targetHex = p.chromaEnabled
              ? getWordChromaInfo(p.trackId, li, w.wordIndex, p.chromaVividness).hex
              : p.textHex;
            ctx.fillStyle = lerpHex(p.bgHex, targetHex, vs.contrast);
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
      const dpr = typeof window !== 'undefined' ? Math.min(2, window.devicePixelRatio || 1) : 1;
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
        ? evaluateDooreyeSway(now / 1000, p.settings.cameraSway)
        : { yawDeg: 0, pitchDeg: 0, rollDeg: 0 };

      let spinYaw = 0;
      let spinRoll = 0;
      let blurAmount = 0;
      if (allowMotion && p.settings.spinTransition && p.spinState.active) {
        const sp = evaluateDooreyeSpin(p.spinState.progress);
        spinYaw = sp.yawDeg;
        spinRoll = sp.rollDeg;
        blurAmount = sp.blurAmount;
      }

      let crossfade = 1.0;
      if (!allowMotion || !p.settings.spinTransition) {
        const elapsed = now - crossfadeStartRef.current;
        if (elapsed < 120) crossfade = Math.max(0.1, elapsed / 120);
      }

      const lonDeg = p.settings.ringSpacingDeg ?? 62;
      const latDeg = Math.round(lonDeg * 0.71);
      const [r, g, b] = hexToRgb(p.bgHex);

      gl.uniform1i(uniforms.uTile, 0);
      gl.uniform2f(uniforms.uResolution, canvas.width, canvas.height);
      gl.uniform1f(uniforms.uFovRad, ((p.settings.fovDeg ?? 145) * Math.PI) / 180);
      gl.uniform1f(uniforms.uYaw, ((sway.yawDeg + spinYaw) * Math.PI) / 180);
      gl.uniform1f(uniforms.uPitch, (sway.pitchDeg * Math.PI) / 180);
      gl.uniform1f(uniforms.uRoll, ((sway.rollDeg + spinRoll) * Math.PI) / 180);
      gl.uniform1f(uniforms.uLonStep, (lonDeg * Math.PI) / 180);
      gl.uniform1f(uniforms.uLatStep, (latDeg * Math.PI) / 180);
      gl.uniform1f(uniforms.uShowCopies, p.settings.showCopies ? 1.0 : 0.0);
      gl.uniform3f(uniforms.uBgColor, r / 255, g / 255, b / 255);
      gl.uniform1f(uniforms.uVignette, (p.settings.vignetteStrength ?? 85) / 100);
      gl.uniform1f(uniforms.uBlurAmount, blurAmount);
      gl.uniform1f(uniforms.uFilmGrain, p.settings.filmGrain ? 1.0 : 0.0);
      gl.uniform1f(uniforms.uTime, now / 1000);
      gl.uniform1f(uniforms.uCrossfade, crossfade);

      gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
      raf = requestAnimationFrame(render);
    };

    raf = requestAnimationFrame(render);
    return () => cancelAnimationFrame(raf);
  }, [currentTimeRef]);

  return <canvas ref={canvasRef} className="w-full h-full block" />;
}

