// The main scene: the price, one giant digit per screen, over a faint 1-year price mountain.
import { C, S, W, H, rgba, background, bigText, pano } from './kit.js';
import { ZONES } from '../cdc.js';

/**
 * Lay the price out over 5 screens, always as 5 significant digits (truncated, never rounded up):
 *   $46,262      -> 4 6 , 2 6 2          (comma after screen 2)
 *   $123,456     -> 1 2 3 . 4 5 k        (dot after screen 3, small "k" on screen 5)
 *   $1,234,567   -> 1 . 2 3 4 5 M
 *   $12,345,678  -> 1 2 . 3 4 5 M   ... and B for billions
 *   $9,876.54    -> 9 , 8 7 6 . 5
 * marks[i] is the separator drawn at the bottom-right of screen i (',' or '.').
 */
export function priceSlots(price) {
  const blank = { slots: ['-', '-', '-', '-', '-'], marks: [null, null, null, null, null], suffix: '' };
  if (price == null || !(price > 0)) return blank;
  // [from, divisor, suffix]: "k" only kicks in at 6 digits so $10k-$99k stays a plain number
  const units = [[1e9, 1e9, 'B'], [1e6, 1e6, 'M'], [1e5, 1e3, 'k']];
  const [, div, suffix] = units.find(([from]) => price >= from) ?? [0, 1, ''];
  const v = price / div;
  const intDigits = Math.max(1, Math.floor(Math.log10(v)) + 1);
  if (intDigits > 5) return blank; // > $99,999B: we'll cross that bridge then
  const decimals = 5 - intDigits;
  const digits = String(Math.floor(v * 10 ** decimals + 1e-7)).padStart(5, '0').slice(0, 5);
  const marks = [null, null, null, null, null];
  if (decimals > 0) marks[intDigits - 1] = '.';
  if (!suffix && intDigits >= 4) marks[intDigits - 4] = ',';
  return { slots: [...digits], marks, suffix };
}

const BASE = 116; // digit baseline
const CAP = 98; // digit cap height

/** Faint stepped area chart of daily closes behind the digits (log scale). */
function mountain(ctx, closes) {
  if (!closes || closes.length < 10) return;
  const logs = closes.map((c) => Math.log(c));
  const lo = Math.min(...logs), hi = Math.max(...logs);
  const top = 34, bottom = H;
  const step = 2;
  const cols = W / step;
  for (let i = 0; i < cols; i++) {
    const k = logs[Math.min(logs.length - 1, Math.floor((i / cols) * logs.length))];
    const y = Math.round(bottom - ((k - lo) / (hi - lo || 1)) * (bottom - top));
    const g = ctx.createLinearGradient(0, y, 0, bottom);
    g.addColorStop(0, rgba(C.orange, 0.2));
    g.addColorStop(1, rgba(C.orange, 0.02));
    ctx.fillStyle = g;
    ctx.fillRect(i * step, y, step, bottom - y);
    ctx.fillStyle = rgba(C.orange, 0.45);
    ctx.fillRect(i * step, y, step, 1);
  }
}

function marks(ctx, x, mark, suffix) {
  ctx.save();
  ctx.shadowColor = rgba(C.orange, 0.6);
  ctx.shadowBlur = 8;
  ctx.fillStyle = C.orange;
  if (mark === ',') {
    ctx.font = '40px Anton';
    ctx.textAlign = 'right';
    ctx.fillText(',', x + S - 2, BASE + 4);
  } else if (mark === '.') {
    ctx.fillRect(x + S - 11, BASE - 9, 9, 9); // square dot matches Anton's blocky look
  }
  if (suffix) {
    ctx.font = suffix === 'k' ? '34px Anton' : '28px Anton';
    ctx.textAlign = 'right';
    ctx.fillStyle = C.gold;
    ctx.fillText(suffix, x + S - 2, BASE);
  }
  ctx.restore();
}

/**
 * state.price, backdrop: daily closes for the mountain, zone: CDC daily zone key (colored base line),
 * flash: { screens: Set<number>, color } tints those digits (a digit just changed).
 */
export function renderPrice(state, { backdrop = null, zone = null, flash = null } = {}) {
  const { canvas, ctx } = pano();
  background(ctx, { glowA: 0.07 });
  mountain(ctx, backdrop);

  const { slots, marks: mk, suffix } = priceSlots(state.price);
  for (let i = 0; i < 5; i++) {
    const x = i * S;
    const lit = flash?.screens?.has(i);
    const room = mk[i] || (i === 4 && suffix) ? 104 : 118;
    bigText(ctx, slots[i], x + 64 - (room < 118 ? 6 : 0), BASE, CAP, {
      maxW: room, tint: lit ? flash.color : null, tintK: lit ? 0.85 : 0,
    });
    marks(ctx, x, mk[i], i === 4 ? suffix : '');
  }
  // dollar sign tucked into the top-left corner
  ctx.save();
  ctx.font = '24px Anton';
  ctx.fillStyle = rgba(C.orange, 0.9);
  ctx.shadowColor = rgba(C.orange, 0.5);
  ctx.shadowBlur = 6;
  ctx.fillText('$', 4, 26);
  ctx.restore();

  // CDC ActionZone (daily) as a glowing line along the bottom: green/red at a glance
  const z = ZONES[zone];
  if (z && zone !== 'none') {
    ctx.save();
    ctx.shadowColor = z.color;
    ctx.shadowBlur = 8;
    ctx.fillStyle = z.color;
    ctx.fillRect(0, H - 3, W, 3);
    ctx.restore();
  }
  return canvas;
}
