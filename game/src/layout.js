// Where things sit on the 1280x720 field, as pure numbers: the renderer draws them here
// and the input layer hit-tests them here, so a tap never lands somewhere the eye did not see.
// The play screen, top to bottom: clue panel, the fusion line (PART A + PART B = word),
// the two part banks, the feedback line, the peek button.

import { FIELD } from './config.js';

export const FUSION = { top: 222, height: 64 };
export const BANK_LABEL_A = 320;
export const BANK_TILES_A = 342;
export const BANK_LABEL_B = 438;
export const BANK_TILES_B = 460;
export const FEEDBACK_Y = 566;
export const PEEK = { width: 360, height: 48, top: 596 };
export const TIMER_BAR = { x: 40, y: 66, width: FIELD.width - 80, height: 8 };
export const TILE_HEIGHT = 64;

/** Width of a part tile holding `part`, at the 30px tile font. */
export function partTileWidth(part) {
  return 28 + part.length * 24;
}

/** The tile rects for a bank of `parts`, centred on the field at height `y`. */
export function partTileRects(parts, y) {
  const widths = parts.map((part) => partTileWidth(part));
  const gap = 12;
  const total = widths.reduce((sum, w) => sum + w, 0) + gap * (parts.length - 1);
  const rects = [];
  let x = (FIELD.width - total) / 2;
  for (let index = 0; index < parts.length; index += 1) {
    rects.push({ x, y, width: widths[index], height: TILE_HEIGHT });
    x += widths[index] + gap;
  }
  return rects;
}

/** The peek button, centred under the tiles. */
export function peekRect() {
  return { x: (FIELD.width - PEEK.width) / 2, y: PEEK.top, width: PEEK.width, height: PEEK.height };
}

/** True when the point (field coordinates) lies inside `rect`. */
export function inside(rect, x, y) {
  return x >= rect.x && x <= rect.x + rect.width && y >= rect.y && y <= rect.y + rect.height;
}
