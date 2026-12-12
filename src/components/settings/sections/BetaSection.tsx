'use client';

import React from 'react';
import { useSettings } from '@/lib/settings/useSettings';

export default function BetaSection() {
  const { settings, updateSettings, resetSection } = useSettings();
  const betaEnabled = Boolean(settings.beta?.betaModeEnabled);

  return (
    <div className="space-y-6 text-xs text-zinc-300">
      <div className="flex items-center justify-between">
        <div>
          <h3 className="text-sm font-bold text-white tracking-wide uppercase flex items-center gap-2">
            <span className="w-2.5 h-2.5 rounded-full" style={{ backgroundColor: 'var(--accent)' }} />
            Beta Mode
          </h3>
          <p className="text-xs text-zinc-400 mt-0.5">
            Unlock experimental features that are still under active development
          </p>
        </div>
        <button
          type="button"
          onClick={() => resetSection('beta')}
          className="text-xs text-zinc-500 hover:text-zinc-300 transition-colors cursor-pointer"
        >
          Reset Beta
        </button>
      </div>

      <div className="bg-[#17171a] border border-[#282830] rounded-xl p-4 space-y-4">
        <label className="flex items-center justify-between gap-4 cursor-pointer select-none">
          <div>
            <h4 className="text-xs font-semibold text-white">Enable Beta Mode</h4>
            <p className="text-[11px] text-zinc-400 mt-0.5">
              Shows experimental tools such as the Dual Vinyl Pro DJ Mixer in navigation menus.
            </p>
          </div>
          <input
            type="checkbox"
            checked={betaEnabled}
            onChange={(e) => updateSettings('beta', { betaModeEnabled: e.target.checked })}
            className="w-4 h-4 rounded bg-[#202020] border-zinc-600 cursor-pointer accent-[var(--accent)]"
          />
        </label>

        <div className="pt-3 border-t border-[#22222a] text-[11px] text-zinc-400 space-y-1">
          <p className="font-semibold text-zinc-300">Included Beta Features:</p>
          <ul className="list-disc list-inside space-y-0.5">
            <li>Dual Vinyl Pro DJ Mixer (two-deck mixer, 3-band EQ, hot cues, loops, FX, and 8-pad sampler)</li>
          </ul>
        </div>
      </div>
    </div>
  );
}

