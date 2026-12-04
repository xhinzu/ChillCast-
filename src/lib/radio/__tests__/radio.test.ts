import assert from 'assert';
import {
  AM_MAX,
  AM_MIN,
  FM_MAX,
  FM_MIN,
  createPersonalStations,
} from '../stations';
import {
  mapStationsToFmBand,
  mapStationsToWorldBand,
  parseFmFrequencyFromText,
} from '../band-mapper';
import { evaluateReception, scanStation } from '../reception';
import {
  createInitialStreamState,
  transitionStreamState,
} from '../state-machine';
import { DEFAULT_SETTINGS, getSettings, updateSettings } from '../../settings/settings-store';

console.log('--- RUNNING RADIO MODE UNIT TEST SUITE ---');

// 1. Personal stations ("My stations")
const personalFm = createPersonalStations('FM');
const personalAm = createPersonalStations('AM');
assert.strictEqual(personalFm.length, 2);
assert.strictEqual(personalAm.length, 2);
assert.strictEqual(personalFm[0].name, 'Your Library FM');
assert.strictEqual(personalFm[1].name, 'Discover FM');

// 2. Band mapping & frequency parsing
assert.strictEqual(parseFmFrequencyFromText('KEXP 90.3 Seattle'), 90.3);
assert.strictEqual(parseFmFrequencyFromText('BBC Radio 1'), null);

const mockDir = Array.from({ length: 15 }, (_, i) => ({
  uuid: `st-${i}`,
  name: i === 0 ? 'Classic 98.7 FM' : `Station ${i}`,
  urlResolved: `https://stream${i}.example.com/live`,
  homepage: '',
  favicon: '',
  countryCode: 'US',
  state: 'California',
  language: 'English',
  tags: ['rock'],
  codec: 'MP3',
  bitrate: 128,
  hls: false,
  lat: 34.05,
  lon: -118.24,
  votes: 100 - i,
  clickcount: 500 - i * 10,
  lastCheckOk: true,
  sslError: false,
}));

const fmBand = mapStationsToFmBand(mockDir, 60, true);
assert.ok(fmBand.some((s) => s.frequency === 98.7 && s.uuid === 'st-0'), 'Parses explicit FM frequency');
assert.ok(fmBand.every((s) => s.frequency >= FM_MIN && s.frequency <= FM_MAX));

const amBand = mapStationsToWorldBand(mockDir, 40, true);
assert.ok(amBand.every((s) => s.frequency >= AM_MIN && s.frequency <= AM_MAX));

// 3. Reception & scan
const target = fmBand[2];
const rec = evaluateReception(target.frequency, fmBand, 'FM');
assert.strictEqual(rec.locked, true);
assert.strictEqual(rec.bestStation?.id, target.id);
const scanned = scanStation(target.frequency, fmBand, 1, 'FM');
assert.ok(scanned && scanned.id !== target.id);

// 4. Connection state machine
let sm = createInitialStreamState(2);
sm = transitionStreamState(sm, { type: 'TUNE', stationUuid: 'st-0' });
assert.strictEqual(sm.status, 'connecting');
sm = transitionStreamState(sm, { type: 'BUFFERING' });
assert.strictEqual(sm.status, 'buffering');
sm = transitionStreamState(sm, { type: 'PLAYING' });
assert.strictEqual(sm.status, 'live');
sm = transitionStreamState(sm, { type: 'ERROR' });
assert.strictEqual(sm.status, 'connecting'); // retry 1
sm = transitionStreamState(sm, { type: 'ERROR' });
assert.strictEqual(sm.status, 'connecting'); // retry 2
sm = transitionStreamState(sm, { type: 'ERROR' });
assert.strictEqual(sm.status, 'offline'); // exhausted

// 5. Settings
assert.strictEqual(DEFAULT_SETTINGS.radio.defaultBand, 'FM');
assert.strictEqual(DEFAULT_SETTINGS.radio.vintageSoundEnabled, true);
assert.strictEqual(typeof getSettings().radio.stationSeed, 'number');
updateSettings('radio', { defaultBand: 'FM' });

console.log('✓ All Radio Mode unit tests passed!');
