'use client';

import React, { useState, useEffect } from 'react';

export const ONBOARDING_DISMISSED_KEY = 'myujiku_onboarding_dismissed_v1';

interface GuideStep {
  title: string;
  subtitle: string;
  whatToPress: string[];
  icon: React.ReactNode;
}

const GUIDE_STEPS: GuideStep[] = [
  {
    title: 'Search & Playlists',
    subtitle: 'Find any song cleanly without duplicate clutter',
    whatToPress: [
      'Use the Search bar at the top (or the Search tab on mobile) to look up any song or artist.',
      'Use the Smart Sort / Show All toggle to switch between deduplicated official tracks with album art and raw results.',
      'Press + on any track to save it to Liked Songs or a custom playlist in your Library.',
    ],
    icon: (
      <svg className="w-6 h-6" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
        <circle cx="11" cy="11" r="8" />
        <path d="m21 21-4.3-4.3" />
      </svg>
    ),
  },
  {
    title: 'Synced Lyrics & 15 Visual Styles',
    subtitle: 'Customize how lyrics look and fix timing anytime',
    whatToPress: [
      'Press Lyrics in the sidebar (or Studio -> Live Lyrics Stage on mobile) to open full-screen lyrics.',
      'Press Style in the top-right header to switch between Classic, Disc, Windows 98, Retro Phone, Chat Bubbles, Collage, and more.',
      'Press Lyrics in the header for Add lyrics, Wrong timing?, Wrong lyrics?, and Versions / LRC.',
    ],
    icon: (
      <svg className="w-6 h-6" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
        <path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z" />
      </svg>
    ),
  },
  {
    title: 'Audio FX, Equalizer & Ambience',
    subtitle: 'Shape your sound with real-time Web Audio DSP',
    whatToPress: [
      'Press FX on the bottom player bar (or inside the mobile Now Playing sheet) for 8D Spatial Audio, Reverb, Muffled, Chorus, and 10-band EQ.',
      'Press Ambience in the sidebar or Studio to layer rain, cafe, fireplace, and lo-fi background sounds.',
    ],
    icon: (
      <svg className="w-6 h-6" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
        <path d="M4 21v-7M4 10V3M12 21v-9M12 8V3M20 21v-5M20 12V3M1 14h6M9 8h6M17 16h6" />
      </svg>
    ),
  },
  {
    title: 'Listen Together & World Radio',
    subtitle: 'Stream live with friends or spin the 3D radio globe',
    whatToPress: [
      'Press Listen Together to create or join a synchronized room code with shared queue and chat.',
      'Press Radio to explore live FM stations around the world on an interactive 3D globe.',
    ],
    icon: (
      <svg className="w-6 h-6" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
        <circle cx="12" cy="12" r="9" />
        <path d="M3.6 9h16.8M3.6 15h16.8M12 3a14 14 0 0 0 0 18M12 3a14 14 0 0 1 0 18" />
      </svg>
    ),
  },
  {
    title: 'Themes, Miniplayer & Beta Mode',
    subtitle: 'Personalize the entire app to match your setup',
    whatToPress: [
      'Press Settings (gear icon) to switch Themes & Skins (Dark, Light, AMOLED, Windows XP, Xbox, PSP, Starboy, and more).',
      'In Settings -> Playback, pick your Miniplayer Style (Normal, MacBook Dynamic Island, Scroll Wheel, or Subtle Lyrics).',
      'In Settings -> Beta Mode, turn on Beta Mode to unlock the Dual Vinyl Pro DJ Mixer.',
    ],
    icon: (
      <svg className="w-6 h-6" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
        <circle cx="12" cy="12" r="3" />
        <path d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 1 1-2.83 2.83l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 0 1-4 0v-.09A1.65 1.65 0 0 0 9 19.4a1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 1 1-2.83-2.83l.06-.06a1.65 1.65 0 0 0 .33-1.82 1.65 1.65 0 0 0-1.51-1H3a2 2 0 0 1 0-4h.09A1.65 1.65 0 0 0 4.6 9a1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 1 1 2.83-2.83l.06.06a1.65 1.65 0 0 0 1.82.33H9a1.65 1.65 0 0 0 1-1.51V3a2 2 0 0 1 4 0v.09a1.65 1.65 0 0 0 1 1.51 1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 1 1 2.83 2.83l-.06.06a1.65 1.65 0 0 0-.33 1.82V9c.26.604.852.997 1.51 1H21a2 2 0 0 1 0 4h-.09a1.65 1.65 0 0 0-1.51 1z" />
      </svg>
    ),
  },
];

export default function FirstTimeGuideModal() {
  const [isOpen, setIsOpen] = useState(false);
  const [stepIdx, setStepIdx] = useState(0);
  const [dontShowAgain, setDontShowAgain] = useState(true);

  useEffect(() => {
    if (typeof window === 'undefined') return;
    try {
      const dismissed = localStorage.getItem(ONBOARDING_DISMISSED_KEY);
      if (dismissed !== '1') {
        queueMicrotask(() => setIsOpen(true));
      }
    } catch {
      queueMicrotask(() => setIsOpen(true));
    }

    const handleOpen = () => {
      setStepIdx(0);
      setIsOpen(true);
    };
    window.addEventListener('myujiku_open_guide', handleOpen);
    return () => window.removeEventListener('myujiku_open_guide', handleOpen);
  }, []);

  if (!isOpen) return null;

  const current = GUIDE_STEPS[stepIdx];
  const isLast = stepIdx === GUIDE_STEPS.length - 1;

  const handleClose = () => {
    if (dontShowAgain) {
      try {
        localStorage.setItem(ONBOARDING_DISMISSED_KEY, '1');
      } catch {}
    }
    setIsOpen(false);
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Welcome Guide"
      className="fixed inset-0 z-[200] bg-black/75 backdrop-blur-md flex items-center justify-center p-4 select-none"
    >
      <div className="w-full max-w-lg rounded-2xl bg-[var(--surface)] border border-[var(--border)] text-[var(--text)] shadow-2xl overflow-hidden flex flex-col">
        {/* Header */}
        <div className="flex items-center justify-between px-5 py-4 border-b border-[var(--border)]">
          <div className="flex items-center gap-2.5">
            <div className="w-9 h-9 rounded-xl bg-[var(--surface-2)] border border-[var(--border)] flex items-center justify-center text-[var(--accent)]">
              {current.icon}
            </div>
            <div>
              <p className="text-[10px] font-bold uppercase tracking-wider text-[var(--muted)]">
                Quick Guide • Step {stepIdx + 1} of {GUIDE_STEPS.length}
              </p>
              <h2 className="text-base font-bold tracking-tight">{current.title}</h2>
            </div>
          </div>

          <button
            type="button"
            onClick={handleClose}
            className="px-3 py-1.5 rounded-lg bg-[var(--surface-2)] border border-[var(--border)] text-xs font-semibold text-[var(--muted)] hover:text-[var(--text)] cursor-pointer"
          >
            Skip
          </button>
        </div>

        {/* Body */}
        <div className="p-5 space-y-4">
          <p className="text-xs text-[var(--muted)]">{current.subtitle}</p>

          <div className="space-y-2.5">
            {current.whatToPress.map((line, i) => (
              <div
                key={i}
                className="flex items-start gap-3 p-3 rounded-xl bg-[var(--surface-2)] border border-[var(--border)]"
              >
                <span className="w-5 h-5 rounded-full bg-[var(--accent)] text-[var(--accent-contrast)] text-[11px] font-bold flex items-center justify-center shrink-0 mt-0.5">
                  {i + 1}
                </span>
                <p className="text-xs leading-relaxed text-[var(--text)]">{line}</p>
              </div>
            ))}
          </div>

          {/* Step Dots */}
          <div className="flex items-center justify-center gap-1.5 pt-1">
            {GUIDE_STEPS.map((_, idx) => (
              <button
                key={idx}
                type="button"
                onClick={() => setStepIdx(idx)}
                aria-label={`Go to step ${idx + 1}`}
                className={`h-1.5 rounded-full transition-all cursor-pointer ${
                  idx === stepIdx ? 'w-6 bg-[var(--accent)]' : 'w-2 bg-[var(--border)]'
                }`}
              />
            ))}
          </div>
        </div>

        {/* Footer: Do not show again + Prev/Next */}
        <div className="px-5 py-3.5 border-t border-[var(--border)] bg-[var(--bg-base)]/60 flex flex-wrap items-center justify-between gap-3">
          <label className="flex items-center gap-2 text-xs text-[var(--muted)] cursor-pointer select-none">
            <input
              type="checkbox"
              checked={dontShowAgain}
              onChange={(e) => setDontShowAgain(e.target.checked)}
              className="w-4 h-4 rounded accent-[var(--accent)] cursor-pointer"
            />
            <span>Do not show again</span>
          </label>

          <div className="flex items-center gap-2">
            {stepIdx > 0 && (
              <button
                type="button"
                onClick={() => setStepIdx((i) => Math.max(0, i - 1))}
                className="px-3.5 py-2 rounded-xl bg-[var(--surface-2)] border border-[var(--border)] text-xs font-semibold cursor-pointer"
              >
                Back
              </button>
            )}

            {isLast ? (
              <button
                type="button"
                onClick={handleClose}
                className="px-4 py-2 rounded-xl bg-[var(--accent)] text-[var(--accent-contrast)] text-xs font-bold cursor-pointer"
              >
                Get Started
              </button>
            ) : (
              <button
                type="button"
                onClick={() => setStepIdx((i) => Math.min(GUIDE_STEPS.length - 1, i + 1))}
                className="px-4 py-2 rounded-xl bg-[var(--accent)] text-[var(--accent-contrast)] text-xs font-bold cursor-pointer"
              >
                Next
              </button>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}

