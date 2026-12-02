// Drawing only: the world's state and the current screen in, pixels out. The 1280x720
// playfield is scaled to fit the window and centred, the margin filled with the backdrop
// colour. Flat shapes and canvas text for the HUD, the clue, the slots, the tiles and the
// panels. Text that holds a number is rebuilt only when the number changes, so a frame
// allocates nothing.
import { FIELD, FONT, HEARTS, PALETTE, ROUND_SECONDS, ROUNDS_PER_GAME } from './config.js';
import { TIMER_BAR, peekRect, slotRects, tileRects } from './layout.js';
import { PHASE_REVEAL } from './world.js';

export const SCREEN_TITLE = 'title';
export const SCREEN_PLAY = 'play';
export const SCREEN_PAUSED = 'paused';
export const SCREEN_OVER = 'over';

const PANEL = { width: 760, top: 130, line: 32, bottom: 64 };
const HEART_SIZE = 15;
const HEART_GAP = 10;

function cachedLabel(prefix) {
  let value = -1;
  let text = '';
  return function label(next) {
    if (next !== value) {
      value = next;
      text = prefix + next;
    }
    return text;
  };
}

export function createRenderer(canvas) {
  const context = canvas.getContext('2d');
  const view = { scale: 1, x: 0, y: 0 };
  const roundLabel = cachedLabel('ROUND ');
  const scoreLabel = cachedLabel('SCORE ');
  const finalLabel = cachedLabel('SCORE ');
  const bestLabel = cachedLabel('BEST ');

  function resize() {
    const ratio = window.devicePixelRatio || 1;
    const width = Math.round(window.innerWidth * ratio);
    const height = Math.round(window.innerHeight * ratio);
    canvas.width = width;
    canvas.height = height;
    view.scale = Math.min(width / FIELD.width, height / FIELD.height);
    view.x = (width - FIELD.width * view.scale) / 2;
    view.y = (height - FIELD.height * view.scale) / 2;
  }

  const fonts = new Map();
  function text(value, x, y, size, color, align) {
    if (!fonts.has(size)) fonts.set(size, `${size}px ${FONT}`);
    context.font = fonts.get(size);
    context.fillStyle = color;
    context.textAlign = align;
    context.fillText(value, x, y);
  }

  function roundRect(x, y, width, height, radius) {
    context.beginPath();
    context.moveTo(x + radius, y);
    context.arcTo(x + width, y, x + width, y + height, radius);
    context.arcTo(x + width, y + height, x, y + height, radius);
    context.arcTo(x, y + height, x, y, radius);
    context.arcTo(x, y, x + width, y, radius);
    context.closePath();
  }

  function heart(x, y, size, color) {
    context.fillStyle = color;
    context.beginPath();
    context.moveTo(x, y + size * 0.9);
    context.bezierCurveTo(x - size * 1.1, y + size * 0.1, x - size * 0.7, y - size * 0.8, x, y - size * 0.15);
    context.bezierCurveTo(x + size * 0.7, y - size * 0.8, x + size * 1.1, y + size * 0.1, x, y + size * 0.9);
    context.closePath();
    context.fill();
  }

  /** The clue, wrapped to fit the panel, one line each. */
  function wrapClue(clue, maxWidth, size) {
    if (!fonts.has(size)) fonts.set(size, `${size}px ${FONT}`);
    context.font = fonts.get(size);
    const words = clue.split(' ');
    const lines = [];
    let line = '';
    for (const word of words) {
      const next = line === '' ? word : `${line} ${word}`;
      if (context.measureText(next).width > maxWidth && line !== '') {
        lines.push(line);
        line = word;
      } else {
        line = next;
      }
    }
    if (line !== '') lines.push(line);
    return lines;
  }

  function drawHearts(state) {
    const total = HEARTS * HEART_SIZE + (HEARTS - 1) * HEART_GAP;
    let x = FIELD.width - 24 - total + HEART_SIZE / 2;
    for (let index = 0; index < HEARTS; index += 1) {
      heart(x, 30, HEART_SIZE, index < state.hearts ? PALETTE.heart : PALETTE.heartLost);
      x += HEART_SIZE + HEART_GAP;
    }
  }

  function drawHud(state) {
    context.textBaseline = 'top';
    text(roundLabel(Math.min(state.round, ROUNDS_PER_GAME - 1) + 1) + ` / ${ROUNDS_PER_GAME}`, 24, 18, 26, PALETTE.text, 'left');
    text(scoreLabel(state.score), FIELD.width / 2, 18, 26, PALETTE.text, 'center');
    drawHearts(state);
    context.fillStyle = PALETTE.slot;
    context.fillRect(TIMER_BAR.x, TIMER_BAR.y, TIMER_BAR.width, TIMER_BAR.height);
    const fraction = Math.max(0, state.timeLeft / ROUND_SECONDS);
    context.fillStyle = fraction < 0.25 ? PALETTE.timerLow : PALETTE.timer;
    context.fillRect(TIMER_BAR.x, TIMER_BAR.y, TIMER_BAR.width * fraction, TIMER_BAR.height);
  }

  function drawClue(state) {
    const entry = state.words[Math.min(state.round, state.words.length - 1)];
    context.fillStyle = PALETTE.panel;
    roundRect(90, 96, FIELD.width - 180, 104, 14);
    context.fill();
    context.strokeStyle = PALETTE.panelEdge;
    context.lineWidth = 2;
    context.stroke();
    context.textBaseline = 'top';
    text('CLUE', FIELD.width / 2, 108, 16, PALETTE.muted, 'center');
    const lines = wrapClue(entry.clue, FIELD.width - 260, 28);
    for (let index = 0; index < lines.length; index += 1) {
      text(lines[index], FIELD.width / 2, 132 + index * 34, 28, PALETTE.clue, 'center');
    }
    if (state.peeked) {
      context.textBaseline = 'alphabetic';
      text(`${entry.parts[0]} + ${entry.parts[1]}`, FIELD.width / 2, 236, 26, PALETTE.peek, 'center');
    }
  }

  function drawSlots(state) {
    const entry = state.words[Math.min(state.round, state.words.length - 1)];
    const rects = slotRects(entry.word.length);
    const revealing = state.phase === PHASE_REVEAL;
    for (let index = 0; index < rects.length; index += 1) {
      const rect = rects[index];
      const filled = index < state.filled;
      const missed = revealing && state.phaseKind !== 'solved' && !filled;
      context.fillStyle = filled ? PALETTE.slotDone : PALETTE.slot;
      roundRect(rect.x, rect.y, rect.width, rect.height, 8);
      context.fill();
      if (!filled && index === state.filled && state.phase !== PHASE_REVEAL) {
        context.strokeStyle = PALETTE.slotNow;
        context.lineWidth = 3;
        context.stroke();
      }
      context.textBaseline = 'middle';
      if (filled) text(entry.word[index], rect.x + rect.width / 2, rect.y + rect.height / 2 + 2, 40, PALETTE.text, 'center');
      else if (missed) text(entry.word[index], rect.x + rect.width / 2, rect.y + rect.height / 2 + 2, 40, PALETTE.muted, 'center');
    }
  }

  function drawFeedback(state) {
    if (state.feedback.text === '') return;
    const color = state.feedback.tone === 'good' ? PALETTE.good : state.feedback.tone === 'bad' ? PALETTE.bad : PALETTE.peek;
    context.textBaseline = 'alphabetic';
    text(state.feedback.text, FIELD.width / 2, 368, 24, color, 'center');
  }

  function drawTiles(state) {
    const rects = tileRects(state.tiles.length);
    for (let index = 0; index < rects.length; index += 1) {
      const tile = state.tiles[index];
      const rect = rects[index];
      context.fillStyle = tile.flash > 0 ? PALETTE.bad : tile.used ? PALETTE.tileUsed : PALETTE.tile;
      roundRect(rect.x, rect.y, rect.width, rect.height, 10);
      context.fill();
      context.textBaseline = 'middle';
      text(tile.letter, rect.x + rect.width / 2, rect.y + rect.height / 2 + 2, 36, tile.used ? PALETTE.muted : PALETTE.tileText, 'center');
    }
    const peek = peekRect();
    const spent = state.peeksLeft <= 0 || state.peeked;
    context.fillStyle = spent ? PALETTE.tileUsed : PALETTE.panel;
    roundRect(peek.x, peek.y, peek.width, peek.height, 10);
    context.fill();
    context.strokeStyle = spent ? PALETTE.panelEdge : PALETTE.peek;
    context.lineWidth = 2;
    context.stroke();
    context.textBaseline = 'middle';
    text(spent ? 'Peeked — the parts are shown' : 'Peek the two parts  (H)  −25', peek.x + peek.width / 2, peek.y + peek.height / 2 + 1, 22, spent ? PALETTE.muted : PALETTE.peek, 'center');
  }

  function drawPanel(title, lines, prompt) {
    const height = PANEL.top + lines.length * PANEL.line + PANEL.bottom;
    const x = (FIELD.width - PANEL.width) / 2;
    const y = (FIELD.height - height) / 2;
    context.fillStyle = PALETTE.panel;
    context.fillRect(x, y, PANEL.width, height);
    context.textBaseline = 'alphabetic';
    text(title, FIELD.width / 2, y + 78, 48, PALETTE.text, 'center');
    for (let index = 0; index < lines.length; index += 1) {
      text(lines[index], FIELD.width / 2, y + PANEL.top + index * PANEL.line, 22, PALETTE.muted, 'center');
    }
    text(prompt, FIELD.width / 2, y + height - 40, 24, PALETTE.clue, 'center');
  }

  function drawExample() {
    // DOG + HOUSE = DOGHOUSE, in little tiles, so the twist is visible at a glance.
    const size = 40;
    const gap = 6;
    const parts = ['DOG', 'HOUSE'];
    const answer = 'DOGHOUSE';
    const widths = parts.map((part) => part.length * (size + gap) - gap);
    const total = widths[0] + widths[1] + 2 * 44 + answer.length * (size + gap) - gap;
    let x = (FIELD.width - total) / 2;
    const y = 500;
    context.textBaseline = 'middle';
    for (let part = 0; part < parts.length; part += 1) {
      for (const letter of parts[part]) {
        context.fillStyle = PALETTE.tile;
        roundRect(x, y, size, size, 8);
        context.fill();
        text(letter, x + size / 2, y + size / 2 + 1, 26, PALETTE.tileText, 'center');
        x += size + gap;
      }
      if (part === 0) {
        text('+', x + 16, y + size / 2 + 1, 30, PALETTE.muted, 'center');
        x += 44;
      }
    }
    text('=', x + 16, y + size / 2 + 1, 30, PALETTE.muted, 'center');
    x += 44;
    for (const letter of answer) {
      context.fillStyle = PALETTE.slotDone;
      roundRect(x, y, size, size, 8);
      context.fill();
      text(letter, x + size / 2, y + size / 2 + 1, 26, PALETTE.text, 'center');
      x += size + gap;
    }
  }

  const TITLE_LINES = [
    'Each round hides ONE word made of TWO words.',
    'Tap the letter tiles — or type — to spell it, left to right.',
    'A wrong letter costs a heart. 3 hearts, 5 words, 40 seconds each.',
    'Stuck? Peek (H) shows the two parts for −25 points.',
    '',
  ];

  /** Paint one frame: the field, then the HUD or a panel for the screen the game is on. */
  function draw(state, screen, best) {
    context.setTransform(1, 0, 0, 1, 0, 0);
    context.fillStyle = PALETTE.backdrop;
    context.fillRect(0, 0, canvas.width, canvas.height);
    context.setTransform(view.scale, 0, 0, view.scale, view.x, view.y);
    context.fillStyle = PALETTE.backdrop;
    context.fillRect(0, 0, FIELD.width, FIELD.height);
    if (screen === SCREEN_TITLE) {
      context.textBaseline = 'alphabetic';
      text('WORD', FIELD.width / 2 - 130, 170, 72, PALETTE.text, 'center');
      text('FUSION', FIELD.width / 2 + 140, 170, 72, PALETTE.clue, 'center');
      text('Fuse two words into one — read the clue, spell the word.', FIELD.width / 2, 216, 26, PALETTE.muted, 'center');
      for (let index = 0; index < TITLE_LINES.length; index += 1) {
        text(TITLE_LINES[index], FIELD.width / 2, 276 + index * 34, 22, PALETTE.muted, 'center');
      }
      drawExample();
      text(bestLabel(best), FIELD.width / 2, 606, 22, PALETTE.muted, 'center');
      text('Press Space or click to play', FIELD.width / 2, 652, 26, PALETTE.clue, 'center');
      return;
    }
    drawHud(state);
    drawClue(state);
    drawSlots(state);
    drawFeedback(state);
    drawTiles(state);
    if (screen === SCREEN_PAUSED) {
      context.fillStyle = 'rgba(20, 24, 33, 0.72)';
      context.fillRect(0, 0, FIELD.width, FIELD.height);
      drawPanel('Paused', ['The clock waits for you.'], 'Press P to resume');
    } else if (screen === SCREEN_OVER) {
      context.fillStyle = 'rgba(20, 24, 33, 0.72)';
      context.fillRect(0, 0, FIELD.width, FIELD.height);
      drawPanel('Game over', [`You fused ${state.solved} of ${ROUNDS_PER_GAME} words.`, finalLabel(state.score), bestLabel(best)], 'Press Space or click to play again');
    }
  }

  /** A client-coordinate tap, turned into field coordinates (or null when outside the field). */
  function fieldPoint(clientX, clientY) {
    const rect = canvas.getBoundingClientRect();
    const deviceX = (clientX - rect.left) * (canvas.width / rect.width);
    const deviceY = (clientY - rect.top) * (canvas.height / rect.height);
    const x = (deviceX - view.x) / view.scale;
    const y = (deviceY - view.y) / view.scale;
    if (x < 0 || x > FIELD.width || y < 0 || y > FIELD.height) return null;
    return { x, y };
  }

  resize();
  window.addEventListener('resize', resize);
  return { draw, fieldPoint };
}
