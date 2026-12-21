// Drawing toolkit shared by every scene: fonts, palette, the 640x128 panorama (5 screens side
// by side), the big 3D digits and small pixel-font labels.
import { createCanvas, GlobalFonts } from '@napi-rs/canvas';
import { join } from 'node:path';
import { ROOT } from '../config.js';

const FONTS = join(ROOT, 'assets', 'fonts');
GlobalFonts.registerFromPath(join(FONTS, 'Anton-Regular.ttf'), 'Anton');
GlobalFonts.registerFromPath(join(FONTS, 'JetBrainsMono-Bold.ttf'), 'JBM');
GlobalFonts.registerFromPath(join(FONTS, 'JetBrainsMono-ExtraBold.ttf'), 'JBMX');
GlobalFonts.registerFromPath(join(FONTS, 'Silkscreen-Regular.ttf'), 'Silk');
GlobalFonts.registerFromPath(join(FONTS, 'Silkscreen-Bold.ttf'), 'SilkB');

export const S = 128; // one screen
export const W = S * 5; // the whole gate
export const H = S;

export const C = {
  bg: '#060504',
  orange: '#F7931A',
  gold: '#FFC46B',
  cream: '#FFE3B0',
  deep: '#8A4207',
  white: '#F2F4F7',
  gray: '#8A8F98',
  dim: '#3A3530',
  green: '#2EE07A',
  red: '#FF4D5E',
  amber: '#FFB020',
  blue: '#4C8DFF',
  purple: '#9B6BFF',
};

export const clamp = (x, a = 0, b = 1) => Math.max(a, Math.min(b, x));

export function hexToRgb(h) {
  const n = parseInt(h.slice(1), 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}
export const rgba = (h, a) => `rgba(${hexToRgb(h).join(',')},${a})`;
export function mix(a, b, k) {
  const A = hexToRgb(a), B = hexToRgb(b);
  return `#${A.map((v, i) => Math.round(v + (B[i] - v) * clamp(k)).toString(16).padStart(2, '0')).join('')}`;
}

export function pano() {
  const canvas = createCanvas(W, H);
  return { canvas, ctx: canvas.getContext('2d') };
}

/** Cut the panorama into five 128x128 JPEGs, left to right. */
export function slice(canvas, quality = 90) {
  const out = [];
  for (let i = 0; i < 5; i++) {
    const c = createCanvas(S, S);
    c.getContext('2d').drawImage(canvas, i * S, 0, S, S, 0, 0, S, S);
    out.push(c.encodeSync('jpeg', quality));
  }
  return out;
}

/** Near-black with a warm glow on each screen and a faint LED dot grid. */
export function background(ctx, { glow = C.orange, glowA = 0.09, dots = true } = {}) {
  ctx.fillStyle = C.bg;
  ctx.fillRect(0, 0, W, H);
  for (let i = 0; i < 5; i++) {
    const g = ctx.createRadialGradient(i * S + 64, 70, 6, i * S + 64, 70, 92);
    g.addColorStop(0, rgba(glow, glowA));
    g.addColorStop(1, rgba(glow, 0));
    ctx.fillStyle = g;
    ctx.fillRect(i * S, 0, S, S);
  }
  if (dots) {
    ctx.fillStyle = 'rgba(255,255,255,0.03)';
    for (let y = 3; y < H; y += 6) for (let x = 3; x < W; x += 6) ctx.fillRect(x, y, 1, 1);
  }
}

/** Small label in the Silkscreen pixel font. Sizes that are multiples of 8 stay crisp. */
export function label(ctx, text, x, y, { size = 8, color = C.gray, align = 'left', bold = false, glow = 0 } = {}) {
  ctx.save();
  ctx.font = `${size}px ${bold ? 'SilkB' : 'Silk'}`;
  ctx.textAlign = align;
  ctx.textBaseline = 'alphabetic';
  if (glow) { ctx.shadowColor = rgba(color.startsWith('#') ? color : C.orange, 0.6); ctx.shadowBlur = glow; }
  ctx.fillStyle = color;
  ctx.fillText(String(text).toUpperCase(), Math.round(x), Math.round(y));
  ctx.restore();
}

/** Largest font size (<= max) at which `text` fits in maxW. */
export function fit(ctx, text, family, max, maxW, min = 6) {
  let s = max;
  for (; s > min; s -= 1) {
    ctx.font = `${s}px ${family}`;
    if (ctx.measureText(text).width <= maxW) break;
  }
  return s;
}

let antonCap = null;
/** Anton font size whose cap height is `px`. */
export function antonSize(ctx, px) {
  if (!antonCap) {
    ctx.save();
    ctx.font = '100px Anton';
    antonCap = ctx.measureText('0').actualBoundingBoxAscent / 100;
    ctx.restore();
  }
  return px / antonCap;
}

const layer = createCanvas(W, H);
const lctx = layer.getContext('2d');

/**
 * Big 3D digit/word: extruded body, bitcoin-orange gradient face, LED scanlines, glossy top and a
 * soft glow. `cx` is the center, `base` the baseline, `cap` the cap height in px.
 * opts.maxW squeezes it to fit, opts.stretch widens single characters (reads better far away),
 * opts.tint/tintK pull the colors towards another color (green/red flash).
 */
export function bigText(ctx, text, cx, base, cap, opts = {}) {
  if (!text) return;
  const { maxW = 118, stretch = text.length === 1 ? 1.24 : 1, tint = null, tintK = 0, depth = 4, glow = 1, face = null } = opts;
  const size = antonSize(ctx, cap);
  lctx.clearRect(0, 0, W, H);
  lctx.save();
  lctx.font = `${size}px Anton`;
  const w = lctx.measureText(text).width;
  const sx = Math.min(stretch, maxW / w);
  lctx.translate(cx, base);
  lctx.scale(sx, 1);
  lctx.textAlign = 'center';
  lctx.textBaseline = 'alphabetic';
  const T = (c) => (tint ? mix(c, tint, tintK) : c);
  const f = face ?? [C.cream, C.orange, '#C45F08'];
  // extrusion (a darker copy stepped down-right)
  for (let d = depth; d >= 1; d--) {
    lctx.fillStyle = T(mix('#2A1402', f[2], 0.5 - d * 0.08));
    lctx.fillText(text, d * 0.6, d);
  }
  const g = lctx.createLinearGradient(0, -cap, 0, 0);
  g.addColorStop(0, T(f[0]));
  g.addColorStop(0.45, T(f[1]));
  g.addColorStop(1, T(f[2]));
  lctx.fillStyle = g;
  lctx.fillText(text, 0, 0);
  lctx.restore();

  // LED scanlines + glossy top, only on the glyphs
  lctx.save();
  lctx.globalCompositeOperation = 'source-atop';
  lctx.fillStyle = 'rgba(0,0,0,0.16)';
  for (let y = 0; y < H; y += 3) lctx.fillRect(0, y, W, 1);
  const top = base - cap;
  const gl = lctx.createLinearGradient(0, top, 0, top + cap * 0.35);
  gl.addColorStop(0, 'rgba(255,255,255,0.35)');
  gl.addColorStop(1, 'rgba(255,255,255,0)');
  lctx.fillStyle = gl;
  lctx.fillRect(0, top - 2, W, cap * 0.35 + 2);
  lctx.restore();

  ctx.save();
  ctx.shadowColor = rgba(tint && tintK > 0.3 ? tint : (face ? face[1] : C.orange), 0.55 * glow);
  ctx.shadowBlur = 16 * glow;
  ctx.drawImage(layer, 0, 0);
  ctx.restore();
}

/** Bitcoin coin: orange disc with a tilted white B and its two bars. */
export function coin(ctx, cx, cy, r) {
  ctx.save();
  ctx.shadowColor = rgba(C.orange, 0.6);
  ctx.shadowBlur = 14;
  ctx.fillStyle = C.orange;
  ctx.beginPath();
  ctx.arc(cx, cy, r, 0, Math.PI * 2);
  ctx.fill();
  ctx.shadowBlur = 0;
  ctx.translate(cx, cy);
  ctx.rotate(0.24);
  ctx.fillStyle = '#fff';
  const s = r / 22;
  ctx.font = `${30 * s}px Anton`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('B', 0, 1.5 * s);
  ctx.fillRect(-4 * s, -17 * s, 2.4 * s, 5 * s);
  ctx.fillRect(1.6 * s, -17 * s, 2.4 * s, 5 * s);
  ctx.fillRect(-4 * s, 12 * s, 2.4 * s, 5 * s);
  ctx.fillRect(1.6 * s, 12 * s, 2.4 * s, 5 * s);
  ctx.restore();
}

/** Pixel progress bar made of square cells across [x0, x1]. */
export function cells(ctx, x0, x1, y, h, count, filled, { on = C.orange, off = '#1C1712', head = C.cream, gap = 2 } = {}) {
  const cw = (x1 - x0 - gap * (count - 1)) / count;
  for (let i = 0; i < count; i++) {
    const x = Math.round(x0 + i * (cw + gap));
    const k = clamp(filled - i);
    ctx.fillStyle = k >= 1 ? on : k > 0 ? head : off;
    ctx.fillRect(x, y, Math.max(1, Math.round(cw)), h);
  }
}

/** Dashed horizontal line. */
export function dashH(ctx, x0, x1, y, color, dash = 3, gapLen = 3) {
  ctx.fillStyle = color;
  for (let x = x0; x < x1; x += dash + gapLen) ctx.fillRect(Math.round(x), Math.round(y), Math.min(dash, x1 - x), 1);
}
export function dashV(ctx, x, y0, y1, color, dash = 3, gapLen = 3) {
  ctx.fillStyle = color;
  for (let y = y0; y < y1; y += dash + gapLen) ctx.fillRect(Math.round(x), Math.round(y), 1, Math.min(dash, y1 - y));
}

export const fmtInt = (n) => (n == null ? '-' : Math.round(n).toLocaleString('en-US'));
export function fmtUsd(n) {
  if (n == null) return '-';
  if (n >= 1e9) return `$${(n / 1e9).toFixed(n >= 1e10 ? 0 : 1)}B`;
  if (n >= 1e6) return `$${(n / 1e6).toFixed(n >= 1e7 ? 0 : 1)}M`;
  if (n >= 1e4) return `$${(n / 1e3).toFixed(n >= 1e5 ? 0 : 1)}K`;
  return `$${fmtInt(n)}`;
}
export function fmtFee(f) {
  if (f == null) return '-';
  if (f < 10 && !Number.isInteger(f)) return f.toFixed(1).replace(/\.0$/, '');
  return String(Math.round(f));
}
