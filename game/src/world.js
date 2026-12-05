// The game's rules and state, with no drawing and no browser in it: the picked
// words, the two part banks, the hearts, the clock, the score, the combo and the
// peek. step() advances one fixed step and returns what happened as bit flags,
// so the caller can react without the world knowing about screens or sound.
// Nothing here allocates after createWorld returns.
import { HEARTS, PEEK_COST, PEEKS_PER_ROUND, REVEAL_SECONDS } from './config.js';
import { buildBanks, fuseTwoParts } from './fuse.js';
import { createCombo } from './combo.js';
import { pickWords, roundPlan } from './rounds.js';

export const EVENT_SELECT = 1;
export const EVENT_FUSE_WRONG = 2;
export const EVENT_SOLVED = 4;
export const EVENT_TIMEOUT = 8;
export const EVENT_OVER = 16;
export const EVENT_PEEK = 32;

export const PHASE_PLAY = 'play';
export const PHASE_REVEAL = 'reveal';

export function createWorld(random) {
  const combo = createCombo();
  const state = {
    words: [],
    round: 0,
    bankA: [],
    bankB: [],
    selectedA: '',
    selectedB: '',
    fused: '',
    score: 0,
    hearts: HEARTS,
    solved: 0,
    timeLeft: 0,
    seconds: 0,
    phase: PHASE_PLAY,
    phaseKind: '',
    phaseT: 0,
    feedback: { text: '', tone: 'info' },
    peeked: false,
    peeksLeft: PEEKS_PER_ROUND,
    over: false,
    lastGain: 0,
    lastMultiplier: 1,
    /** Every word fused so far this game, in order: the two parts, the word, what it paid. */
    log: [],
  };

  function startRound() {
    const entry = state.words[state.round];
    const plan = roundPlan(state.round);
    const banks = buildBanks(entry, random, plan.sizeA, plan.sizeB);
    state.bankA = banks.bankA.map((part) => ({ part, used: false, flash: 0 }));
    state.bankB = banks.bankB.map((part) => ({ part, used: false, flash: 0 }));
    state.selectedA = '';
    state.selectedB = '';
    state.fused = '';
    state.timeLeft = plan.seconds;
    state.seconds = plan.seconds;
    state.phase = PHASE_PLAY;
    state.phaseKind = '';
    state.phaseT = 0;
    state.peeked = false;
    state.peeksLeft = PEEKS_PER_ROUND;
    state.feedback = { text: '', tone: 'info' };
    state.lastGain = 0;
  }

  function reset() {
    state.words = pickWords(random);
    state.round = 0;
    state.score = 0;
    state.hearts = HEARTS;
    state.solved = 0;
    state.over = false;
    state.log = [];
    combo.reset();
    startRound();
  }

  function nextRound() {
    state.round += 1;
    if (state.round >= state.words.length || state.hearts <= 0) {
      state.over = true;
      state.phase = PHASE_REVEAL;
      state.phaseT = 0;
      return;
    }
    startRound();
  }

  function current() {
    return state.words[state.round];
  }

  /**
   * Pick a part from bank `bank` ('A' or 'B'). Picking one part just selects it;
   * picking the second part fuses the pair: a real word scores, anything else
   * costs a heart. Picking the same part again unpicks it.
   */
  function pick(part, bank) {
    if (state.over || state.phase !== PHASE_PLAY) return 0;
    const tiles = bank === 'A' ? state.bankA : state.bankB;
    const tile = tiles.find((t) => t.part === part && !t.used);
    if (tile === undefined) return 0;
    const selected = bank === 'A' ? 'selectedA' : 'selectedB';
    if (state[selected] === part) {
      state[selected] = '';
      return EVENT_SELECT;
    }
    state[selected] = part;
    if (state.selectedA === '' || state.selectedB === '') return EVENT_SELECT;
    const word = fuseTwoParts(state.selectedA, state.selectedB);
    const tileA = state.bankA.find((t) => t.part === state.selectedA);
    const tileB = state.bankB.find((t) => t.part === state.selectedB);
    if (word === null) {
      const attempted = state.selectedA + state.selectedB;
      if (tileA !== undefined) tileA.flash = 0.6;
      if (tileB !== undefined) tileB.flash = 0.6;
      state.selectedA = '';
      state.selectedB = '';
      state.hearts -= 1;
      combo.wrong();
      state.feedback = { text: `“${attempted}” is not a word — a heart lost.`, tone: 'bad' };
      if (state.hearts <= 0) {
        state.phase = PHASE_REVEAL;
        state.phaseKind = 'over';
        state.phaseT = REVEAL_SECONDS;
        return EVENT_FUSE_WRONG | EVENT_OVER;
      }
      return EVENT_FUSE_WRONG;
    }
    const result = combo.correct(state.timeLeft);
    state.score += result.points;
    state.lastGain = result.points;
    state.lastMultiplier = result.multiplier;
    state.solved += 1;
    state.fused = word;
    state.log.push({
      a: state.selectedA,
      b: state.selectedB,
      word,
      points: result.points,
      multiplier: result.multiplier,
    });
    if (tileA !== undefined) tileA.used = true;
    if (tileB !== undefined) tileB.used = true;
    state.feedback = {
      text: `Fused! ${state.selectedA} + ${state.selectedB} = ${word} — +${result.points}${result.multiplier > 1 ? ` (COMBO ×${result.multiplier})` : ''}`,
      tone: 'good',
    };
    state.phase = PHASE_REVEAL;
    state.phaseKind = 'solved';
    state.phaseT = REVEAL_SECONDS;
    return EVENT_SELECT | EVENT_SOLVED;
  }

  /** Show the word's first part for a few points, once a round. */
  function peek() {
    if (state.over || state.phase !== PHASE_PLAY || state.peeksLeft <= 0 || state.peeked) return 0;
    const entry = current();
    state.peeked = true;
    state.peeksLeft -= 1;
    state.score = Math.max(0, state.score - PEEK_COST);
    state.feedback = { text: `Hint: the first part is “${entry.parts[0]}”  (−${PEEK_COST})`, tone: 'info' };
    return EVENT_PEEK;
  }

  /** One fixed step: the clock runs, tile flashes fade, and a reveal ends into the next round. */
  function step(dt) {
    if (state.over && state.phaseT <= 0) return 0;
    for (const tile of state.bankA) if (tile.flash > 0) tile.flash = Math.max(0, tile.flash - dt);
    for (const tile of state.bankB) if (tile.flash > 0) tile.flash = Math.max(0, tile.flash - dt);
    if (state.phase === PHASE_REVEAL) {
      state.phaseT -= dt;
      if (state.phaseT <= 0) {
        if (state.phaseKind === 'over') {
          state.over = true;
          state.phaseT = 0;
        } else {
          nextRound();
        }
      }
      return 0;
    }
    state.timeLeft -= dt;
    if (state.timeLeft > 0) return 0;
    state.timeLeft = 0;
    const entry = current();
    state.hearts -= 1;
    combo.wrong();
    state.feedback = { text: `Time! The word was ${entry.word} (${entry.parts[0]} + ${entry.parts[1]}).`, tone: 'bad' };
    if (state.hearts <= 0) {
      state.phase = PHASE_REVEAL;
      state.phaseKind = 'over';
      state.phaseT = REVEAL_SECONDS;
      return EVENT_TIMEOUT | EVENT_OVER;
    }
    state.phase = PHASE_REVEAL;
    state.phaseKind = 'timeout';
    state.phaseT = REVEAL_SECONDS;
    return EVENT_TIMEOUT;
  }

  reset();
  return { state, reset, step, pick, peek, combo };
}
