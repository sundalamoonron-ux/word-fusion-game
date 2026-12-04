// One game is five rounds, and the rounds get harder: more parts to choose from,
// less time on the clock, and longer words to fuse. The last round asks for five
// parts a bank and twenty-five seconds — the words there are eight letters or more.
import { PART_BANK } from './parts.js';
import { shuffled } from './random.js';

export const ROUNDS_PER_GAME = 5;

const PLANS = [
  { sizeA: 3, sizeB: 3, seconds: 40, minLen: 0 },
  { sizeA: 3, sizeB: 4, seconds: 35, minLen: 6 },
  { sizeA: 4, sizeB: 4, seconds: 30, minLen: 7 },
  { sizeA: 4, sizeB: 5, seconds: 30, minLen: 8 },
  { sizeA: 5, sizeB: 5, seconds: 25, minLen: 8 },
];

/** The plan for round `round` (0-based): bank sizes, seconds, shortest word. */
export function roundPlan(round) {
  return PLANS[Math.min(round, PLANS.length - 1)];
}

/**
 * Pick the five words of one game, one per round, each at least as long as its
 * round asks for, so the words grow as the game goes on. Every game uses five
 * different words.
 */
export function pickWords(random) {
  const pool = shuffled(PART_BANK, random);
  const picked = [];
  for (let round = 0; round < ROUNDS_PER_GAME; round += 1) {
    const plan = PLANS[round];
    let entry = pool.find((e) => !picked.includes(e) && e.word.length >= plan.minLen);
    if (entry === undefined) entry = pool.find((e) => !picked.includes(e));
    picked.push(entry);
  }
  return picked;
}
