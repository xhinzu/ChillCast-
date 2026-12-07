import assert from 'assert';
import {
  buildFisheyeGroups,
  computeWordVisualState,
  contrastRatio,
  evaluateSpinTimeline,
  evaluateSway,
  fisheyeRayFromUv,
  getGroupBackgroundColor,
  getReadableTextColor,
  layoutTextBlock,
  lookupLatticeCell,
  rayToLonLat,
  rotateRayYawPitchRoll,
} from '../fisheye-sphere';
import { migrateFisheyeSettings } from '../settings';

console.log('--- RUNNING FISHEYE TEXT SPHERE UNIT TESTS ---');

// 1. Block layout: max 4 lines, 1-3 words, size hierarchy, italic rules, hyphenation
const sampleWords = [
  { text: 'if', start: 0.0, end: 0.3, wordIndex: 0 },
  { text: 'i', start: 0.3, end: 0.5, wordIndex: 1 },
  { text: 'could', start: 0.5, end: 0.8, wordIndex: 2 },
  { text: 'extraordinarily', start: 0.8, end: 1.4, wordIndex: 3 },
  { text: 'fall', start: 1.4, end: 1.9, wordIndex: 4 },
];
const layout = layoutTextBlock(sampleWords, { maxLines: 4, hyphenate: true, letterCase: 'lowercase' });
assert.ok(layout.lines.length <= 4 && layout.lines.length >= 2, 'Produces 2..4 lines');
assert.ok(layout.lines.some((l) => l.words.some((w) => w.text.endsWith('-'))), 'Hyphenates long word');
assert.strictEqual(layout.lines[0].words[0].italic, true, 'First small word on first line is italic');
assert.strictEqual(layout.lines[1].scale, 1.0, 'Second line has largest scale 1.0');
assert.strictEqual(layout.lines[1].words[0].weight, 800, 'Big line uses bold weight 800');

// 2. Group splitting (> 8 words split into two groups)
const longLine = [
  {
    id: 1,
    start: 1.0,
    end: 5.0,
    text: 'one two three four five six seven eight nine ten',
    words: [],
  },
];
const groups = buildFisheyeGroups(longLine);
assert.strictEqual(groups.length, 2, 'Lines > 8 words split into 2 groups');
assert.strictEqual(groups[0].words.length, 5);
assert.strictEqual(groups[1].words.length, 5);
assert.ok(Math.abs(groups[1].endTime - (groups[1].words[4].end + 0.15)) < 1e-6);

// 3. Word build-in (dim-to-dark over 350ms)
const before = computeWordVisualState(1.0, 0.9, 0.35, 'dim_to_dark');
assert.strictEqual(before.visible, false);
const start = computeWordVisualState(1.0, 1.0, 0.35, 'dim_to_dark');
assert.strictEqual(start.visible, true);
assert.ok(Math.abs(start.contrast - 0.35) < 0.02);
assert.ok(Math.abs(start.scale - 0.9) < 0.02);
const done = computeWordVisualState(1.0, 1.4, 0.35, 'dim_to_dark');
assert.strictEqual(done.contrast, 1);
assert.strictEqual(done.scale, 1);

// 4. Shader math mirror: center ray hits center of central tile (0, 0)
const centerRay = fisheyeRayFromUv(0, 0, 150)!;
assert.deepStrictEqual(centerRay, { x: 0, y: 0, z: 1 });
const centerLonLat = rayToLonLat(centerRay);
const centerCell = lookupLatticeCell(centerLonLat.lonRad, centerLonLat.latRad, 90, 50, 0.5);
assert.strictEqual(centerCell.col, 0);
assert.strictEqual(centerCell.row, 0);
assert.ok(Math.abs(centerCell.cellU - 0.5) < 1e-6);
assert.ok(Math.abs(centerCell.cellV - 0.5) < 1e-6);

// 5. Row offset on odd rows (row 1 offset by half a step = 45 deg)
const oddRowRay = rotateRayYawPitchRoll({ x: 0, y: 0, z: 1 }, 45, -50, 0);
const oddLL = rayToLonLat(oddRowRay);
const oddCell = lookupLatticeCell(oddLL.lonRad, oddLL.latRad, 90, 50, 0.5);
assert.strictEqual(oddCell.row, 1);
assert.strictEqual(oddCell.col, 0);

// 6. Color sequence: deterministic, never repeats back-to-back, >= 4.5:1 contrast
let prev = '';
for (let g = 0; g < 16; g++) {
  const bg = getGroupBackgroundColor(g, 'vivid', 'track-abc');
  assert.notStrictEqual(bg, prev, 'Vivid sequence never repeats consecutively');
  const txt = getReadableTextColor(bg, 'auto');
  assert.ok(contrastRatio(bg, txt) >= 4.5, `Text contrast >= 4.5:1 on ${bg}`);
  prev = bg;
}
assert.strictEqual(
  getGroupBackgroundColor(4, 'vivid', 'track-abc'),
  getGroupBackgroundColor(4, 'vivid', 'track-abc'),
  'Deterministic per track + group'
);

// 7. Spin & sway timeline
const sway0 = evaluateSway(0, 0);
assert.deepStrictEqual(sway0, { yawDeg: 0, pitchDeg: 0, rollDeg: 0 });
const spinMid = evaluateSpinTimeline(0.5, 135);
assert.strictEqual(spinMid.pastPeak, true);
assert.ok(spinMid.blurAmount > 0.9);

// 8. Settings migration from old Fisheye (lensStrength, curvatureAxis, linesVisible)
const migrated = migrateFisheyeSettings({
  lensStrength: 50,
  curvatureAxis: 'vertical',
  linesVisible: 3,
});
assert.strictEqual(migrated.fovDeg, 135);
assert.strictEqual(migrated.maxLines, 3);
assert.strictEqual((migrated as unknown as Record<string, unknown>).lensStrength, undefined);

console.log('✓ All Fisheye Text Sphere unit tests passed!');
