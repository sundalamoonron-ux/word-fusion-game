// The game's rules and state, with no drawing and no browser in it: the picked words, the
// letter tiles, the hearts, the clock, the score and the peek. step() advances one fixed
// step and returns what happened as bit flags, so the caller can react without the world
// knowing about screens or sound. Nothing here allocates after createWorld returns.
import {
  DISTRACTOR_TILES, HEARTS, PEEK_COST, PEEKS_PER_ROUND, POINTS_PER_SECOND,
  POINTS_PER_STREAK, POINTS_WORD, REVEAL_SECONDS, ROUND_SECONDS, ROUNDS_PER_GAME,
} from './config.js';
import { shuffled } from './random.js';
import { WORD_BANK } from './words.js';

export const EVENT_PICK_CORRECT = 1;
export const EVENT_PICK_WRONG = 2;
export const EVENT_SOLVED = 4;
export const EVENT_TIMEOUT = 8;
export const EVENT_OVER = 16;
export const EVENT_PEEK = 32;

export const PHASE_PLAY = 'play';
export const PHASE_REVEAL = 'reveal';

const LETTERS = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ';

/** Three letters that are not in `word`, drawn with `random`. */
function distractorLetters(word, random) {
  const inWord = new Set(word.split(''));
  const pool = [];
  for (const letter of LETTERS) if (!inWord.has(letter)) pool.push(letter);
  return shuffled(pool, random).slice(0, DISTRACTOR_TILES);
}

export function createWorld(random) {
  const state = {
    words: [],
    round: 0,
    tiles: [],
    filled: 0,
    score: 0,
    hearts: HEARTS,
    streak: 0,
    solved: 0,
    timeLeft: ROUND_SECONDS,
    phase: PHASE_PLAY,
    phaseKind: '',
    phaseT: 0,
    feedback: { text: '', tone: 'info' },
    peeked: false,
    peeksLeft: PEEKS_PER_ROUND,
    over: false,
  };

  function buildTiles(word) {
    const letters = word.split('').concat(distractorLetters(word, random));
    state.tiles = shuffled(letters, random).map((letter) => ({ letter, used: false, flash: 0 }));
  }

  function startRound() {
    const entry = state.words[state.round];
    state.filled = 0;
    state.timeLeft = ROUND_SECONDS;
    state.phase = PHASE_PLAY;
    state.phaseKind = '';
    state.phaseT = 0;
    state.peeked = false;
    state.peeksLeft = PEEKS_PER_ROUND;
    state.feedback = { text: '', tone: 'info' };
    buildTiles(entry.word);
  }

  function reset() {
    state.words = shuffled(WORD_BANK, random).slice(0, ROUNDS_PER_GAME);
    state.round = 0;
    state.score = 0;
    state.hearts = HEARTS;
    state.streak = 0;
    state.solved = 0;
    state.over = false;
    startRound();
  }

  function nextRound() {
    state.round += 1;
    if (state.round >= ROUNDS_PER_GAME || state.hearts <= 0) {
      state.over = true;
      state.phase = PHASE_REVEAL;
      state.phaseT = 0;
      return;
    }
    startRound();
  }

  /** The letter the next tile must hold, or '' when the word is done. */
  function nextNeeded() {
    const entry = state.words[state.round];
    return state.filled < entry.word.length ? entry.word[state.filled] : '';
  }

  /**
   * Play `letter` (a tile tap or a key press). A letter with no unused tile is ignored;
   * one that matches the next slot fills it; any other costs a heart.
   */
  function pick(letter) {
    if (state.over || state.phase !== PHASE_PLAY) return 0;
    const tile = state.tiles.find((t) => !t.used && t.letter === letter);
    if (tile === undefined) return 0;
    const entry = state.words[state.round];
    if (letter !== entry.word[state.filled]) {
      tile.flash = 0.6;
      state.hearts -= 1;
      state.streak = 0;
      state.feedback = { text: `Not that letter — a heart lost. The word needs “${entry.word[state.filled]}” next.`, tone: 'bad' };
      if (state.hearts <= 0) {
        state.phase = PHASE_REVEAL;
        state.phaseKind = 'over';
        state.phaseT = REVEAL_SECONDS;
        return EVENT_PICK_WRONG | EVENT_OVER;
      }
      return EVENT_PICK_WRONG;
    }
    tile.used = true;
    state.filled += 1;
    state.feedback = { text: '', tone: 'info' };
    if (state.filled < entry.word.length) return EVENT_PICK_CORRECT;
    const gained = POINTS_WORD + POINTS_PER_SECOND * Math.ceil(state.timeLeft) + POINTS_PER_STREAK * state.streak;
    state.score += gained;
    state.streak += 1;
    state.solved += 1;
    state.feedback = { text: `Fused! ${entry.word} — +${gained} points.`, tone: 'good' };
    state.phase = PHASE_REVEAL;
    state.phaseKind = 'solved';
    state.phaseT = REVEAL_SECONDS;
    return EVENT_PICK_CORRECT | EVENT_SOLVED;
  }

  /** Show the word's two parts for a few points, once a round. */
  function peek() {
    if (state.over || state.phase !== PHASE_PLAY || state.peeksLeft <= 0 || state.peeked) return 0;
    const entry = state.words[state.round];
    state.peeked = true;
    state.peeksLeft -= 1;
    state.score = Math.max(0, state.score - PEEK_COST);
    state.feedback = { text: `The two parts: ${entry.parts[0]} + ${entry.parts[1]}  (−${PEEK_COST})`, tone: 'info' };
    return EVENT_PEEK;
  }

  /** One fixed step: the clock runs, tile flashes fade, and a reveal ends into the next round. */
  function step(dt) {
    if (state.over && state.phaseT <= 0) return 0;
    for (const tile of state.tiles) if (tile.flash > 0) tile.flash = Math.max(0, tile.flash - dt);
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
    const entry = state.words[state.round];
    state.hearts -= 1;
    state.streak = 0;
    state.feedback = { text: `Time! The word was ${entry.word}.`, tone: 'bad' };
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
  return { state, reset, step, pick, peek, nextNeeded };
}
