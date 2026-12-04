// Fusing two word-parts: the game's one verb. A pair fuses only when the joined
// word is a real entry in the part bank — anything else is not a word, and the
// player loses a heart for trying it.
import { PART_BANK, WORD_SET } from './parts.js';
import { shuffled } from './random.js';

/** The fused word for parts `a` and `b`, or null when they make no word. */
export function fuseTwoParts(a, b) {
  const word = a + b;
  return WORD_SET.has(word) ? word : null;
}

/**
 * Build the two part banks for one round around `target`. The target's own two
 * parts are always in their banks, and every other pair across the banks fuses
 * to nothing — so exactly one pair is right. `sizeA`/`sizeB` are the bank sizes
 * the round asks for; a bank comes back smaller if the part bank cannot fill it
 * safely (it always can for the sizes this game asks for).
 */
export function buildBanks(target, random, sizeA, sizeB) {
  const others = PART_BANK.filter((entry) => entry.word !== target.word);
  const firstParts = shuffled(others.map((entry) => entry.parts[0]), random);
  const secondParts = shuffled(others.map((entry) => entry.parts[1]), random);
  const bankA = [target.parts[0]];
  const bankB = [target.parts[1]];
  // A decoy first part is safe only when it fuses to nothing with the second
  // parts already in the bank (at first, just the target's own second part).
  for (const part of firstParts) {
    if (bankA.length >= sizeA) break;
    if (bankA.includes(part)) continue;
    if (bankB.some((b) => fuseTwoParts(part, b) !== null)) continue;
    bankA.push(part);
  }
  // A decoy second part is safe only when it fuses to nothing with any first
  // part already in the bank — which is now the full first bank.
  for (const part of secondParts) {
    if (bankB.length >= sizeB) break;
    if (bankB.includes(part)) continue;
    if (bankA.some((a) => fuseTwoParts(a, part) !== null)) continue;
    bankB.push(part);
  }
  return { bankA: shuffled(bankA, random), bankB: shuffled(bankB, random) };
}
