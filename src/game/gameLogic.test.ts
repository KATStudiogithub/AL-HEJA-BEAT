import test from 'node:test';
import assert from 'node:assert/strict';
import { SpeechTranscriptTracker } from '../speech/speechService';
import { HIJAIYAH_CARDS } from './hijaiyahData';
import { matchTranscriptToCard, normalizeSpeechText } from './phoneticMatcher';
import {
  BASE_BEAT_MS,
  ENDLESS_TIMER_PRESETS,
  MIN_BEAT_MS,
  calculateHitPoints,
  computeAccuracy,
  getBeatDurationMs,
  getComboMultiplier,
  getFilteredDeck,
  pickNextCard,
} from './gameEngine';

test('HIJAIYAH_CARDS contains all 28 letters x 3 harakat = 84 cards', () => {
  assert.equal(HIJAIYAH_CARDS.length, 84);
  const uniqueIds = new Set(HIJAIYAH_CARDS.map((c) => c.id));
  assert.equal(uniqueIds.size, 84);
  assert.equal(getFilteredDeck('fathah').length, 28);
  assert.equal(getFilteredDeck('kasrah').length, 28);
  assert.equal(getFilteredDeck('dhammah').length, 28);
});

test('phonetic matcher matches Arabic STT approximations and rejects opposing vowels and wrong letters', () => {
  const baFathah = HIJAIYAH_CARDS.find((c) => c.id === 'ba-fathah')!;
  const baKasrah = HIJAIYAH_CARDS.find((c) => c.id === 'ba-kasrah')!;
  const baDhammah = HIJAIYAH_CARDS.find((c) => c.id === 'ba-dhammah')!;
  const mimFathah = HIJAIYAH_CARDS.find((c) => c.id === 'mim-fathah')!;

  assert.equal(matchTranscriptToCard('با', baFathah, 'friendly').matched, true);
  assert.equal(matchTranscriptToCard('باء', baFathah, 'friendly').matched, true);
  assert.equal(matchTranscriptToCard('ب', baFathah, 'friendly').matched, true);
  assert.equal(matchTranscriptToCard('ba', baFathah, 'friendly').matched, true);

  // Wrong vowels must be rejected and flagged as explicit conflicts
  const wrongKasrah = matchTranscriptToCard('بي', baFathah, 'friendly');
  assert.equal(wrongKasrah.matched, false);
  assert.equal(wrongKasrah.conflict, true);
  assert.equal(matchTranscriptToCard('بو', baFathah, 'friendly').matched, false);
  assert.equal(matchTranscriptToCard('بي', baKasrah, 'friendly').matched, true);
  assert.equal(matchTranscriptToCard('بو', baDhammah, 'friendly').matched, true);
  assert.equal(matchTranscriptToCard('با', baDhammah, 'friendly').matched, false);

  // Fathah-sounding letter names ("باء") must NOT pass Kasrah/Dhammah
  assert.equal(matchTranscriptToCard('باء', baKasrah, 'friendly').matched, false);
  assert.equal(matchTranscriptToCard('باء', baDhammah, 'friendly').matched, false);
  assert.equal(matchTranscriptToCard('ميم', mimFathah, 'friendly').matched, false);

  // Wrong consonants & unrelated words must be rejected (no cross-letter leaks!)
  assert.equal(matchTranscriptToCard('ما', baFathah, 'friendly').matched, false);
  assert.equal(matchTranscriptToCard('فا', baFathah, 'friendly').matched, false);
  assert.equal(matchTranscriptToCard('با', mimFathah, 'friendly').matched, false);
  assert.equal(matchTranscriptToCard('نا', mimFathah, 'friendly').matched, false);
  assert.equal(matchTranscriptToCard('بسم', baFathah, 'friendly').matched, false);
  assert.equal(matchTranscriptToCard('من', mimFathah, 'friendly').matched, false);
});

test('friendly mode recognizes Malay dialect (Tafkhim rounded O) and authentic children speech approximations', () => {
  const khaFathah = HIJAIYAH_CARDS.find((c) => c.id === 'kha-fathah')!;
  const thaFathah = HIJAIYAH_CARDS.find((c) => c.id === 'tha-fathah')!;
  const raFathah = HIJAIYAH_CARDS.find((c) => c.id === 'ra-fathah')!;
  const dadFathah = HIJAIYAH_CARDS.find((c) => c.id === 'dad-fathah')!;
  const aynFathah = HIJAIYAH_CARDS.find((c) => c.id === 'ayn-fathah')!;

  // Malay rounded-O Fathah ("kho", "ro", "dho")
  assert.equal(matchTranscriptToCard('خو', khaFathah, 'friendly').matched, true);
  assert.equal(matchTranscriptToCard('kho', khaFathah, 'friendly').matched, true);
  assert.equal(matchTranscriptToCard('رو', raFathah, 'friendly').matched, true);
  assert.equal(matchTranscriptToCard('dho', dadFathah, 'friendly').matched, true);

  // Strict mode rejects rounded-O Fathah
  assert.equal(matchTranscriptToCard('خو', khaFathah, 'strict').matched, false);

  // Authentic children speech approximations
  assert.equal(matchTranscriptToCard('لا', raFathah, 'friendly').matched, true);
  assert.equal(matchTranscriptToCard('سا', thaFathah, 'friendly').matched, true);
  assert.equal(matchTranscriptToCard('nga', aynFathah, 'friendly').matched, true);

  // Wrong vowel even in child approximation must still be rejected
  assert.equal(matchTranscriptToCard('لي', raFathah, 'friendly').matched, false);
});

test('Malaysian Riwayat Hafs an Asim makhraj and Tafkhim rules are enforced', () => {
  const jimFathah = HIJAIYAH_CARDS.find((c) => c.id === 'jim-fathah')!;
  const jimKasrah = HIJAIYAH_CARDS.find((c) => c.id === 'jim-kasrah')!;
  const qafFathah = HIJAIYAH_CARDS.find((c) => c.id === 'qaf-fathah')!;
  const kafFathah = HIJAIYAH_CARDS.find((c) => c.id === 'kaf-fathah')!;
  const sadFathah = HIJAIYAH_CARDS.find((c) => c.id === 'sad-fathah')!;

  // Jim uses firm classical J (syiddah & jahr), never soft/Egyptian G
  assert.equal(jimFathah.transliteration, 'JA');
  assert.equal(jimKasrah.transliteration, 'JI');
  assert.equal(matchTranscriptToCard('ga', jimFathah, 'friendly').matched, false);
  assert.equal(matchTranscriptToCard('gee', jimKasrah, 'friendly').matched, false);
  assert.equal(matchTranscriptToCard('ja', jimFathah, 'friendly').matched, true);

  // Qaf uses pangkal lidah + Tafkhim (QO), never hamzah ('a'/'أ') or thin Kaf ('ka')
  assert.equal(qafFathah.transliteration, 'QO');
  assert.equal(matchTranscriptToCard('قو', qafFathah, 'friendly').matched, true);
  assert.equal(matchTranscriptToCard('قا', qafFathah, 'friendly').matched, true);
  assert.equal(matchTranscriptToCard('أ', qafFathah, 'friendly').matched, false);
  assert.equal(matchTranscriptToCard('ka', qafFathah, 'friendly').matched, false);
  assert.equal(matchTranscriptToCard('قا', kafFathah, 'friendly').matched, false);

  // Sad uses heavy SO, distinct from Shin ("sha")
  assert.equal(sadFathah.transliteration, 'SO');
  assert.equal(matchTranscriptToCard('so', sadFathah, 'friendly').matched, true);
  assert.equal(matchTranscriptToCard('sha', sadFathah, 'friendly').matched, false);
});

test('normalizeSpeechText normalizes Alef, Ya, Ta-Marbuta and strips diacritics', () => {
  assert.equal(normalizeSpeechText('أَ إِ آ ى ة'), 'ا ا ا ي ه');
});

test('game engine supports untimed Endless Beat and multiple timer presets', () => {
  assert.equal(ENDLESS_TIMER_PRESETS.length, 5);
  assert.equal(getBeatDurationMs(0, 0), 0);
  assert.equal(getBeatDurationMs(30, 0), 0);

  assert.equal(getBeatDurationMs(0, 3200), BASE_BEAT_MS);
  assert.equal(getBeatDurationMs(0, 5000), 5000);
  assert.equal(getBeatDurationMs(0, 1500), 1500);
  assert.ok(getBeatDurationMs(9, 3200) < BASE_BEAT_MS);
  assert.ok(getBeatDurationMs(999, 1500) >= MIN_BEAT_MS);

  assert.equal(getComboMultiplier(1), 1);
  assert.equal(getComboMultiplier(3), 2);
  assert.equal(getComboMultiplier(6), 3);
  assert.equal(getComboMultiplier(12), 4);
  assert.equal(getComboMultiplier(20), 5);

  const hit10 = calculateHitPoints(10);
  assert.equal(hit10.multiplier, 3);
  assert.equal(hit10.points, 300);
  assert.equal(hit10.isMilestone, true);

  assert.equal(computeAccuracy(8, 2), 80);
  assert.equal(computeAccuracy(0, 0), 100);
});

test('pickNextCard avoids immediate duplicate when deck has > 1 card', () => {
  const deck = getFilteredDeck('fathah');
  const first = deck[0];
  const next = pickNextCard(deck, first.id, () => 0);
  assert.notEqual(next.id, first.id);
});

test('SpeechTranscriptTracker prevents double-triggers while recovering from shrunk or merged words', () => {
  const tracker = new SpeechTranscriptTracker();

  // 1. User says "با" -> matches Card 1 -> markConsumed
  let res = tracker.extractFreshAlternatives(
    [{ isFinal: false, transcripts: [{ transcript: 'با', confidence: 0 }] }],
    0,
    1000
  );
  assert.deepEqual(res.alternatives, ['با']);
  tracker.markConsumed(1000, 280);

  // 2. Finalization "باء" arrives after cooldown -> must NOT double-trigger Card 2
  res = tracker.extractFreshAlternatives(
    [{ isFinal: true, transcripts: [{ transcript: 'باء', confidence: 0.9 }] }],
    0,
    1400
  );
  assert.deepEqual(res.alternatives, []);

  // 3. Word-shrink case: interim "يا با" consumed (2 words), then shrinks to "با" (1 word), then user says "تا"
  tracker.reset();
  res = tracker.extractFreshAlternatives(
    [{ isFinal: false, transcripts: [{ transcript: 'يا با', confidence: 0 }] }],
    0,
    2000
  );
  assert.deepEqual(res.alternatives, ['يا با']);
  tracker.markConsumed(2000, 280);

  // Shrinks to 1 word -> clamped, not emitted
  res = tracker.extractFreshAlternatives(
    [{ isFinal: false, transcripts: [{ transcript: 'با', confidence: 0 }] }],
    0,
    2400
  );
  assert.deepEqual(res.alternatives, []);

  // Next word "تا" arrives -> must NOT be blocked!
  res = tracker.extractFreshAlternatives(
    [{ isFinal: false, transcripts: [{ transcript: 'با تا', confidence: 0 }] }],
    0,
    2600
  );
  assert.deepEqual(res.alternatives, ['تا']);

  // 4. Merged-prefix case: "با تا" consumed (2 words), then merges into "باتا ثا" (still 2 words!)
  tracker.markConsumed(2600, 250);
  res = tracker.extractFreshAlternatives(
    [{ isFinal: false, transcripts: [{ transcript: 'باتا ثا', confidence: 0 }] }],
    0,
    3000
  );
  assert.deepEqual(res.alternatives, ['ثا']);

  // 5. In-place slot replacement on mobile browsers after 450ms ("با" -> "تا")
  tracker.reset();
  res = tracker.extractFreshAlternatives(
    [{ isFinal: false, transcripts: [{ transcript: 'با', confidence: 0 }] }],
    0,
    4000
  );
  assert.deepEqual(res.alternatives, ['با']);
  tracker.markConsumed(4000, 250);

  res = tracker.extractFreshAlternatives(
    [{ isFinal: false, transcripts: [{ transcript: 'تا', confidence: 0 }] }],
    0,
    4600
  );
  assert.deepEqual(res.alternatives, ['تا']);

  // 6. Browser clears results buffer (length shrinks from 2 to 1) -> recovers cleanly
  tracker.reset();
  res = tracker.extractFreshAlternatives(
    [
      { isFinal: true, transcripts: [{ transcript: 'با', confidence: 0.9 }] },
      { isFinal: false, transcripts: [{ transcript: 'تا', confidence: 0 }] },
    ],
    1,
    5000
  );
  assert.deepEqual(res.alternatives, ['تا']);
  tracker.markConsumed(5000, 250);

  res = tracker.extractFreshAlternatives(
    [{ isFinal: false, transcripts: [{ transcript: 'جا', confidence: 0 }] }],
    0,
    5400
  );
  assert.deepEqual(res.alternatives, ['جا']);

  // 7. Same-letter consecutive vowel change ("با" -> "بي") must NOT be blocked
  tracker.reset();
  res = tracker.extractFreshAlternatives(
    [{ isFinal: false, transcripts: [{ transcript: 'با', confidence: 0 }] }],
    0,
    6000
  );
  assert.deepEqual(res.alternatives, ['با']);
  tracker.markConsumed(6000, 200);

  res = tracker.extractFreshAlternatives(
    [{ isFinal: false, transcripts: [{ transcript: 'بي', confidence: 0 }] }],
    0,
    6400
  );
  assert.deepEqual(res.alternatives, ['بي']);

  // 8. Concatenated single-token syllables ("تا" -> "تاسا") must emit "سا"
  tracker.reset();
  res = tracker.extractFreshAlternatives(
    [{ isFinal: false, transcripts: [{ transcript: 'تا', confidence: 0 }] }],
    0,
    7000
  );
  assert.deepEqual(res.alternatives, ['تا']);
  tracker.markConsumed(7000, 200);

  res = tracker.extractFreshAlternatives(
    [{ isFinal: false, transcripts: [{ transcript: 'تاسا', confidence: 0 }] }],
    0,
    7400
  );
  assert.deepEqual(res.alternatives, ['سا']);

  // 9. Fast speaker right after 220ms card transition (default 120ms cooldown has already cleared)
  tracker.reset();
  res = tracker.extractFreshAlternatives(
    [{ isFinal: false, transcripts: [{ transcript: 'با', confidence: 0 }] }],
    0,
    8000
  );
  assert.deepEqual(res.alternatives, ['با']);
  tracker.markConsumed(8000);

  // Within 120ms cooldown (t=8080) -> suppressed
  res = tracker.extractFreshAlternatives(
    [{ isFinal: false, transcripts: [{ transcript: 'با تا', confidence: 0 }] }],
    0,
    8080
  );
  assert.deepEqual(res.alternatives, []);

  // At 230ms (right as next card appears, t=8230) -> unlocked and fast
  res = tracker.extractFreshAlternatives(
    [{ isFinal: false, transcripts: [{ transcript: 'با تا جا', confidence: 0 }] }],
    0,
    8230
  );
  assert.deepEqual(res.alternatives, ['جا']);
});
