import test from 'node:test';
import assert from 'node:assert/strict';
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

test('phonetic matcher matches Arabic STT approximations and rejects opposing vowels in strict mode', () => {
  const baFathah = HIJAIYAH_CARDS.find((c) => c.id === 'ba-fathah')!;
  const baKasrah = HIJAIYAH_CARDS.find((c) => c.id === 'ba-kasrah')!;
  const baDhammah = HIJAIYAH_CARDS.find((c) => c.id === 'ba-dhammah')!;

  assert.equal(matchTranscriptToCard('با', baFathah, 'strict').matched, true);
  assert.equal(matchTranscriptToCard('باء', baFathah, 'strict').matched, true);
  assert.equal(matchTranscriptToCard('ب', baFathah, 'strict').matched, true);
  assert.equal(matchTranscriptToCard('ba', baFathah, 'strict').matched, true);

  assert.equal(matchTranscriptToCard('بي', baFathah, 'strict').matched, false);
  assert.equal(matchTranscriptToCard('بو', baFathah, 'strict').matched, false);
  assert.equal(matchTranscriptToCard('بي', baKasrah, 'strict').matched, true);
  assert.equal(matchTranscriptToCard('بو', baDhammah, 'strict').matched, true);
  assert.equal(matchTranscriptToCard('با', baDhammah, 'strict').matched, false);
  assert.equal(matchTranscriptToCard('أهلا با', baFathah, 'strict').matched, true);
});

test('friendly mode recognizes Malay dialect (Tafkhim rounded O) and children speech approximations', () => {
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

  // Children's speech approximations (pelat R -> la/wa, Tha -> sa/ta, Ayn -> nga/ah)
  assert.equal(matchTranscriptToCard('لا', raFathah, 'friendly').matched, true);
  assert.equal(matchTranscriptToCard('تا', thaFathah, 'friendly').matched, true);
  assert.equal(matchTranscriptToCard('nga', aynFathah, 'friendly').matched, true);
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
