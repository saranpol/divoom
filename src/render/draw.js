// Draws one 128x128 frame of a screen spec. `t` is the loop phase in [0, 1).
import { createCanvas, GlobalFonts } from '@napi-rs/canvas';
import { join } from 'node:path';
import { ROOT } from '../config.js';
import { C } from './screens.js';

const FONTS = join(ROOT, 'assets', 'fonts');
GlobalFonts.registerFromPath(join(FONTS, 'Anton-Regular.ttf'), 'Anton');
GlobalFonts.registerFromPath(join(FONTS, 'JetBrainsMono-Bold.ttf'), 'JBM');
GlobalFonts.registerFromPath(join(FONTS, 'JetBrainsMono-ExtraBold.ttf'), 'JBMX');

export const SIZE = 128;
const TAU = Math.PI * 2;

// Layout bands
const TOP_H = 17; // header strip
const BOT_Y = 110; // footer strip starts here
const DIGIT_H = 86; // target cap height of the big digit, in px

const clamp01 = (x) => Math.max(0, Math.min(1, x));
const easeInOut = (x) => (x < 0.5 ? 4 * x * x * x : 1 - (-2 * x + 2) ** 3 / 2);
const easeOutBack = (x) => 1 + 2.7 * (x - 1) ** 3 + 1.7 * (x - 1) ** 2;

function hexToRgb(h) {
  const n = parseInt(h.slice(1), 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}
function mix(a, b, k) {
  const A = hexToRgb(a), B = hexToRgb(b);
  return `rgb(${A.map((v, i) => Math.round(v + (B[i] - v) * k)).join(',')})`;
}
const rgba = (h, a) => `rgba(${hexToRgb(h).join(',')},${a})`;

// --- background ---------------------------------------------------------------------

function drawBackground(ctx, t) {
  ctx.fillStyle = '#040507';
  ctx.fillRect(0, 0, SIZE, SIZE);

  const breath = 0.5 + 0.5 * Math.sin(t * TAU);
  const g = ctx.createRadialGradient(64, 64, 4, 64, 64, 84);
  g.addColorStop(0, rgba(C.orange, 0.1 + 0.06 * breath));
  g.addColorStop(1, rgba(C.orange, 0));
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, SIZE, SIZE);

  // faint LCD dot grid
  ctx.fillStyle = 'rgba(255,255,255,0.035)';
  for (let y = 4; y < SIZE; y += 8) for (let x = 4; x < SIZE; x += 8) ctx.fillRect(x, y, 1, 1);
}

function hairline(ctx, y, alpha = 0.35) {
  const g = ctx.createLinearGradient(0, 0, SIZE, 0);
  g.addColorStop(0, rgba(C.orange, 0));
  g.addColorStop(0.5, rgba(C.orange, alpha));
  g.addColorStop(1, rgba(C.orange, 0));
  ctx.fillStyle = g;
  ctx.fillRect(0, y, SIZE, 1);
}

// --- header icons (all animated with t) ---------------------------------------------

function drawIcon(ctx, kind, color, t) {
  const cx = 9, cy = 9.5;
  ctx.save();
  switch (kind) {
    case 'live': {
      for (const off of [0, 0.5]) {
        const p = (t * 2 + off) % 1;
        ctx.strokeStyle = rgba(color.startsWith('#') ? color : C.green, (1 - p) * 0.8);
        ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.arc(cx, cy, 2.5 + p * 5, 0, TAU);
        ctx.stroke();
      }
      ctx.fillStyle = color;
      ctx.beginPath();
      ctx.arc(cx, cy, 2.6, 0, TAU);
      ctx.fill();
      break;
    }
    case 'cube': {
      const bob = Math.sin(t * TAU) * 0.8;
      const s = 5;
      const y = cy + bob;
      ctx.fillStyle = C.gold; // top
      ctx.beginPath();
      ctx.moveTo(cx, y - s); ctx.lineTo(cx + s, y - s / 2); ctx.lineTo(cx, y); ctx.lineTo(cx - s, y - s / 2);
      ctx.fill();
      ctx.fillStyle = C.orange; // left
      ctx.beginPath();
      ctx.moveTo(cx - s, y - s / 2); ctx.lineTo(cx, y); ctx.lineTo(cx, y + s); ctx.lineTo(cx - s, y + s / 2);
      ctx.fill();
      ctx.fillStyle = '#B8650C'; // right
      ctx.beginPath();
      ctx.moveTo(cx + s, y - s / 2); ctx.lineTo(cx, y); ctx.lineTo(cx, y + s); ctx.lineTo(cx + s, y + s / 2);
      ctx.fill();
      break;
    }
    case 'bars': {
      ctx.fillStyle = color;
      for (let i = 0; i < 3; i++) {
        const h = 3 + 7 * (0.5 + 0.5 * Math.sin(t * TAU * 2 + i * 1.7));
        ctx.fillRect(4 + i * 4, cy + 5 - h, 3, h);
      }
      break;
    }
    case 'wave': {
      ctx.strokeStyle = color;
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      for (let x = 0; x <= 12; x++) {
        const y = cy + Math.sin((x / 12) * TAU * 1.5 - t * TAU * 2) * 3.5;
        x === 0 ? ctx.moveTo(3 + x, y) : ctx.lineTo(3 + x, y);
      }
      ctx.stroke();
      break;
    }
    case 'nodes': {
      const pts = [[cx, cy - 4.5], [cx - 5, cy + 4], [cx + 5, cy + 4]];
      ctx.strokeStyle = rgba(C.orange, 0.6);
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(...pts[0]); ctx.lineTo(...pts[1]); ctx.lineTo(...pts[2]); ctx.closePath();
      ctx.stroke();
      const active = Math.floor(t * 6) % 3;
      pts.forEach(([x, y], i) => {
        ctx.fillStyle = i === active ? C.gold : C.orange;
        ctx.beginPath();
        ctx.arc(x, y, i === active ? 2.4 : 1.7, 0, TAU);
        ctx.fill();
      });
      break;
    }
  }
  ctx.restore();
}

function fitFont(ctx, text, family, size, maxW) {
  let s = size;
  do {
    ctx.font = `${s}px ${family}`;
    if (ctx.measureText(text).width <= maxW) break;
    s -= 0.5;
  } while (s > 6);
}

/** 2px strip in the CDC daily zone color across the top of every screen: green/red at a glance. */
function drawZoneStrip(ctx, color, t) {
  if (!color) return;
  const breath = 0.75 + 0.25 * Math.sin(t * TAU);
  ctx.save();
  ctx.shadowColor = color;
  ctx.shadowBlur = 6;
  ctx.globalAlpha = breath;
  ctx.fillStyle = color;
  ctx.fillRect(0, 0, SIZE, 3);
  ctx.restore();
}

function drawHeader(ctx, spec, t, override) {
  drawZoneStrip(ctx, spec.zoneColor, t);
  drawIcon(ctx, spec.icon, spec.iconColor, t);
  const label = override?.label ?? spec.label;
  const value = override?.value ?? spec.value;

  ctx.textBaseline = 'alphabetic';
  ctx.textAlign = 'left';
  ctx.font = '9px JBMX';
  ctx.fillStyle = override?.labelColor ?? C.gray;
  ctx.fillText(label, 18, 13.5);
  const labelW = ctx.measureText(label).width;

  ctx.textAlign = 'right';
  fitFont(ctx, value, 'JBM', 11, SIZE - 18 - labelW - 9);
  ctx.fillStyle = override?.valueColor ?? spec.valueColor;
  ctx.fillText(value, SIZE - 4, 13.5);
  ctx.textAlign = 'left';

  hairline(ctx, TOP_H + 0.5);
}

// --- big digit ----------------------------------------------------------------------

const layer = createCanvas(SIZE, SIZE);
const lctx = layer.getContext('2d');

let antonRatio;
function digitMetrics(ctx, text) {
  if (!antonRatio) {
    ctx.font = '100px Anton';
    antonRatio = ctx.measureText('0').actualBoundingBoxAscent / 100;
  }
  const size = DIGIT_H / antonRatio;
  ctx.font = `${size}px Anton`;
  const w = ctx.measureText(text).width;
  const maxW = text.length > 1 ? 118 : 100;
  // Single digits get stretched a little wider: heavier strokes read better from across a room.
  return { size, scaleX: Math.min(text.length > 1 ? 1 : 1.22, maxW / w), w };
}

/**
 * Renders the digit into the offscreen layer with gradient + moving shine, then composites
 * it onto ctx with a glow. `dy` shifts it vertically (roll transitions), `tint` overrides color.
 */
function drawDigit(ctx, text, { t, index, dy = 0, tint = null, tintK = 0, shine = true, glow = 1 }) {
  if (!text || text === ' ') return;
  const { size, scaleX } = digitMetrics(lctx, text);
  const zoneTop = TOP_H + 1;
  const zoneH = BOT_Y - zoneTop;
  const baseline = zoneTop + (zoneH + DIGIT_H) / 2 + dy;

  lctx.clearRect(0, 0, SIZE, SIZE);
  lctx.save();
  lctx.translate(64, baseline);
  lctx.scale(scaleX, 1);
  lctx.font = `${size}px Anton`;
  lctx.textAlign = 'center';
  lctx.textBaseline = 'alphabetic';
  const g = lctx.createLinearGradient(0, -DIGIT_H, 0, 0);
  const top = tint ? mix('#FFD08A', tint, tintK) : '#FFD08A';
  const mid = tint ? mix(C.orange, tint, tintK) : C.orange;
  const bot = tint ? mix('#C9640A', tint, tintK * 0.8) : '#C9640A';
  g.addColorStop(0, top);
  g.addColorStop(0.5, mid);
  g.addColorStop(1, bot);
  lctx.fillStyle = g;
  lctx.fillText(text, 0, 0);
  lctx.restore();

  if (shine) {
    // Diagonal glint sweeping across; staggered per screen for a left-to-right wave.
    const p = clamp01((t - 0.04 - index * 0.06) / 0.32);
    if (p > 0 && p < 1) {
      const x = -40 + easeInOut(p) * 210;
      lctx.save();
      lctx.globalCompositeOperation = 'source-atop';
      lctx.translate(x, 64);
      lctx.rotate(0.35);
      const sg = lctx.createLinearGradient(-14, 0, 14, 0);
      sg.addColorStop(0, 'rgba(255,255,255,0)');
      sg.addColorStop(0.5, 'rgba(255,250,235,0.75)');
      sg.addColorStop(1, 'rgba(255,255,255,0)');
      lctx.fillStyle = sg;
      lctx.fillRect(-14, -100, 28, 200);
      lctx.restore();
    }
  }

  const breath = 0.5 + 0.5 * Math.sin(t * TAU);
  ctx.save();
  ctx.shadowColor = rgba(tint && tintK > 0.3 ? tint : C.orange, 0.55 * glow);
  ctx.shadowBlur = (8 + 6 * breath) * glow;
  ctx.drawImage(layer, 0, 0);
  ctx.restore();
}

function drawDollar(ctx) {
  ctx.save();
  ctx.font = '26px Anton';
  ctx.fillStyle = rgba(C.orange, 0.85);
  ctx.textAlign = 'left';
  ctx.fillText("$", 3, TOP_H + 29);
  ctx.restore();
}

/** Separator (',' or '.') and unit suffix (k / M / B) hugging the bottom-right corner. */
function drawMarks(ctx, mark, suffix) {
  if (!mark && !suffix) return;
  ctx.save();
  ctx.shadowColor = rgba(C.orange, 0.5);
  ctx.shadowBlur = 6;
  ctx.fillStyle = C.orange;
  const base = BOT_Y - 4;
  if (mark === ',') {
    ctx.font = '40px Anton';
    ctx.textAlign = 'right';
    ctx.fillText(',', SIZE - 2, base - 2);
  } else if (mark === '.') {
    ctx.fillRect(SIZE - 10, base - 10, 8, 8); // square dot matches Anton's blocky look
  }
  if (suffix) {
    ctx.font = suffix === 'k' ? '34px Anton' : '26px Anton';
    ctx.textAlign = 'right';
    ctx.fillStyle = C.gold;
    ctx.fillText(suffix, SIZE - 2, base);
  }
  ctx.restore();
}

// --- footer -------------------------------------------------------------------------

function segmentsWidth(ctx, segs) {
  let w = 0;
  for (const s of segs) w += s.tri || s.dot ? 7 : ctx.measureText(s.t).width;
  return w;
}

function drawSegments(ctx, segs, y) {
  ctx.font = '10px JBM';
  let w = segmentsWidth(ctx, segs);
  if (w > SIZE - 6) {
    fitFont(ctx, segs.map((s) => s.t ?? 'xx').join(''), 'JBM', 10, SIZE - 6);
    w = segmentsWidth(ctx, segs);
  }
  let x = (SIZE - w) / 2;
  for (const s of segs) {
    if (s.dot) {
      ctx.fillStyle = s.dot;
      ctx.beginPath();
      ctx.arc(x + 3, y - 4, 3, 0, TAU);
      ctx.fill();
      x += 7;
    } else if (s.tri) {
      ctx.fillStyle = s.c;
      ctx.beginPath();
      if (s.tri === 'up') { ctx.moveTo(x, y - 1); ctx.lineTo(x + 6, y - 1); ctx.lineTo(x + 3, y - 7); }
      else { ctx.moveTo(x, y - 7); ctx.lineTo(x + 6, y - 7); ctx.lineTo(x + 3, y - 1); }
      ctx.fill();
      x += 7;
    } else {
      ctx.fillStyle = s.c;
      ctx.fillText(s.t, x, y);
      x += ctx.measureText(s.t).width;
    }
  }
}

function drawFooter(ctx, spec, t, pageT = t) {
  hairline(ctx, BOT_Y + 0.5, 0.25);

  // Rotating info pages with a vertical slide between them.
  const pages = spec.pages.filter(Boolean);
  const n = pages.length;
  const slot = (pageT * n) % n;
  const i = Math.floor(slot);
  const local = slot - i;
  const tr = 0.14; // fraction of a slot spent sliding
  const k = local > 1 - tr ? easeInOut((local - (1 - tr)) / tr) : 0;
  const lineH = 14;
  const baseY = 122;

  ctx.save();
  ctx.beginPath();
  ctx.rect(0, BOT_Y + 1, SIZE, 14);
  ctx.clip();
  ctx.textBaseline = 'alphabetic';
  ctx.textAlign = 'left';
  drawSegments(ctx, pages[i], baseY - k * lineH);
  if (k > 0) drawSegments(ctx, pages[(i + 1) % n], baseY + lineH - k * lineH);
  ctx.restore();

  // Page dots
  for (let d = 0; d < n; d++) {
    ctx.fillStyle = d === i ? rgba(C.orange, 0.9) : 'rgba(255,255,255,0.18)';
    ctx.fillRect(SIZE - 4, BOT_Y + 3 + d * 4, 2, 2);
  }

  const by = SIZE - 3;
  if (spec.bar) {
    const { pct, color, marker } = spec.bar;
    ctx.fillStyle = 'rgba(255,255,255,0.08)';
    ctx.fillRect(4, by, SIZE - 8, 2);
    const w = Math.max(1, (SIZE - 8) * pct);
    if (marker) {
      ctx.fillStyle = rgba(color, 0.35);
      ctx.fillRect(4, by, SIZE - 8, 2);
      ctx.fillStyle = C.white;
      ctx.fillRect(4 + w - 1, by - 1, 2, 4);
    } else {
      ctx.fillStyle = color;
      ctx.fillRect(4, by, w, 2);
      // shimmer running along the filled part
      const sx = 4 + ((t * 1.5) % 1) * w;
      const sg = ctx.createLinearGradient(sx - 10, 0, sx + 10, 0);
      sg.addColorStop(0, 'rgba(255,255,255,0)');
      sg.addColorStop(0.5, 'rgba(255,255,255,0.7)');
      sg.addColorStop(1, 'rgba(255,255,255,0)');
      ctx.fillStyle = sg;
      ctx.fillRect(Math.max(4, sx - 10), by, Math.min(20, 4 + w - (sx - 10)), 2);
    }
  } else if (spec.mempoolBlocks) {
    // Projected mempool blocks, the next one pulsing like it's about to be mined.
    const nb = spec.mempoolBlocks;
    const bw = 7, gap = 2;
    const total = nb * bw + (nb - 1) * gap;
    let x = (SIZE - total) / 2;
    for (let b = 0; b < nb; b++) {
      const a = b === 0 ? 0.55 + 0.45 * Math.sin(t * TAU * 2) : 0.75 - b * 0.05;
      ctx.fillStyle = rgba(b === 0 ? C.gold : C.orange, Math.max(0.2, a));
      ctx.fillRect(x, by - 1, bw, 3);
      x += bw + gap;
    }
  }
}

// --- public API ---------------------------------------------------------------------

/**
 * Draw a single frame.
 * opts.roll      { from, to, p, dir }   digit roll transition (p: 0..1, dir: +1 up / -1 down)
 * opts.tint      { color, k }           tint the digit towards a color
 * opts.celebrate p (0..1)               new-block burst
 * opts.pageT     number                 freeze the footer page rotation at this phase
 */
export function drawFrame(ctx, spec, t, opts = {}) {
  drawBackground(ctx, t);

  const header = opts.celebrate != null && opts.celebrate < 0.85
    ? { label: 'NEW', value: 'BLOCK!', labelColor: C.gold, valueColor: C.gold }
    : null;
  drawHeader(ctx, spec, t, header);

  if (spec.dollar) drawDollar(ctx);

  const base = { t, index: spec.index, tint: opts.tint?.color, tintK: opts.tint?.k ?? 0 };
  if (opts.roll) {
    const { from, to, p, dir } = opts.roll;
    const e = easeOutBack(clamp01(p));
    const travel = 96 * dir;
    ctx.save();
    ctx.beginPath();
    ctx.rect(0, TOP_H + 1, SIZE, BOT_Y - TOP_H - 1);
    ctx.clip();
    drawDigit(ctx, from, { ...base, dy: -travel * e, shine: false, tint: null, tintK: 0 });
    drawDigit(ctx, to, { ...base, dy: travel * (1 - e), shine: false });
    ctx.restore();
  } else {
    drawDigit(ctx, spec.digit, base);
  }
  drawMarks(ctx, spec.mark, spec.suffix);

  if (opts.celebrate != null) drawCelebration(ctx, opts.celebrate);

  drawFooter(ctx, spec, t, opts.pageT ?? t);
}

function drawCelebration(ctx, p) {
  // white flash, then two expanding orange rings
  const flash = clamp01(1 - p * 4);
  if (flash > 0) {
    ctx.fillStyle = `rgba(255,236,200,${flash * 0.55})`;
    ctx.fillRect(0, 0, SIZE, SIZE);
  }
  for (const [delay, w] of [[0, 4], [0.18, 2]]) {
    const q = clamp01((p - delay) / 0.6);
    if (q <= 0 || q >= 1) continue;
    ctx.strokeStyle = rgba(C.gold, 1 - q);
    ctx.lineWidth = w * (1 - q) + 1;
    ctx.beginPath();
    ctx.arc(64, 64, 8 + q * 90, 0, TAU);
    ctx.stroke();
  }
  // sparks
  for (let s = 0; s < 12; s++) {
    const a = (s / 12) * TAU + 0.3;
    const r = 14 + easeInOut(clamp01(p / 0.7)) * 60;
    const alpha = clamp01(1 - p * 1.3);
    if (alpha <= 0) continue;
    ctx.fillStyle = rgba(s % 2 ? C.orange : C.gold, alpha);
    ctx.fillRect(64 + Math.cos(a) * r - 1, 64 + Math.sin(a) * r - 1, 2.5, 2.5);
  }
}

export function newCanvas() {
  const c = createCanvas(SIZE, SIZE);
  return { canvas: c, ctx: c.getContext('2d') };
}
