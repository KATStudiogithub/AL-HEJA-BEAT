import { HIJAIYAH_CARDS, type HarakatType, type HijaiyahCard } from './hijaiyahData';

export type GameMode = 'endless' | 'practice';
export type HarakatFilter = 'all' | HarakatType;
export type GamePhase = 'title' | 'playing' | 'paused' | 'gameover';
export type EndlessTimerMs = 0 | 5000 | 3200 | 2000 | 1500;

export interface EndlessTimerPreset {
  id: EndlessTimerMs;
  label: string;
  hint: string;
}

export const ENDLESS_TIMER_PRESETS: EndlessTimerPreset[] = [
  { id: 0, label: 'No Timer', hint: '∞' },
  { id: 5000, label: '5s Relaxed', hint: '5s' },
  { id: 3200, label: '3.2s Normal', hint: '3.2s' },
  { id: 2000, label: '2s Fast', hint: '2s' },
  { id: 1500, label: '1.5s Turbo', hint: '1.5s' },
];

export interface RunSummary {
  score: number;
  bestScore: number;
  streak: number;
  bestStreak: number;
  hits: number;
  misses: number;
  accuracy: number;
  mode: GameMode;
}

export const INITIAL_HEARTS = 3;
export const BASE_BEAT_MS = 3200;
export const MIN_BEAT_MS = 1100;

export function getFilteredDeck(filter: HarakatFilter): HijaiyahCard[] {
  if (filter === 'all') return HIJAIYAH_CARDS;
  return HIJAIYAH_CARDS.filter((c) => c.harakat === filter);
}

export function pickNextCard(
  deck: HijaiyahCard[],
  previousCardId?: string,
  rng: () => number = Math.random
): HijaiyahCard {
  if (deck.length === 0) {
    return HIJAIYAH_CARDS[0];
  }
  if (deck.length === 1) {
    return deck[0];
  }
  const pool = previousCardId ? deck.filter((c) => c.id !== previousCardId) : deck;
  const targetPool = pool.length > 0 ? pool : deck;
  const idx = Math.min(targetPool.length - 1, Math.floor(rng() * targetPool.length));
  return targetPool[idx];
}

export function getBeatDurationMs(streak: number, baseMs: EndlessTimerMs = 3200): number {
  if (baseMs === 0) return 0;
  const tier = Math.floor(streak / 3);
  const stepReduction = Math.round(baseMs * 0.045);
  const floorMs = Math.max(MIN_BEAT_MS, Math.round(baseMs * 0.48));
  return Math.max(floorMs, baseMs - tier * stepReduction);
}

export function getComboMultiplier(streak: number): number {
  if (streak >= 20) return 5;
  if (streak >= 12) return 4;
  if (streak >= 6) return 3;
  if (streak >= 3) return 2;
  return 1;
}

export function calculateHitPoints(nextStreak: number): { points: number; multiplier: number; isMilestone: boolean } {
  const multiplier = getComboMultiplier(nextStreak);
  const points = 100 * multiplier;
  const isMilestone = nextStreak > 0 && nextStreak % 10 === 0;
  return { points, multiplier, isMilestone };
}

export function computeAccuracy(hits: number, misses: number): number {
  const total = hits + misses;
  if (total === 0) return 100;
  return Math.round((hits / total) * 100);
}
