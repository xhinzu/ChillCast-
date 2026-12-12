'use client';

import React, { useEffect, useState } from 'react';
import Image from 'next/image';
import { isTauri } from '@/lib/desktop';

export default function MobileDownloadGate() {
  const [showGate, setShowGate] = useState(false);

  useEffect(() => {
    if (typeof window === 'undefined') return;
    const isNativeCapacitor = Boolean(
      (window as unknown as { Capacitor?: { isNativePlatform?: () => boolean } }).Capacitor?.isNativePlatform?.()
    );
    if (isNativeCapacitor || isTauri()) return;

    try {
      if (sessionStorage.getItem('myujiku_skip_apk_gate') === '1') return;
    } catch {}

    const isMobileUa = /Android|iPhone|iPad|iPod|Mobile/i.test(navigator.userAgent);
    const isNarrow = window.innerWidth < 768;
    if (isMobileUa || isNarrow) {
      queueMicrotask(() => setShowGate(true));
    }
  }, []);

  if (!showGate) return null;

  return (
    <div className="fixed inset-0 z-[300] bg-[var(--bg-base)] text-[var(--text)] flex flex-col items-center justify-center p-6 text-center select-none overflow-y-auto">
      <div className="w-full max-w-sm rounded-3xl bg-[var(--surface)] border border-[var(--border)] p-7 shadow-2xl space-y-6">
        <div className="w-20 h-20 mx-auto rounded-2xl overflow-hidden bg-[var(--surface-2)] border border-[var(--border)] flex items-center justify-center p-3 shadow-lg">
          <Image
            src="/myujiku-logo.png"
            alt="MyuJiku Logo"
            width={64}
            height={64}
            className="w-full h-full object-contain"
            unoptimized
          />
        </div>

        <div className="space-y-2">
          <h1 className="text-2xl font-extrabold tracking-tight">MyuJiku for Mobile</h1>
          <p className="text-xs text-[var(--muted)] leading-relaxed">
            Install the MyuJiku Android app for the full native mobile player, synced lyrics stages, World Radio, and audio FX.
          </p>
        </div>

        <div className="space-y-3 pt-1">
          <a
            href="/downloads/MyuJiku-mobile.apk"
            download="MyuJiku-mobile.apk"
            className="w-full py-3.5 px-5 rounded-2xl bg-[var(--accent)] text-[var(--accent-contrast)] text-sm font-bold flex items-center justify-center gap-2 shadow-lg active:scale-[0.98] transition"
          >
            <svg className="w-4 h-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5">
              <path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4" />
              <polyline points="7 10 12 15 17 10" />
              <line x1="12" y1="15" x2="12" y2="3" />
            </svg>
            <span>Download APK</span>
          </a>

          <button
            type="button"
            onClick={() => {
              try {
                sessionStorage.setItem('myujiku_skip_apk_gate', '1');
              } catch {}
              setShowGate(false);
            }}
            className="w-full py-2.5 px-4 rounded-xl bg-[var(--surface-2)] border border-[var(--border)] text-xs font-semibold text-[var(--muted)] hover:text-[var(--text)] cursor-pointer"
          >
            Continue in browser
          </button>
        </div>
      </div>
    </div>
  );
}

