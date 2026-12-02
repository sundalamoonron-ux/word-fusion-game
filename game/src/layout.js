// Where things sit on the 1280x720 field, as pure numbers: the renderer draws them here
// and the input layer hit-tests them here, so a tap never lands somewhere the eye did not see.

import { FIELD } from './config.js';

export const SLOT = { width: 56, height: 64, gap: 8, top: 252 };
export const TILE = { size: 64, gap: 10, rowGap: 12, top: 404 };
export const PEEK = { width: 360, height: 48, top: 596 };
export const TIMER_BAR = { x: 40, y: 66, width: FIELD.width - 80, height: 8 };

/** The answer slots for a word of `length`, centred on the field. */
export function slotRects(length) {
  const total = length * SLOT.width + (length - 1) * SLOT.gap;
  const first = (FIELD.width - total) / 2;
  const rects = [];
  for (let index = 0; index < length; index += 1) {
    rects.push({ x: first + index * (SLOT.width + SLOT.gap), y: SLOT.top, width: SLOT.width, height: SLOT.height });
  }
  return rects;
}

/** The tile tray for `count` tiles, in two centred rows. */
export function tileRects(count) {
  const firstRow = Math.ceil(count / 2);
  const rows = [firstRow, count - firstRow];
  const rects = [];
  for (let row = 0; row < 2; row += 1) {
    const inRow = rows[row];
    if (inRow === 0) continue;
    const total = inRow * TILE.size + (inRow - 1) * TILE.gap;
    const first = (FIELD.width - total) / 2;
    for (let index = 0; index < inRow; index += 1) {
      rects.push({
        x: first + index * (TILE.size + TILE.gap),
        y: TILE.top + row * (TILE.size + TILE.rowGap),
        width: TILE.size,
        height: TILE.size,
      });
    }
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
