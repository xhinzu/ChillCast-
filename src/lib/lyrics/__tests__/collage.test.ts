import assert from 'assert';
import {
  buildCollageTimeline,
  COLLAGE_SCENE_CATALOG,
  ensureContrastStyle,
  findActiveCollageCue,
  pickTransitionForCut,
  splitLyricsIntoCollagePhrases,
} from '../collage-director';
import { FlashBudget } from '../visuals/effects/FlashBudget';

console.log('--- RUNNING COLLAGE SCENE CUTS UNIT TESTS ---');

// 1. Catalog has at least 22 scene templates
assert.ok(COLLAGE_SCENE_CATALOG.length >= 22, 'At least 22 scene templates registered');

// 2. Phrase splitting: 1-3 words, splits on punctuation and gaps > 250ms
const sampleLines = [
  {
    id: 1,
    start: 1.0,
    end: 3.5,
    text: 'if i could, fall into the sky',
    words: [
      { text: 'if', start: 1.0, end: 1.2 },
      { text: 'i', start: 1.2, end: 1.4 },
      { text: 'could,', start: 1.4, end: 1.65 },
      { text: 'fall', start: 2.1, end: 2.4 },
      { text: 'into', start: 2.45, end: 2.7 },
      { text: 'the', start: 2.75, end: 2.95 },
      { text: 'sky', start: 3.0, end: 3.4 },
    ],
  },
  {
    id: 2,
    start: 3.6,
    end: 5.5,
    text: 'time goes by tonight',
    words: [
      { text: 'time', start: 3.6, end: 4.9 },
      { text: 'goes', start: 4.95, end: 5.05 }, // quick (< 250ms)
      { text: 'by', start: 5.1, end: 5.3 },
      { text: 'tonight', start: 5.35, end: 5.5 },
    ],
  },
];

const { phrases } = splitLyricsIntoCollagePhrases(sampleLines, 3);
assert.ok(phrases.length >= 3, 'Splits into multiple 1-3 word phrases');
assert.ok(phrases.every((p) => p.words.length >= 1 && p.words.length <= 3), 'Every phrase 1-3 words');
assert.ok(phrases.some((p) => p.variant === 'long'), 'Detects long phrase (>1.2s)');

// Quick phrase (< 0.25s)
const { phrases: quickCheck } = splitLyricsIntoCollagePhrases(
  [{ id: 9, start: 0, end: 0.18, text: 'go', words: [{ text: 'go', start: 0, end: 0.18 }] }],
  3
);
assert.strictEqual(quickCheck[0].variant, 'quick');

// 3. Keyword-to-scene mapping & determinism per seed
const tl1 = buildCollageTimeline(sampleLines, { trackId: 't1', seed: 4242, titleCard: true });
const tl2 = buildCollageTimeline(sampleLines, { trackId: 't1', seed: 4242, titleCard: true });
assert.deepStrictEqual(
  tl1.map((c) => c.templateId),
  tl2.map((c) => c.templateId),
  'Deterministic per track + seed'
);
assert.strictEqual(tl1[0].templateId, 'title_scramble', 'Starts with title card when enabled');
assert.ok(
  tl1.some((c) => c.matchedTag === 'fall' || c.matchedTag === 'sky' || c.matchedTag === 'time'),
  'Matches keyword tags to scene templates'
);

// 4. Variety rules: no repeat within 6 phrases & polarity alternates on 'both'
const manyLines = Array.from({ length: 12 }, (_, i) => ({
  id: i + 10,
  start: i * 1.5,
  end: i * 1.5 + 1.2,
  text: `alpha${i} beta${i} gamma${i}`,
  words: [],
}));
const tlMany = buildCollageTimeline(manyLines, { trackId: 'variety', seed: 99, titleCard: false });
for (let i = 0; i < tlMany.length - 1; i++) {
  for (let j = i + 1; j < Math.min(tlMany.length, i + 6); j++) {
    assert.notStrictEqual(tlMany[i].templateId, tlMany[j].templateId, 'No repeat within 6 phrases');
  }
}

// 5. Flash budget enforcement (<= 3 flashes in 1000ms)
const budget = new FlashBudget();
assert.strictEqual(budget.requestFlash(1000).allowed, true);
assert.strictEqual(budget.requestFlash(1100).allowed, true);
assert.strictEqual(budget.requestFlash(1200).allowed, true);
assert.strictEqual(budget.requestFlash(1300).allowed, false, '4th flash within 1s blocked');
assert.strictEqual(pickTransitionForCut(0, 1, 'calm', false, budget, 1400), 'hard');
assert.strictEqual(pickTransitionForCut(0, 1, 'chaos', true, budget, 1400), 'hard');

// 6. Seek / active cue lookup + pre-mount
const atStart = findActiveCollageCue(tl1, tl1[1].phrase.startTime + 0.02, 0.3);
assert.strictEqual(atStart.active?.id, tl1[1].id);
const afterSeek = findActiveCollageCue(tl1, tl1[tl1.length - 1].phrase.startTime + 0.05, 0.3);
assert.strictEqual(afterSeek.active?.id, tl1[tl1.length - 1].id);

// 7. Contrast guard
const guarded = ensureContrastStyle('#222222', '#111111');
assert.ok(Boolean(guarded.textShadow), 'Adds shadow/outline when contrast < 3:1');

console.log('✓ All Collage Scene Cuts unit tests passed!');

