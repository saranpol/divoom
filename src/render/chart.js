// Panorama chart across all 5 screens (640x128): daily candles painted in CDC ActionZone colors,
// fast/slow EMA ribbon, buy/sell signals and a live price tag. Each screen gets its own slice.
import { createCanvas } from '@napi-rs/canvas';
import { SIZE } from './draw.js';
import { C } from './screens.js';
import { ZONES } from '../cdc.js';
import { fmtCompact } from './format.js';

const W = SIZE * 5;
const H = SIZE;
const TAU = Math.PI * 2;
const TOP = 22; // plot area
const BOTTOM = 112;
const clamp01 = (x) => Math.max(0, Math.min(1, x));
const easeOut = (x) => 1 - (1 - x) ** 3;

function rgba(hex, a) {
  const n = parseInt(hex.slice(1), 16);
  return `rgba(${(n >> 16) & 255},${(n >> 8) & 255},${n & 255},${a})`;
}

const MONTHS = ['JAN', 'FEB', 'MAR', 'APR', 'MAY', 'JUN', 'JUL', 'AUG', 'SEP', 'OCT', 'NOV', 'DEC'];

/** Static layers that don't change between frames. */
function buildLayers(data) {
  const { candles, fast, slow, zones, signals } = data;
  const n = candles.length;
  const step = W / n;
  let lo = Infinity, hi = -Infinity;
  candles.forEach((k, i) => {
    lo = Math.min(lo, k.l, fast[i] ?? Infinity, slow[i] ?? Infinity);
    hi = Math.max(hi, k.h, fast[i] ?? -Infinity, slow[i] ?? -Infinity);
  });
  const pad = (hi - lo) * 0.06;
  lo -= pad; hi += pad;
  const y = (v) => BOTTOM - ((v - lo) / (hi - lo)) * (BOTTOM - TOP);
  const x = (i) => i * step + step / 2;

  // background
  const bg = createCanvas(W, H);
  const b = bg.getContext('2d');
  b.fillStyle = '#040507';
  b.fillRect(0, 0, W, H);
  b.fillStyle = 'rgba(255,255,255,0.035)';
  for (let yy = 4; yy < H; yy += 8) for (let xx = 4; xx < W; xx += 8) b.fillRect(xx, yy, 1, 1);
  // month grid + labels
  b.font = '8px JBM';
  b.textAlign = 'left';
  let prevMonth = null;
  candles.forEach((k, i) => {
    const m = new Date(k.t * 1000).getUTCMonth();
    if (prevMonth != null && m !== prevMonth) {
      const gx = Math.round(i * step) + 0.5;
      b.fillStyle = 'rgba(255,255,255,0.06)';
      b.fillRect(gx, TOP - 2, 1, BOTTOM - TOP + 4);
      const sx = gx % SIZE;
      if (sx > 2 && sx < SIZE - 20) { // keep labels off the bezels
        b.fillStyle = C.gray;
        b.fillText(MONTHS[m], gx + 3, H - 5);
      }
    }
    prevMonth = m;
  });
  // horizontal price grid
  const span = hi - lo;
  const mag = 10 ** Math.floor(Math.log10(span / 3));
  const gridStep = [1, 2, 5, 10].map((k) => k * mag).find((s) => span / s <= 4);
  b.font = '8px JBM';
  for (let v = Math.ceil(lo / gridStep) * gridStep; v < hi; v += gridStep) {
    const gy = Math.round(y(v)) + 0.5;
    b.fillStyle = 'rgba(255,255,255,0.05)';
    b.fillRect(0, gy, W, 1);
    b.fillStyle = 'rgba(125,133,144,0.8)';
    b.fillText(fmtCompact(v), 3, gy - 2);
  }

  // chart: ribbon + EMAs + candles + signals
  const chart = createCanvas(W, H);
  const c = chart.getContext('2d');
  for (let i = 1; i < n; i++) {
    if (fast[i] == null || slow[i] == null || fast[i - 1] == null) continue;
    c.fillStyle = fast[i] > slow[i] ? 'rgba(46,224,122,0.13)' : 'rgba(255,77,94,0.13)';
    c.beginPath();
    c.moveTo(x(i - 1), y(fast[i - 1]));
    c.lineTo(x(i), y(fast[i]));
    c.lineTo(x(i), y(slow[i]));
    c.lineTo(x(i - 1), y(slow[i - 1]));
    c.fill();
  }
  const line = (arr, color) => {
    c.strokeStyle = color;
    c.lineWidth = 1.5;
    c.beginPath();
    let started = false;
    arr.forEach((v, i) => {
      if (v == null) return;
      started ? c.lineTo(x(i), y(v)) : c.moveTo(x(i), y(v));
      started = true;
    });
    c.stroke();
  };
  line(slow, '#4C8DFF');
  line(fast, '#FF4D5E');

  const body = Math.max(1, Math.floor(step * 0.62));
  candles.forEach((k, i) => {
    const col = ZONES[zones[i]]?.color ?? C.gray;
    const cx = Math.round(x(i));
    c.fillStyle = col;
    c.fillRect(cx, Math.round(y(k.h)), 1, Math.max(1, Math.round(y(k.l) - y(k.h))));
    const top = Math.round(y(Math.max(k.o, k.c)));
    const bh = Math.max(1, Math.round(y(Math.min(k.o, k.c))) - top);
    c.fillRect(cx - Math.floor(body / 2), top, body, bh);
  });
  signals.forEach((s, i) => {
    if (!s) return;
    const cx = x(i);
    c.fillStyle = s === 'buy' ? ZONES.green.color : ZONES.red.color;
    c.beginPath();
    if (s === 'buy') { const yy = y(candles[i].l) + 4; c.moveTo(cx, yy); c.lineTo(cx - 3, yy + 5); c.lineTo(cx + 3, yy + 5); }
    else { const yy = y(candles[i].h) - 4; c.moveTo(cx, yy); c.lineTo(cx - 3, yy - 5); c.lineTo(cx + 3, yy - 5); }
    c.fill();
  });

  return { bg, chart, x, y, step, lo, hi };
}

function drawHeader(ctx, data, state) {
  const zone = ZONES[data.zone];
  const hi = Math.max(...data.candles.map((k) => k.h));
  const lo = Math.min(...data.candles.map((k) => k.l));
  const first = data.candles[0].c;
  const last = data.candles[data.candles.length - 1].c;
  const chg = ((last - first) / first) * 100;
  ctx.textBaseline = 'alphabetic';
  ctx.textAlign = 'left';

  // screen 1: pair + timeframe
  ctx.font = '11px JBMX';
  ctx.fillStyle = C.white;
  ctx.fillText('BTC/USD', 5, 14);
  ctx.font = '9px JBMX';
  ctx.fillStyle = C.orange;
  ctx.fillText('1D', 62, 14);
  ctx.fillStyle = C.gray;
  ctx.fillText(`${data.candles.length}D`, 82, 14);
  // screen 2: indicator name
  ctx.font = '9px JBMX';
  ctx.fillStyle = C.gray;
  ctx.fillText('CDC ACTIONZONE', SIZE + 5, 14);
  // screen 3/4: range
  const pair = (sx, k, v, col) => {
    ctx.font = '9px JBMX';
    ctx.fillStyle = C.gray;
    ctx.fillText(k, sx, 14);
    const kw = ctx.measureText(k).width;
    ctx.font = '11px JBM';
    ctx.fillStyle = col;
    ctx.fillText(v, sx + kw + 4, 14);
  };
  pair(SIZE * 2 + 5, 'HIGH', fmtCompact(hi), C.white);
  pair(SIZE * 2 + 70, 'LOW', fmtCompact(lo), C.white);
  pair(SIZE * 3 + 5, 'CHG', `${chg >= 0 ? '+' : ''}${chg.toFixed(1)}%`, chg >= 0 ? C.green : C.red);
  // screen 5: zone badge
  const badge = `${zone.label} ${zone.action}`.trim();
  ctx.font = '10px JBMX';
  const bw = ctx.measureText(badge).width + 10;
  const bx = W - 4 - bw;
  ctx.fillStyle = zone.color;
  ctx.beginPath();
  ctx.roundRect(bx, 4, bw, 13, 3);
  ctx.fill();
  ctx.fillStyle = '#050505';
  ctx.fillText(badge, bx + 5, 14);
  if (data.zoneBars) {
    ctx.font = '9px JBM';
    ctx.fillStyle = C.gray;
    ctx.textAlign = 'right';
    ctx.fillText(`${data.zoneBars}D`, bx - 4, 14);
    ctx.textAlign = 'left';
  }
  // header hairline tinted with the zone color
  const g = ctx.createLinearGradient(0, 0, W, 0);
  g.addColorStop(0, rgba(zone.color, 0.05));
  g.addColorStop(1, rgba(zone.color, 0.5));
  ctx.fillStyle = g;
  ctx.fillRect(0, 18, W, 1);
}

/**
 * Render the chart animation, returned as 5 per-screen frame lists.
 * Each screen draws its own slice left-to-right in the first part of the loop; because the
 * gate receives the screens one after another, the reveal travels across the whole gate.
 */
export function renderChart(data, state, { frames = 36, frameMs = 140 } = {}) {
  const L = buildLayers(data);
  const pano = createCanvas(W, H);
  const p = pano.getContext('2d');
  const tiles = Array.from({ length: 5 }, () => createCanvas(SIZE, SIZE));
  const out = Array.from({ length: 5 }, () => []);
  const lastI = data.candles.length - 1;
  const lastX = L.x(lastI);
  const lastY = L.y(data.candles[lastI].c);
  const zone = ZONES[data.zone];

  for (let f = 0; f < frames; f++) {
    const t = f / frames;
    const reveal = easeOut(clamp01(t / 0.3));
    p.drawImage(L.bg, 0, 0);
    drawHeader(p, data, state);

    // reveal each screen's slice from its left edge
    for (let s = 0; s < 5; s++) {
      const w = Math.ceil(SIZE * reveal);
      if (w <= 0) continue;
      p.drawImage(L.chart, s * SIZE, 0, w, H, s * SIZE, 0, w, H);
      if (reveal < 1) { // glowing pen tip
        p.fillStyle = rgba(C.gold, 0.5);
        p.fillRect(s * SIZE + w - 1, TOP, 2, BOTTOM - TOP);
      }
    }

    if (reveal >= 1) {
      // soft light sweeping across each screen
      const sp = clamp01((t - 0.35) / 0.5);
      if (sp > 0 && sp < 1) {
        for (let s = 0; s < 5; s++) {
          const sx = s * SIZE + sp * (SIZE + 40) - 20;
          const g = p.createLinearGradient(sx - 16, 0, sx + 16, 0);
          g.addColorStop(0, 'rgba(255,255,255,0)');
          g.addColorStop(0.5, 'rgba(255,240,220,0.06)');
          g.addColorStop(1, 'rgba(255,255,255,0)');
          p.fillStyle = g;
          p.fillRect(sx - 16, TOP, 32, BOTTOM - TOP);
        }
      }
      // live price: dashed line, pulsing dot, tag
      p.save();
      p.setLineDash([3, 3]);
      p.lineDashOffset = -t * 24;
      p.strokeStyle = rgba(C.orange, 0.7);
      p.lineWidth = 1;
      p.beginPath();
      p.moveTo(SIZE * 4, Math.round(lastY) + 0.5);
      p.lineTo(W, Math.round(lastY) + 0.5);
      p.stroke();
      p.restore();
      const pulse = (t * 3) % 1;
      p.strokeStyle = rgba(zone.color, 1 - pulse);
      p.lineWidth = 1.5;
      p.beginPath();
      p.arc(lastX, lastY, 2 + pulse * 8, 0, TAU);
      p.stroke();
      p.fillStyle = zone.color;
      p.beginPath();
      p.arc(lastX, lastY, 2.5, 0, TAU);
      p.fill();
    }
    // price tag on the right edge
    const tag = fmtCompact(data.candles[lastI].c);
    p.font = '10px JBMX';
    const tw = p.measureText(tag).width + 8;
    const ty = Math.max(TOP, Math.min(BOTTOM - 12, lastY - 6));
    p.fillStyle = C.orange;
    p.fillRect(W - tw - 2, ty, tw, 12);
    p.fillStyle = '#050505';
    p.textAlign = 'left';
    p.fillText(tag, W - tw + 2, ty + 9.5);

    for (let s = 0; s < 5; s++) {
      const tc = tiles[s].getContext('2d');
      tc.drawImage(pano, s * SIZE, 0, SIZE, SIZE, 0, 0, SIZE, SIZE);
      out[s].push({ jpeg: tiles[s].encodeSync('jpeg', 92), rgba: tc.getImageData(0, 0, SIZE, SIZE).data });
    }
  }
  return out.map((fr) => ({ frames: fr, frameMs, kind: 'chart' }));
}
