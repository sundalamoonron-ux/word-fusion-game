// The screenshot scenes behind ?shot=start|play|solved|end. Each one plays the real rules
// forward from a fresh world, steered by a simple autopilot that fuses the right pairs (and,
// in the end scene, one wrong pair, so the feedback and a lost heart show), so the frame is
// what a short game really looks like and the same seed always gives the same frame. The
// solved scene stops mid-reveal on the third fuse, so the green word and its payoff show.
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

/** Fuse the current round's word correctly (pick its first part, then its second). */
function solveRound(world) {
  const entry = world.state.words[world.state.round];
  world.pick(entry.parts[0], 'A');
  world.pick(entry.parts[1], 'B');
  drainReveal(world);
}

/** Fuse a wrong pair once, to show the wrong-fuse feedback and a lost heart. */
function fuseWrong(world) {
  const entry = world.state.words[world.state.round];
  const wrongB = world.state.bankB.find((t) => t.part !== entry.parts[1]);
  if (wrongB === undefined) return;
  world.pick(entry.parts[0], 'A');
  world.pick(wrongB.part, 'B');
  drainReveal(world);
}

/**
 * Set `world` to the named scene (start, play, solved or end; any other name is start)
 * and return the screen to draw over it and the best score to show.
 */
export function stageShot(name, world) {
  world.reset();
  if (name !== 'play' && name !== 'solved' && name !== 'end') {
    return { screen: SCREEN_TITLE, best: 0 };
  }
  if (name === 'solved') {
    // Two rounds fused in a row, then the third fused and frozen mid-reveal: the
    // fusion line shows the green word and the feedback line its payoff.
    solveRound(world);
    solveRound(world);
    const entry = world.state.words[world.state.round];
    world.pick(entry.parts[0], 'A');
    world.pick(entry.parts[1], 'B');
    return { screen: SCREEN_PLAY, best: world.state.score };
  }
  if (name === 'play') {
    // Two rounds fused in a row, so the combo is already x3 when the third round
    // opens: the cover shows the fusion mid-flight, one part picked.
    solveRound(world);
    solveRound(world);
    const entry = world.state.words[world.state.round];
    world.pick(entry.parts[0], 'A');
    return { screen: SCREEN_PLAY, best: world.state.score };
  }
  // End: a full game, with one early wrong fuse so a lost heart shows.
  fuseWrong(world);
  while (!world.state.over) {
    solveRound(world);
  }
  return { screen: SCREEN_OVER, best: world.state.score };
}
