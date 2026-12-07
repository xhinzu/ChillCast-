import type { RadioBrowserStation } from './directory';
import {
  AM_MAX,
  AM_MIN,
  AM_MIN_SPACING,
  AM_STEP,
  FM_MAX,
  FM_MIN,
  FM_MIN_SPACING,
  FM_STEP,
  createPersonalStations,
  type RadioStation,
} from './stations';

const FM_FREQ_REGEX = /(?:^|[^\d.])(8[89]\.\d|9\d\.\d|10[0-8]\.\d)(?!\d)/;

export function parseFmFrequencyFromText(text: string): number | null {
  const m = FM_FREQ_REGEX.exec(text);
  if (!m) return null;
  const val = Math.round(parseFloat(m[1]) * 10) / 10;
  if (val >= FM_MIN && val <= FM_MAX) return val;
  return null;
}

function hashUuid(uuid: string): number {
  let h = 2166136261;
  for (let i = 0; i < uuid.length; i++) {
    h ^= uuid.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

function hasConflict(freq: number, used: number[], minSpacing: number): boolean {
  for (const u of used) {
    if (Math.abs(freq - u) < minSpacing - 1e-6) return true;
  }
  return false;
}

export function mapStationsToFmBand(
  directoryStations: RadioBrowserStation[],
  maxStations = 60,
  includePersonal = true
): RadioStation[] {
  const personal = includePersonal ? createPersonalStations('FM') : [];
  const usedFreqs: number[] = personal.map((p) => p.frequency);
  const mapped: RadioStation[] = [...personal];

  const slice = directoryStations.slice(0, Math.max(1, maxStations));
  const totalSlots = Math.round((FM_MAX - FM_MIN) / FM_STEP) + 1;

  for (const st of slice) {
    const parsed = parseFmFrequencyFromText(`${st.name} ${st.tags.join(' ')}`);
    let chosenFreq: number | null = null;

    // Try explicit frequency first (with 0.6 MHz spacing, falling back to 0.3 MHz if crowded)
    for (const spacing of [FM_MIN_SPACING, 0.3, 0.1]) {
      if (parsed !== null) {
        for (let deltaSteps = 0; deltaSteps < totalSlots; deltaSteps++) {
          const sign = deltaSteps % 2 === 0 ? 1 : -1;
          const offset = Math.ceil(deltaSteps / 2) * FM_STEP * sign;
          const cand = Math.round((parsed + offset) * 10) / 10;
          if (cand < FM_MIN || cand > FM_MAX) continue;
          if (!hasConflict(cand, usedFreqs, spacing)) {
            chosenFreq = cand;
            break;
          }
        }
      }
      if (chosenFreq !== null) break;

      const startSlot = hashUuid(st.uuid) % totalSlots;
      for (let step = 0; step < totalSlots; step++) {
        const slot = (startSlot + step) % totalSlots;
        const cand = Math.round((FM_MIN + slot * FM_STEP) * 10) / 10;
        if (!hasConflict(cand, usedFreqs, spacing)) {
          chosenFreq = cand;
          break;
        }
      }
      if (chosenFreq !== null) break;
    }

    if (chosenFreq === null) continue;
    usedFreqs.push(chosenFreq);

    mapped.push({
      id: st.uuid,
      uuid: st.uuid,
      frequency: chosenFreq,
      band: 'FM',
      name: st.name,
      tag: st.tags[0] || st.codec || 'Live Radio',
      language: st.language || 'Unknown',
      queries: [],
      rjPersonaId: 'mara',
      jingleSeed: hashUuid(st.uuid) % 10000,
      isReal: true,
      urlResolved: st.urlResolved,
      homepage: st.homepage,
      favicon: st.favicon,
      countryCode: st.countryCode,
      state: st.state,
      tags: st.tags,
      codec: st.codec,
      bitrate: st.bitrate,
      hls: st.hls,
      lat: st.lat,
      lon: st.lon,
      votes: st.votes,
      clickcount: st.clickcount,
    });
  }

  return mapped.sort((a, b) => a.frequency - b.frequency);
}

export function mapStationsToWorldBand(
  worldStations: RadioBrowserStation[],
  maxStations = 40,
  includePersonal = true
): RadioStation[] {
  const personal = includePersonal ? createPersonalStations('AM') : [];
  const usedFreqs: number[] = personal.map((p) => p.frequency);
  const mapped: RadioStation[] = [...personal];

  const slice = worldStations.slice(0, Math.max(1, maxStations));
  const totalSlots = Math.floor((AM_MAX - AM_MIN) / AM_STEP) + 1;

  for (const st of slice) {
    let chosenFreq: number | null = null;
    for (const spacing of [AM_MIN_SPACING, 15, 10]) {
      const startSlot = hashUuid(st.uuid) % totalSlots;
      for (let step = 0; step < totalSlots; step++) {
        const slot = (startSlot + step) % totalSlots;
        const cand = AM_MIN + slot * AM_STEP;
        if (!hasConflict(cand, usedFreqs, spacing)) {
          chosenFreq = cand;
          break;
        }
      }
      if (chosenFreq !== null) break;
    }
    if (chosenFreq === null) continue;
    usedFreqs.push(chosenFreq);

    mapped.push({
      id: st.uuid,
      uuid: st.uuid,
      frequency: chosenFreq,
      band: 'AM',
      name: st.name,
      tag: st.tags[0] || st.countryCode || 'World',
      language: st.language || 'Unknown',
      queries: [],
      rjPersonaId: 'julian',
      jingleSeed: hashUuid(st.uuid) % 10000,
      isReal: true,
      urlResolved: st.urlResolved,
      homepage: st.homepage,
      favicon: st.favicon,
      countryCode: st.countryCode,
      state: st.state,
      tags: st.tags,
      codec: st.codec,
      bitrate: st.bitrate,
      hls: st.hls,
      lat: st.lat,
      lon: st.lon,
      votes: st.votes,
      clickcount: st.clickcount,
    });
  }

  return mapped.sort((a, b) => a.frequency - b.frequency);
}

