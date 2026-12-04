export type RadioBand = 'FM' | 'AM';

export interface RjPersonaSpec {
  id: string;
  name: string;
  tone: string;
  rate: number;
  pitch: number;
  voiceTraits: string[];
}

export interface RadioStation {
  id: string;
  uuid?: string;
  frequency: number;
  band: RadioBand;
  name: string;
  tag: string;
  language: string;
  queries: string[];
  rjPersonaId: string;
  jingleSeed: number;
  isPersonal?: 'library' | 'discover';
  isReal?: boolean;
  isCustom?: boolean;
  urlResolved?: string;
  homepage?: string;
  favicon?: string;
  countryCode?: string;
  state?: string;
  tags?: string[];
  codec?: string;
  bitrate?: number;
  hls?: boolean;
  lat?: number | null;
  lon?: number | null;
  votes?: number;
  clickcount?: number;
}

export const FM_MIN = 88.0;
export const FM_MAX = 108.0;
export const FM_STEP = 0.1;
export const FM_MIN_SPACING = 0.6;

export const AM_MIN = 530;
export const AM_MAX = 1700;
export const AM_STEP = 10;
export const AM_MIN_SPACING = 30;

export const RJ_PERSONAS: RjPersonaSpec[] = [
  { id: 'mara', name: 'Mara Vance', tone: 'Warm late-night storyteller', rate: 0.96, pitch: 1.02, voiceTraits: ['female', 'warm', 'natural'] },
  { id: 'julian', name: 'Julian Cross', tone: 'Crisp morning host', rate: 1.04, pitch: 0.96, voiceTraits: ['male', 'clear', 'energetic'] },
  { id: 'kael', name: 'Kael Mercer', tone: 'Laid-back indie curator', rate: 0.95, pitch: 0.92, voiceTraits: ['male', 'calm', 'deep'] },
  { id: 'sora', name: 'Sora Takahashi', tone: 'Bright pop & anime host', rate: 1.06, pitch: 1.1, voiceTraits: ['female', 'bright', 'upbeat'] },
  { id: 'priya', name: 'Priya Nair', tone: 'Melodic evening host', rate: 0.98, pitch: 1.04, voiceTraits: ['female', 'smooth', 'expressive'] },
  { id: 'mateo', name: 'Mateo Rivera', tone: 'Rhythmic groove selector', rate: 1.03, pitch: 0.98, voiceTraits: ['male', 'smooth', 'rhythmic'] },
  { id: 'nadia', name: 'Nadia Sterling', tone: 'Classic vinyl archivist', rate: 0.93, pitch: 0.95, voiceTraits: ['female', 'composed', 'classic'] },
  { id: 'dex', name: 'Dex Holloway', tone: 'High-energy synthwave & club host', rate: 1.08, pitch: 1.0, voiceTraits: ['male', 'punchy', 'fast'] },
];

export function mulberry32(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function createPersonalStations(band: RadioBand = 'FM'): RadioStation[] {
  const libFreq = band === 'FM' ? 88.5 : 550;
  const discFreq = band === 'FM' ? 107.5 : 1650;
  return [
    {
      id: `personal-library-${band.toLowerCase()}`,
      uuid: `personal-library-${band.toLowerCase()}`,
      frequency: libFreq,
      band,
      name: 'Your Library FM',
      tag: 'Personal Mix',
      language: 'Mixed',
      queries: ['lofi chill beats'],
      rjPersonaId: 'mara',
      jingleSeed: 1001,
      isPersonal: 'library',
      isReal: false,
    },
    {
      id: `personal-discover-${band.toLowerCase()}`,
      uuid: `personal-discover-${band.toLowerCase()}`,
      frequency: discFreq,
      band,
      name: 'Discover FM',
      tag: 'Fresh Picks',
      language: 'Mixed',
      queries: ['indie electronic pop music'],
      rjPersonaId: 'julian',
      jingleSeed: 2002,
      isPersonal: 'discover',
      isReal: false,
    },
  ];
}
