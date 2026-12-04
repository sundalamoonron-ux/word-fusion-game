// The combo: every correct fuse in a row raises the multiplier on the next one.
// The first fuse of a game pays x1; the second in a row pays x2, the third x3,
// and so on, up to x5. A wrong fuse or a timeout breaks the run.
import { POINTS_PER_SECOND, POINTS_WORD } from './config.js';

export const MAX_MULTIPLIER = 5;

export function createCombo() {
  let streak = 0;
  let best = 0;

  /** The multiplier the NEXT correct fuse pays. */
  function multiplier() {
    return Math.min(streak + 1, MAX_MULTIPLIER);
  }

  return {
    get streak() {
      return streak;
    },
    get best() {
      return best;
    },
    multiplier,
    /** A correct fuse: this is what it pays with `secondsLeft` on the clock. */
    correct(secondsLeft) {
      const paid = multiplier();
      const points = POINTS_WORD * paid + POINTS_PER_SECOND * Math.ceil(secondsLeft);
      streak += 1;
      best = Math.max(best, paid);
      return { points, multiplier: paid };
    },
    /** A wrong fuse or a timeout: the run is over. */
    wrong() {
      streak = 0;
    },
    reset() {
      streak = 0;
      best = 0;
    },
  };
}
