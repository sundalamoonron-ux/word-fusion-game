// Boot and the one loop: input is read every frame, the world advances in fixed 1/60 s steps
// (several in a slow frame, none in a fast one), and the renderer paints what is there. The game
// moves between four screens: title, play, paused and game over.
//
// ?seed=N fixes the picked words and the tile shuffle. ?shot=start|play|end (with &seed=N)
// stages that scene instead of running the loop, paints it twice and sets window.__shotReady
// for a screenshot.
import { BEST_KEY, STEP } from './config.js';
import { createRandom } from './random.js';
import {
  EVENT_FUSE_WRONG, EVENT_PEEK, EVENT_SOLVED, EVENT_TIMEOUT, PHASE_PLAY, createWorld,
} from './world.js';
import { ACTION_CONFIRM, ACTION_PAUSE, ACTION_PEEK, createInput } from './input.js';
import { createRenderer, SCREEN_OVER, SCREEN_PAUSED, SCREEN_PLAY, SCREEN_TITLE } from './render.js';
import { inside, partTileRects, peekRect, BANK_TILES_A, BANK_TILES_B } from './layout.js';
import { stageShot } from './shots.js';

/** The longest frame the loop catches up on; a longer stall (a hidden tab) is dropped, not replayed. */
const MAX_FRAME = 0.25;

const params = new URLSearchParams(window.location.search);
const shot = params.get('shot');
const seedParam = Number.parseInt(params.get('seed') ?? '', 10);
const seed = Number.isInteger(seedParam) ? seedParam : Math.floor(Math.random() * 4294967296);

const canvas = document.getElementById('game');
const status = document.getElementById('status');
const world = createWorld(createRandom(seed));
const renderer = createRenderer(canvas);

function readBest() {
  try {
    return Number.parseInt(window.localStorage.getItem(BEST_KEY) ?? '0', 10) || 0;
  } catch {
    return 0;
  }
}

function saveBest(value) {
  try {
    window.localStorage.setItem(BEST_KEY, String(value));
  } catch {
    // Storage can be off (private windows): the best score then lasts this visit only.
  }
}

function runShot(name) {
  const scene = stageShot(name, world);
  let painted = 0;
  function paint() {
    renderer.draw(world.state, scene.screen, scene.best, world.combo);
    painted += 1;
    if (painted < 2) requestAnimationFrame(paint);
    else window.__shotReady = true;
  }
  requestAnimationFrame(paint);
}

function runGame() {
  const input = createInput(canvas);
  let screen = SCREEN_TITLE;
  let best = readBest();
  let accumulator = 0;
  let last = performance.now();

  // Screen readers (and anyone watching the page's text) hear the screen changes and each event.
  function announce(message) {
    status.textContent = message;
  }

  function startGame() {
    world.reset();
    accumulator = 0;
    screen = SCREEN_PLAY;
    announce(`Playing. ${world.state.words.length} words to fuse, 3 hearts, 25 to 40 seconds each.`);
  }

  function endGame() {
    screen = SCREEN_OVER;
    if (world.state.score > best) {
      best = world.state.score;
      saveBest(best);
    }
    announce(`Game over. You fused ${world.state.solved} of ${world.state.words.length} words. Best combo times ${Math.max(world.combo.best, 1)}. Score ${world.state.score}. Best ${best}.`);
  }

  /** What a tap at field coordinates means on the play screen: a part tile, the peek button, or nothing. */
  function tapAt(point) {
    if (point === null || screen !== SCREEN_PLAY) return;
    const state = world.state;
    if (state.phase !== PHASE_PLAY) return;
    if (inside(peekRect(), point.x, point.y)) {
      if (world.peek() !== 0) announce(state.feedback.text);
      return;
    }
    const rectsA = partTileRects(state.bankA.map((t) => t.part), BANK_TILES_A);
    for (let index = 0; index < rectsA.length; index += 1) {
      if (inside(rectsA[index], point.x, point.y)) {
        handlePick(state.bankA[index].part, 'A');
        return;
      }
    }
    const rectsB = partTileRects(state.bankB.map((t) => t.part), BANK_TILES_B);
    for (let index = 0; index < rectsB.length; index += 1) {
      if (inside(rectsB[index], point.x, point.y)) {
        handlePick(state.bankB[index].part, 'B');
        return;
      }
    }
  }

  /** Pick one part, and say what happened: a selection, a fuse, or a lost heart. */
  function handlePick(part, bank) {
    const state = world.state;
    const events = world.pick(part, bank);
    if (events === 0) return;
    if (events & (EVENT_SOLVED | EVENT_FUSE_WRONG)) announce(state.feedback.text);
    else if (events !== 0) announce(`Picked ${part} from part ${bank === 'A' ? 'one' : 'two'}.`);
  }

  function handleInput() {
    const actions = input.takeActions();
    if (actions & ACTION_CONFIRM && (screen === SCREEN_TITLE || screen === SCREEN_OVER)) startGame();
    else if (actions & ACTION_PAUSE && screen === SCREEN_PLAY) {
      screen = SCREEN_PAUSED;
      announce('Paused.');
    } else if (actions & (ACTION_PAUSE | ACTION_CONFIRM) && screen === SCREEN_PAUSED) {
      screen = SCREEN_PLAY;
      announce('Playing.');
    } else if (actions & ACTION_PEEK && screen === SCREEN_PLAY) {
      if (world.peek() !== 0) announce(world.state.feedback.text);
    }
    if (screen === SCREEN_PLAY && world.state.phase === PHASE_PLAY) {
      for (const digit of input.takePicks()) {
        const tiles = [
          ...world.state.bankA.map((t) => ({ part: t.part, bank: 'A' })),
          ...world.state.bankB.map((t) => ({ part: t.part, bank: 'B' })),
        ];
        const index = digit === '0' ? 9 : Number(digit) - 1;
        const tile = tiles[index];
        if (tile !== undefined) handlePick(tile.part, tile.bank);
      }
      for (const pointer of input.takePointers()) tapAt(renderer.fieldPoint(pointer.x, pointer.y));
    } else {
      // Taps and keys queued while paused, revealing or over are dropped, never replayed.
      input.takePicks();
      input.takePointers();
    }
  }

  function step() {
    if (screen !== SCREEN_PLAY) return;
    const events = world.step(STEP);
    if (events & EVENT_TIMEOUT) announce(world.state.feedback.text);
    if (world.state.over) endGame();
  }

  function frame(now) {
    requestAnimationFrame(frame);
    accumulator += Math.min((now - last) / 1000, MAX_FRAME);
    last = now;
    handleInput();
    if (screen === SCREEN_PLAY) {
      while (accumulator >= STEP && screen === SCREEN_PLAY) {
        step();
        accumulator -= STEP;
      }
    } else {
      accumulator = 0;
    }
    renderer.draw(world.state, screen, best, world.combo);
  }

  // Leaving the tab pauses a running game rather than letting the clock run unseen.
  document.addEventListener('visibilitychange', () => {
    if (document.hidden && screen === SCREEN_PLAY) {
      screen = SCREEN_PAUSED;
      announce('Paused.');
    }
  });

  announce('Word Fusion. Press Space or click to start.');
  requestAnimationFrame(frame);
}

if (shot) runShot(shot);
else runGame();
