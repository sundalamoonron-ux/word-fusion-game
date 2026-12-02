// The screenshot scenes behind ?shot=start|play|end. Each one plays the real rules forward
// from a fresh world, steered by a simple autopilot that taps the right tiles (and, in the
// play scene, one wrong tile, so the feedback and a lost heart show), so the frame is what
// a short game really looks like and the same seed always gives the same frame.
import { STEP } from './config.js';
import { PHASE_PLAY, PHASE_REVEAL } from './world.js';
import { SCREEN_OVER, SCREEN_PLAY, SCREEN_TITLE } from './render.js';

/** Step the world until it leaves its reveal (into the next round) or the game ends. */
function drainReveal(world) {
  let guard = 0;
  while (world.state.phase === PHASE_REVEAL && !world.state.over && guard < 600) {
    world.step(STEP);
    guard += 1;
  }
}

/** Pick the letters of the current word, in order, until it is solved. */
function solveWord(world) {
  let guard = 0;
  while (world.state.phase === PHASE_PLAY && world.nextNeeded() !== '' && guard < 40) {
    world.pick(world.nextNeeded());
    guard += 1;
  }
  drainReveal(world);
}

/** Pick one tile that cannot be right, to show the wrong-pick feedback. */
function pickWrong(world) {
  const needed = world.nextNeeded();
  const tile = world.state.tiles.find((t) => !t.used && t.letter !== needed);
  if (tile !== undefined) world.pick(tile.letter);
}

function solveWordWithMistake(world) {
  pickWrong(world);
  solveWord(world);
}

/**
 * Set `world` to the named scene (start, play or end; any other name is start) and return
 * the screen to draw over it and the best score to show.
 */
export function stageShot(name, world) {
  world.reset();
  if (name !== 'play' && name !== 'end') {
    return { screen: SCREEN_TITLE, best: 0 };
  }
  if (name === 'play') {
    solveWord(world);
    // Round two, partway: three right letters, then one wrong tile.
    let guard = 0;
    while (world.state.phase === PHASE_PLAY && guard < 3) {
      world.pick(world.nextNeeded());
      guard += 1;
    }
    pickWrong(world);
    return { screen: SCREEN_PLAY, best: world.state.score };
  }
  // End: a full game, with one early mistake so a lost heart shows.
  solveWordWithMistake(world);
  while (!world.state.over) {
    solveWord(world);
  }
  return { screen: SCREEN_OVER, best: world.state.score };
}
