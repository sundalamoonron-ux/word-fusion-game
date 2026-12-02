// Every tuning number and colour in one place. The playfield is a fixed 1280x720 logical area;
// the renderer scales it to the window, so no rule below depends on the screen size.

export const FIELD = { width: 1280, height: 720 };

/** The simulation's fixed step, in seconds: 60 updates a second whatever the display's rate. */
export const STEP = 1 / 60;

/** Words in one game, seconds on the clock for each word, hearts for the whole game. */
export const ROUNDS_PER_GAME = 5;
export const ROUND_SECONDS = 40;
export const HEARTS = 3;

/** How many extra letters the tile tray holds beside the answer's own letters. */
export const DISTRACTOR_TILES = 3;

/** Scoring: a solved word, each second left on its clock, each word of the current streak. */
export const POINTS_WORD = 100;
export const POINTS_PER_SECOND = 5;
export const POINTS_PER_STREAK = 25;

/** What a peek at the word's two parts costs, and how many peeks a round allows. */
export const PEEK_COST = 25;
export const PEEKS_PER_ROUND = 1;

/** How long the solved (or missed) word stays on screen before the next round. */
export const REVEAL_SECONDS = 1.4;

export const PALETTE = {
  backdrop: '#141821',
  panel: '#1e2432',
  panelEdge: '#39415a',
  clue: '#f2c94c',
  text: '#eef1f5',
  muted: '#9aa3b5',
  slot: '#2a3040',
  slotDone: '#1f5c3a',
  slotNow: '#3d4a68',
  tile: '#2e3a55',
  tileUsed: '#202839',
  tileText: '#eef1f5',
  good: '#58d68d',
  bad: '#e5534b',
  heart: '#ef5b7a',
  heartLost: '#39415a',
  timer: '#58d68d',
  timerLow: '#e5534b',
  accent: '#4fc3f7',
  peek: '#f2a65a',
};

export const FONT = 'system-ui, -apple-system, "Segoe UI", sans-serif';

/** Where the best score is kept between visits (this browser only). */
export const BEST_KEY = 'word-fusion.best';
