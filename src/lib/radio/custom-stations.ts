import type { RadioBrowserStation } from './directory';

export const CUSTOM_STATIONS_STORAGE_KEY = 'myujiku_custom_radio_stations_v1';

export interface CustomRadioStation {
  uuid: string;
  name: string;
  url: string;
  hls: boolean;
  addedAt: number;
}

export function loadCustomRadioStations(): CustomRadioStation[] {
  if (typeof window === 'undefined') return [];
  try {
    const raw = localStorage.getItem(CUSTOM_STATIONS_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

export function saveCustomRadioStations(stations: CustomRadioStation[]): void {
  if (typeof window === 'undefined') return;
  try {
    localStorage.setItem(CUSTOM_STATIONS_STORAGE_KEY, JSON.stringify(stations));
  } catch {}
}

export function addCustomRadioStation(name: string, url: string, hls = false): CustomRadioStation {
  const cleanName = name.trim() || 'Custom Station';
  const entry: CustomRadioStation = {
    uuid: `custom-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
    name: cleanName,
    url: url.trim(),
    hls,
    addedAt: Date.now(),
  };
  const list = loadCustomRadioStations();
  list.unshift(entry);
  saveCustomRadioStations(list);
  return entry;
}

export function removeCustomRadioStation(uuid: string): void {
  const list = loadCustomRadioStations().filter((s) => s.uuid !== uuid);
  saveCustomRadioStations(list);
}

export function customToDirectoryStation(custom: CustomRadioStation): RadioBrowserStation {
  return {
    uuid: custom.uuid,
    name: custom.name,
    urlResolved: custom.url,
    homepage: '',
    favicon: '',
    countryCode: 'CUSTOM',
    state: 'Local',
    language: '',
    tags: ['Custom'],
    codec: custom.hls ? 'HLS' : 'STREAM',
    bitrate: 128,
    hls: custom.hls,
    lat: null,
    lon: null,
    votes: 0,
    clickcount: 0,
    lastCheckOk: true,
    sslError: false,
  };
}

