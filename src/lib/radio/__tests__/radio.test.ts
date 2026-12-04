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
import { dedupeAndRankStations } from '../directory';
import { aggregateGlobePoints, latLonToVector3, vector3ToLatLon } from '../globe-data';
import {
  createIcyStripperState,
  extractStreamTitleFromIcyBlock,
  stripIcyMetadataChunk,
} from '../icy';
import {
  extractStreamUrlsFromPlaylist,
  parseAsxPlaylist,
  parseM3uPlaylist,
  parsePlsPlaylist,
} from '../playlist-parser';
import { evaluateReception, scanStation } from '../reception';
import {
  createInitialStreamState,
  transitionStreamState,
} from '../state-machine';
import {
  DEFAULT_SETTINGS,
  getSettings,
  migrateRadioPresets,
  updateSettings,
} from '../../settings/settings-store';

console.log('--- RUNNING RADIO MODE UNIT TEST SUITE ---');

// 1. Personal stations ("My stations")
const personalFm = createPersonalStations('FM');
const personalAm = createPersonalStations('AM');
assert.strictEqual(personalFm.length, 2);
assert.strictEqual(personalAm.length, 2);
assert.strictEqual(personalFm[0].name, 'Your Library FM');
assert.strictEqual(personalFm[1].name, 'Discover FM');

// 2. Directory normalization, de-duplication, filtering & quality scoring
const rawDir = [
  {
    stationuuid: 'u1',
    name: 'Best Jazz',
    url_resolved: 'https://stream.jazz.example.com/live/',
    countrycode: 'US',
    bitrate: 128,
    codec: 'MP3',
    votes: 200,
    clickcount: 1000,
    lastcheckok: 1,
    favicon: 'https://stream.jazz.example.com/logo.png',
  },
  {
    stationuuid: 'u1-dup-url',
    name: 'Best Jazz Mirror',
    url_resolved: 'https://stream.jazz.example.com/live',
    countrycode: 'US',
    bitrate: 128,
    codec: 'MP3',
    votes: 10,
    clickcount: 20,
    lastcheckok: 1,
  },
  {
    stationuuid: 'u2-broken',
    name: 'Broken Station',
    url_resolved: 'https://broken.example.com/live',
    countrycode: 'US',
    bitrate: 128,
    codec: 'MP3',
    lastcheckok: 0,
  },
  {
    stationuuid: 'u3-video',
    name: 'Video Station',
    url_resolved: 'https://video.example.com/stream.mp4',
    countrycode: 'US',
    bitrate: 512,
    codec: 'H264',
    lastcheckok: 1,
  },
];
const ranked = dedupeAndRankStations(rawDir);
assert.strictEqual(ranked.length, 1, 'Should drop broken, non-audio, and duplicate URLs');
assert.strictEqual(ranked[0].uuid, 'u1');

// 3. Band mapping & frequency parsing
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

// 4. Globe coordinates & clustering
const vec = latLonToVector3(35.6762, 139.6503, 1);
const back = vector3ToLatLon(vec[0], vec[1], vec[2]);
assert.ok(Math.abs(back.lat - 35.6762) < 0.01);
assert.ok(Math.abs(back.lon - 139.6503) < 0.01);

const farClusters = aggregateGlobePoints(
  mockDir,
  [{ name: 'United States', iso_3166_1: 'US', stationcount: 15 }],
  4.5
);
assert.strictEqual(farClusters.length, 1);
assert.strictEqual(farClusters[0].count, 15);
const gridClusters = aggregateGlobePoints(mockDir, [], 2.0);
assert.strictEqual(gridClusters.length, 1);

// 5. ICY metadata parsing & stripping across metaint boundaries
const parsedIcy = extractStreamTitleFromIcyBlock("StreamTitle='Daft Punk - Instant Crush';StreamUrl='';");
assert.strictEqual(parsedIcy?.artist, 'Daft Punk');
assert.strictEqual(parsedIcy?.title, 'Instant Crush');

const audioA = new Uint8Array([1, 2, 3, 4]);
const metaPayload = new TextEncoder().encode("StreamTitle='Artist - Song';");
const paddedLen = Math.ceil(metaPayload.length / 16) * 16;
const block = new Uint8Array(4 + 1 + paddedLen + 2);
block.set(audioA, 0);
block[4] = paddedLen / 16;
block.set(metaPayload, 5);
block.set([9, 10], 5 + paddedLen);

const stripper = createIcyStripperState(4);
const stripped = stripIcyMetadataChunk(block, stripper);
assert.deepStrictEqual(Array.from(stripped.audioBytes), [1, 2, 3, 4, 9, 10]);
assert.strictEqual(stripped.titles.length, 1);
assert.strictEqual(stripped.titles[0].title, 'Song');

// 6. Playlist parsers (.m3u / .pls / .asx)
assert.deepStrictEqual(
  parseM3uPlaylist('#EXTM3U\n#EXTINF:-1,Test\nhttps://a.example.com/stream\n'),
  ['https://a.example.com/stream']
);
assert.deepStrictEqual(
  parsePlsPlaylist('[playlist]\nFile1=https://b.example.com/live\nNumberOfEntries=1'),
  ['https://b.example.com/live']
);
assert.deepStrictEqual(
  parseAsxPlaylist('<ASX><Entry><Ref href="https://c.example.com/asx" /></Entry></ASX>'),
  ['https://c.example.com/asx']
);
assert.deepStrictEqual(
  extractStreamUrlsFromPlaylist('[playlist]\nFile1=https://b.example.com/live', 'https://x.com/list.pls', 'audio/x-scpls'),
  ['https://b.example.com/live']
);

// 7. Reception & scan
const target = fmBand[2];
const rec = evaluateReception(target.frequency, fmBand, 'FM');
assert.strictEqual(rec.locked, true);
assert.strictEqual(rec.bestStation?.id, target.id);
const scanned = scanStation(target.frequency, fmBand, 1, 'FM');
assert.ok(scanned && scanned.id !== target.id);

// 8. Connection state machine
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

// 9. Settings & v3 -> v4 migration
assert.strictEqual(DEFAULT_SETTINGS.version, 4);
assert.strictEqual(DEFAULT_SETTINGS.radio.defaultBand, 'FM');
assert.strictEqual(DEFAULT_SETTINGS.radio.countListens, true);
assert.strictEqual(typeof getSettings().radio.stationSeed, 'number');
updateSettings('radio', { defaultBand: 'FM' });

const migratedPresets = migrateRadioPresets(3, [
  { slot: 1, stationId: 'personal-library', frequency: 88.5, band: 'FM', name: 'Your Library FM' },
  { slot: 2, stationId: 'virtual-chill-92', frequency: 92.1, band: 'FM', name: 'Old Virtual Chill' },
  { slot: 3, stationId: 'real-uuid-1', stationUuid: 'uuid-123', frequency: 99.5, band: 'FM', name: 'Real FM' },
]);
assert.strictEqual(migratedPresets.length, 2, 'Migration drops old virtual presets and keeps personal + real');

console.log('✓ All Radio Mode unit tests passed!');
