// Boot and the one loop: input is read every frame, the world advances in fixed 1/60 s steps
// (several in a slow frame, none in a fast one), and the renderer paints what is there. The game
// moves between four screens: title, play, paused and game over.
//
// ?seed=N fixes the picked words and the tile shuffle. ?shot=start|play|end (with &seed=N)
// stages that scene instead of running the loop, paints it twice and sets window.__shotReady
// for a screenshot.
import { BEST_KEY, STEP } from './config.js';
import { createRandom } from './random.js';
import { createWorld, EVENT_PICK_WRONG, EVENT_TIMEOUT, PHASE_PLAY } from './world.js';
import { ACTION_CONFIRM, ACTION_PAUSE, ACTION_PEEK, createInput } from './input.js';
import { createRenderer, SCREEN_OVER, SCREEN_PAUSED, SCREEN_PLAY, SCREEN_TITLE } from './render.js';
import { inside, peekRect, tileRects } from './layout.js';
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
    renderer.draw(world.state, scene.screen, scene.best);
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
    announce(`Playing. ${world.state.words.length} words, 3 hearts, 40 seconds each.`);
  }

  function endGame() {
    screen = SCREEN_OVER;
    if (world.state.score > best) {
      best = world.state.score;
      saveBest(best);
    }
    announce(`Game over. You fused ${world.state.solved} of ${world.state.words.length} words. Score ${world.state.score}. Best ${best}.`);
  }

  /** What a tap at field coordinates means on the play screen: a tile, the peek button, or nothing. */
  function tapAt(point) {
    if (point === null || screen !== SCREEN_PLAY) return;
    const state = world.state;
    if (state.phase !== PHASE_PLAY) return;
    if (inside(peekRect(), point.x, point.y)) {
      if (world.peek() !== 0) announce('Peeked. The two parts are shown.');
      return;
    }
    const rects = tileRects(state.tiles.length);
    for (let index = 0; index < rects.length; index += 1) {
      if (inside(rects[index], point.x, point.y)) {
        const events = world.pick(state.tiles[index].letter);
        if (events & EVENT_PICK_WRONG) announce(`Wrong letter. ${state.hearts} hearts left.`);
        else if (events !== 0) announce(`${state.filled} of ${state.words[state.round].word.length} letters.`);
        return;
      }
    }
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
      if (world.peek() !== 0) announce('Peeked. The two parts are shown.');
    }
    if (screen === SCREEN_PLAY && world.state.phase === PHASE_PLAY) {
      for (const letter of input.takeLetters()) {
        const events = world.pick(letter);
        if (events & EVENT_PICK_WRONG) announce(`Wrong letter. ${world.state.hearts} hearts left.`);
      }
      for (const pointer of input.takePointers()) tapAt(renderer.fieldPoint(pointer.x, pointer.y));
    } else {
      // Taps and keys queued while paused, revealing or over are dropped, never replayed.
      input.takeLetters();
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
    renderer.draw(world.state, screen, best);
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
