// Keyboard and pointer input. One-shot presses (start, restart, pause, peek) are queued as
// bit flags and taken once by the loop, so a press between two frames is never lost and
// never counted twice. Number keys and pointer taps are queued in order, so a fast player
// never drops a pick.

export const ACTION_CONFIRM = 1;
export const ACTION_PAUSE = 2;
export const ACTION_PEEK = 4;

const CONFIRM = new Set(['Space', 'Enter']);
const PAUSE = new Set(['KeyP', 'Escape']);
const PEEK = new Set(['KeyH']);

export function createInput(target) {
  let actions = 0;
  let picks = [];
  let pointers = [];

  window.addEventListener('keydown', (event) => {
    if (event.repeat) return;
    if (CONFIRM.has(event.code)) actions |= ACTION_CONFIRM;
    else if (PAUSE.has(event.code)) actions |= ACTION_PAUSE;
    else if (PEEK.has(event.code)) actions |= ACTION_PEEK;
    else if (event.code.startsWith('Digit') && event.code.length === 6) picks.push(event.code[5]);
    else return;
    event.preventDefault();
  });
  // A key released while the tab is hidden never sends keyup: nothing here is held, so
  // there is nothing to let go of.
  target.addEventListener('pointerdown', (event) => {
    pointers.push({ x: event.clientX, y: event.clientY });
  });

  return {
    /** The one-shot presses since the last call, as ACTION_* flags. */
    takeActions() {
      const taken = actions;
      actions = 0;
      return taken;
    },
    /** The number keys pressed since the last call, in order ('1'–'9', '0' for ten). */
    takePicks() {
      const taken = picks;
      picks = [];
      return taken;
    },
    /** The pointer taps since the last call, as client coordinates, in order. */
    takePointers() {
      const taken = pointers;
      pointers = [];
      return taken;
    },
  };
}
