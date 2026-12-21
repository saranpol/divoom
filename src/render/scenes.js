// Full-gate scenes that rotate with the price. Each one draws a 640x128 panorama (all 5 screens)
// from a data snapshot. Every scene is a still picture: no animation, so the gate never shows
// its "loading" screen and gets very little work.
import { ZONES } from '../cdc.js';
import {
  C, S, W, H, clamp, rgba, mix, pano, background, label, fit, bigText, coin, cells, dashH, dashV,
  fmtInt, fmtUsd, fmtFee,
} from './kit.js';

const MONTHS = ['JAN', 'FEB', 'MAR', 'APR', 'MAY', 'JUN', 'JUL', 'AUG', 'SEP', 'OCT', 'NOV', 'DEC'];
const zoneColor = (z) => ZONES[z]?.color ?? C.gray;
const faceOf = (color) => [mix(color, '#ffffff', 0.55), color, mix(color, '#000000', 0.45)];

/** Is x far enough from a bezel (screen edge) for a label of width w starting at x? */
const clearOfBezel = (x, w, pad = 3) => Math.floor((x - pad) / S) === Math.floor((x + w + pad) / S);

// ------------------------------------------------------------------------------------------
// CDC ActionZone (daily)

export function renderCdc(st, daily) {
  if (!daily) return null;
  const color = zoneColor(daily.zone);
  const z = ZONES[daily.zone] ?? ZONES.none;
  const { canvas, ctx } = pano();
  background(ctx, { glow: color, glowA: 0.1 });

  // screen 1: lamp
  label(ctx, 'CDC', 64, 22, { size: 16, bold: true, color: C.cream, align: 'center' });
  label(ctx, 'ACTION ZONE', 64, 34, { size: 8, color: C.gray, align: 'center' });
  ctx.save();
  ctx.shadowColor = color;
  ctx.shadowBlur = 22;
  ctx.fillStyle = color;
  ctx.beginPath();
  ctx.arc(64, 80, 27, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
  ctx.fillStyle = 'rgba(255,255,255,0.35)';
  ctx.beginPath();
  ctx.arc(56, 72, 8, 0, Math.PI * 2);
  ctx.fill();
  label(ctx, '1D', 64, 120, { size: 8, color: C.gray, align: 'center' });

  // screen 2: the zone in big letters, screen 3: how long it has lasted
  const cap = Math.min(64, 118 / Math.max(1, z.label.length * 0.42));
  bigText(ctx, z.label, S + 64, 64 + cap / 2, cap, { maxW: 116, face: faceOf(color) });
  label(ctx, z.action || 'WAIT', S + 64, 112, { size: 16, bold: true, color, align: 'center', glow: 6 });
  const days = daily.zoneBars ?? 0;
  bigText(ctx, String(days), 2 * S + 64, 86, 66, { maxW: 116, face: faceOf(color) });
  label(ctx, days === 1 ? 'DAY' : 'DAYS', 2 * S + 64, 106, { size: 8, color: C.white, align: 'center' });
  if (daily.trend) label(ctx, `${daily.trend === 'bull' ? 'BUY' : 'SELL'} ${daily.trendBars - 1}D AGO`, 2 * S + 64, 120, { size: 8, color: C.gray, align: 'center' });

  // screens 4-5: last 60 daily candles in zone colors with the EMA ribbon
  const n = 60;
  const k = daily.candles.slice(-n), fast = daily.fast.slice(-n), slow = daily.slow.slice(-n), zones = daily.zones.slice(-n);
  const x0 = 392, top = 18, bot = 118, step = 4;
  let lo = Infinity, hi = -Infinity;
  k.forEach((c, i) => { lo = Math.min(lo, c.l, slow[i] ?? Infinity); hi = Math.max(hi, c.h, slow[i] ?? -Infinity); });
  const y = (v) => Math.round(bot - ((v - lo) / (hi - lo || 1)) * (bot - top));
  label(ctx, 'LAST 60D', x0, 12, { size: 8, color: C.gray });
  k.forEach((c, i) => {
    const x = x0 + i * step;
    const col = zoneColor(zones[i]);
    ctx.fillStyle = rgba(col, 0.7);
    ctx.fillRect(x + 1, y(c.h), 1, Math.max(1, y(c.l) - y(c.h)));
    ctx.fillStyle = col;
    const a = y(Math.max(c.o, c.c)), b = y(Math.min(c.o, c.c));
    ctx.fillRect(x, a, 3, Math.max(1, b - a));
  });
  for (const [series, col] of [[slow, C.blue], [fast, C.red]]) {
    ctx.fillStyle = col;
    let prev = null;
    series.forEach((v, i) => {
      if (v == null) return;
      const yy = y(v);
      const x = x0 + i * step;
      if (prev != null) ctx.fillRect(x - 2, Math.min(prev, yy), 4, Math.abs(yy - prev) + 1);
      else ctx.fillRect(x, yy, 2, 1);
      prev = yy;
    });
  }
  return canvas;
}

// ------------------------------------------------------------------------------------------
// Halving countdown

export function renderHalving(st) {
  const hv = st.halving;
  if (!hv?.daysLeft) return null;
  const { canvas, ctx } = pano();
  background(ctx);

  const num = Math.floor(hv.nextHeight / 210_000);
  coin(ctx, 64, 48, 26);
  label(ctx, 'HALVING', 64, 96, { size: 16, bold: true, color: C.cream, align: 'center' });
  label(ctx, `#${num}  IN`, 64, 108, { size: 8, color: C.gray, align: 'center' });

  const digits = String(Math.max(0, Math.round(hv.daysLeft)));
  const n = Math.min(4, digits.length);
  for (let i = 0; i < n; i++) bigText(ctx, digits[i], (i + 1) * S + 64, 100, 82);

  const when = new Date(Date.now() + hv.daysLeft * 86400_000);
  const info = n + 1 <= 4 ? (n + 1) * S : null;
  if (info != null) {
    const cx = info + 64;
    label(ctx, 'DAYS', cx, 34, { size: 16, bold: true, color: C.orange, align: 'center', glow: 6 });
    label(ctx, `~${MONTHS[when.getUTCMonth()]} ${when.getUTCFullYear()}`, cx, 52, { size: 8, color: C.cream, align: 'center' });
    label(ctx, 'BLOCK REWARD', cx, 74, { size: 8, color: C.gray, align: 'center' });
    label(ctx, `${hv.subsidy}`, cx, 88, { size: 8, color: C.white, align: 'center' });
    label(ctx, `> ${hv.subsidy / 2} BTC`, cx, 100, { size: 8, color: C.gold, align: 'center' });
  }
  // epoch progress
  cells(ctx, 6, W - 6, 112, 9, 50, (hv.progress / 100) * 50);
  return canvas;
}

// ------------------------------------------------------------------------------------------
// 4-year weekly chart, colored by the daily CDC zone, with the 200-week MA

const HALVINGS = [1354060800, 1468108800, 1589155200, 1713571200]; // 2012, 2016, 2020, 2024

export function renderChart(st, weekly) {
  if (!weekly?.candles?.length) return null;
  const { canvas, ctx } = pano();
  background(ctx, { glowA: 0.05 });
  const k = weekly.candles, ma = weekly.ma200;
  const n = k.length;
  const x0 = 4, x1 = W - 4, top = 32, bot = 116;
  const step = (x1 - x0) / n;
  const bw = Math.max(1, Math.floor(step) - 1);
  let lo = Infinity, hi = -Infinity;
  k.forEach((c, i) => { lo = Math.min(lo, c.l, ma[i] ?? Infinity); hi = Math.max(hi, c.h, ma[i] ?? -Infinity); });
  const L = Math.log;
  const y = (v) => Math.round(bot - ((L(v) - L(lo)) / (L(hi) - L(lo) || 1)) * (bot - top));
  const xAt = (i) => Math.round(x0 + i * step);

  // year grid
  let prevYear = new Date(k[0].t * 1000).getUTCFullYear();
  k.forEach((c, i) => {
    const yr = new Date(c.t * 1000).getUTCFullYear();
    if (yr !== prevYear) {
      const x = xAt(i);
      dashV(ctx, x, top - 4, bot + 2, 'rgba(255,255,255,0.08)', 2, 3);
      if (clearOfBezel(x + 3, 26)) label(ctx, String(yr), x + 3, 126, { size: 8, color: C.gray });
      prevYear = yr;
    }
  });
  // halvings
  for (const ht of HALVINGS) {
    const i = k.findIndex((c) => c.t + 7 * 86400 > ht);
    if (i <= 0) continue;
    const x = xAt(i);
    dashV(ctx, x, top - 6, bot, rgba(C.orange, 0.7), 3, 2);
    if (clearOfBezel(x + 3, 34)) label(ctx, 'HALVING', x + 3, top - 1, { size: 8, color: C.orange });
  }
  // ATH line
  const ath = weekly.ath;
  if (ath && ath <= hi * 1.01) {
    dashH(ctx, x0, x1, y(ath), rgba(C.cream, 0.35), 2, 3);
    const t = `ATH ${fmtUsd(ath)}`;
    const lx = 3 * S + 6;
    label(ctx, t, lx, y(ath) - 3, { size: 8, color: C.cream });
  }
  // candles
  k.forEach((c, i) => {
    const x = xAt(i);
    const col = c.zone ? zoneColor(c.zone) : c.c >= c.o ? C.green : C.red;
    ctx.fillStyle = rgba(col, 0.75);
    ctx.fillRect(x + Math.floor(bw / 2), y(c.h), 1, Math.max(1, y(c.l) - y(c.h)));
    ctx.fillStyle = col;
    const a = y(Math.max(c.o, c.c)), b = y(Math.min(c.o, c.c));
    ctx.fillRect(x, a, bw, Math.max(1, b - a));
  });
  // 200-week MA
  ctx.fillStyle = C.purple;
  let prev = null, lastMa = null;
  ma.forEach((v, i) => {
    if (v == null) return;
    const yy = y(v), x = xAt(i);
    if (prev != null) ctx.fillRect(x - Math.ceil(step) + 1, Math.min(prev, yy), Math.ceil(step), Math.abs(yy - prev) + 1);
    prev = yy; lastMa = [x, yy];
  });
  if (lastMa && clearOfBezel(lastMa[0] - 44, 40)) label(ctx, '200W MA', lastMa[0] - 44, lastMa[1] + 10, { size: 8, color: C.purple });

  // title + price tag
  label(ctx, 'BTC 4Y', 6, 14, { size: 16, bold: true, color: C.cream });
  label(ctx, 'WEEKLY - CDC 1D COLORS', 6, 25, { size: 8, color: C.gray });
  const last = k[n - 1];
  const tag = `$${fmtInt(last.c)}`;
  ctx.font = '8px SilkB';
  const tw = Math.ceil(ctx.measureText(tag).width) + 6;
  const ty = clamp(y(last.c) - 5, 2, H - 12);
  ctx.fillStyle = C.orange;
  ctx.fillRect(W - tw - 1, ty, tw, 11);
  label(ctx, tag, W - tw + 2, ty + 9, { size: 8, bold: true, color: '#160B00' });
  return canvas;
}

// ------------------------------------------------------------------------------------------
// Estimated liquidation map (a model, for fun: real heatmaps need paid data)

const LEVERAGE = [[10, 0.3], [25, 0.3], [50, 0.25], [100, 0.15]];

/** Leveraged positions opened in each hour (weighted by volume) liquidate at entry*(1 -/+ 1/L).
 *  Levels price has already crossed since then are gone. */
export function liqModel(hourly, price, range = 0.12, bins = 160) {
  const n = hourly.length;
  const minAfter = new Array(n), maxAfter = new Array(n);
  let mn = Infinity, mx = -Infinity;
  for (let i = n - 1; i >= 0; i--) {
    mn = Math.min(mn, hourly[i].l); mx = Math.max(mx, hourly[i].h);
    minAfter[i] = mn; maxAfter[i] = mx;
  }
  const lo = price * (1 - range), hi = price * (1 + range);
  const longs = new Array(bins).fill(0), shorts = new Array(bins).fill(0);
  const bin = (p) => Math.floor(((p - lo) / (hi - lo)) * bins);
  for (let i = 0; i < n - 1; i++) {
    const c = hourly[i];
    const entry = (c.h + c.l + c.c) / 3;
    const usd = c.v * entry;
    for (const [lev, w] of LEVERAGE) {
      const longLiq = entry * (1 - 1 / lev + 0.004);
      const shortLiq = entry * (1 + 1 / lev - 0.004);
      if (longLiq < minAfter[i + 1] && longLiq < price) { const b = bin(longLiq); if (b >= 0 && b < bins) longs[b] += usd * w; }
      if (shortLiq > maxAfter[i + 1] && shortLiq > price) { const b = bin(shortLiq); if (b >= 0 && b < bins) shorts[b] += usd * w; }
    }
  }
  return { longs, shorts, lo, hi, bins };
}

const heat = (k) => {
  const stops = ['#2A1250', '#6A1B9A', '#C2185B', '#FF6D00', '#FFD600', '#FFF59D'];
  const p = clamp(k) * (stops.length - 1);
  const i = Math.min(stops.length - 2, Math.floor(p));
  return mix(stops[i], stops[i + 1], p - i);
};

export function renderLiq(st, liq) {
  if (!liq) return null;
  const { canvas, ctx } = pano();
  background(ctx, { glow: C.purple, glowA: 0.06 });
  const { longs, shorts, lo, hi, bins } = liqModel(liq.hourly, liq.price);
  const all = longs.map((v, i) => v + shorts[i]);
  // light smoothing so single hours don't make lone spikes
  const sm = all.map((_, i) => (all[i - 1] ?? 0) * 0.25 + all[i] * 0.5 + (all[i + 1] ?? 0) * 0.25);
  const max = Math.max(...sm) || 1;
  const bw = W / bins, base = 116, maxH = 80;
  sm.forEach((v, i) => {
    const k = Math.sqrt(v / max);
    const h = Math.round(k * maxH);
    if (h < 1) return;
    const x = Math.round(i * bw);
    for (let yy = 0; yy < h; yy += 2) {
      ctx.fillStyle = heat((yy / maxH) * 0.85 + k * 0.15);
      ctx.fillRect(x, base - yy - 2, Math.ceil(bw) - 1, 2);
    }
  });
  const xOf = (p) => ((p - lo) / (hi - lo)) * W;
  // biggest clusters each side ("magnets")
  const peak = (arr) => arr.reduce((b, v, i) => (v > arr[b] ? i : b), 0);
  const pl = peak(longs.map((_, i) => (i < bins / 2 ? sm[i] : 0)));
  const ps = peak(shorts.map((_, i) => (i >= bins / 2 ? sm[i] : 0)));
  for (const [i, col] of [[pl, C.red], [ps, C.green]]) {
    const p = lo + ((i + 0.5) / bins) * (hi - lo);
    const x = Math.round(i * bw);
    const t = fmtUsd(p);
    const lx = clamp(x - 14, 2, W - 40);
    const ly = Math.max(40, 116 - Math.round(Math.sqrt(sm[i] / max) * 80) - 4);
    if (clearOfBezel(lx, 34)) label(ctx, t, lx, ly, { size: 8, bold: true, color: col });
  }
  // price line
  const px = Math.round(xOf(liq.price));
  dashV(ctx, px, 36, base, C.white, 2, 2);
  const tag = `$${fmtInt(liq.price)}`;
  ctx.font = '8px SilkB';
  const tw = Math.ceil(ctx.measureText(tag).width) + 6;
  ctx.fillStyle = C.white;
  ctx.fillRect(px - tw / 2, 38, tw, 11);
  label(ctx, tag, px - tw / 2 + 3, 47, { size: 8, bold: true, color: '#000' });
  // axis
  for (const pct of [-10, -5, 5, 10]) {
    const p = liq.price * (1 + pct / 100);
    const x = Math.round(xOf(p));
    ctx.fillStyle = 'rgba(255,255,255,0.25)';
    ctx.fillRect(x, base + 1, 1, 3);
    label(ctx, `${pct > 0 ? '+' : ''}${pct}%`, x, 126, { size: 8, color: C.gray, align: 'center' });
  }
  label(ctx, 'LIQ MAP', 6, 14, { size: 16, bold: true, color: C.cream });
  label(ctx, 'LONGS  REKT  BELOW', 6, 25, { size: 8, color: C.red });
  label(ctx, 'SHORTS REKT ABOVE', W - 6, 25, { size: 8, color: C.green, align: 'right' });
  if (liq.oiBtc) label(ctx, `OI ${fmtUsd(liq.oiBtc * liq.price)}`, W - 6, 12, { size: 8, color: C.gray, align: 'right' });
  label(ctx, 'ESTIMATE', 3 * S + 64, 12, { size: 8, color: C.dim, align: 'center' });
  return canvas;
}

// ------------------------------------------------------------------------------------------
// Mempool: the latest block and the next four, mempool.space style

const FEE_STOPS = [[1, '#1E9E64'], [4, '#5DB33A'], [10, '#C9B227'], [25, '#E3862B'], [60, '#E0443A'], [150, '#A33BD6']];
function feeColor(f) {
  if (f == null) return C.gray;
  const v = Math.max(1, f);
  for (let i = 1; i < FEE_STOPS.length; i++) {
    const [a, ca] = FEE_STOPS[i - 1], [b, cb] = FEE_STOPS[i];
    if (v <= b) return mix(ca, cb, (Math.log(v) - Math.log(a)) / (Math.log(b) - Math.log(a)));
  }
  return FEE_STOPS.at(-1)[1];
}

function cube(ctx, x, y, s, color) {
  const d = 10; // depth
  ctx.fillStyle = mix(color, '#ffffff', 0.25); // top
  ctx.beginPath();
  ctx.moveTo(x, y + d); ctx.lineTo(x + d, y); ctx.lineTo(x + s + d, y); ctx.lineTo(x + s, y + d);
  ctx.fill();
  ctx.fillStyle = mix(color, '#000000', 0.35); // side
  ctx.beginPath();
  ctx.moveTo(x + s, y + d); ctx.lineTo(x + s + d, y); ctx.lineTo(x + s + d, y + s); ctx.lineTo(x + s, y + s + d);
  ctx.fill();
  const g = ctx.createLinearGradient(x, y + d, x, y + s + d);
  g.addColorStop(0, mix(color, '#ffffff', 0.08));
  g.addColorStop(1, mix(color, '#000000', 0.2));
  ctx.fillStyle = g;
  ctx.fillRect(x, y + d, s, s);
}

export function renderMempool(st) {
  const proj = st.projected;
  if (!proj?.length || st.height == null) return null;
  const { canvas, ctx } = pano();
  background(ctx, { glowA: 0.05 });
  const s = 92, top = 16;
  // screen 1: the latest mined block
  {
    const x = 8;
    cube(ctx, x, top, s, '#5B3FB8');
    const cx = x + s / 2;
    label(ctx, 'LATEST', cx, top + 24, { size: 8, color: C.cream, align: 'center' });
    const ht = fmtInt(st.height);
    const fs = fit(ctx, ht, 'Anton', 26, s - 8);
    ctx.font = `${fs}px Anton`; ctx.fillStyle = C.white; ctx.textAlign = 'center';
    ctx.fillText(ht, cx, top + 52);
    const ago = st.sinceBlockSec != null ? (st.sinceBlockSec < 60 ? 'JUST NOW' : `${Math.floor(st.sinceBlockSec / 60)} MIN AGO`) : '';
    label(ctx, ago, cx, top + 68, { size: 8, color: C.cream, align: 'center' });
    if (st.tipTxCount) label(ctx, `${fmtInt(st.tipTxCount)} TXS`, cx, top + 80, { size: 8, color: C.white, align: 'center' });
    if (st.tipPool) label(ctx, st.tipPool.slice(0, 14), cx, top + 92, { size: 8, color: C.gold, align: 'center' });
  }
  // screens 2-5: next blocks
  for (let i = 0; i < 4 && i < proj.length; i++) {
    const b = proj[i];
    const x = (i + 1) * S + 8;
    const col = feeColor(b.medianFee);
    cube(ctx, x, top, s, col);
    const cx = x + s / 2;
    label(ctx, i === 0 ? 'NEXT' : `+${i + 1}`, cx, top + 24, { size: 8, color: C.white, align: 'center' });
    const fee = `~${fmtFee(b.medianFee)}`;
    ctx.font = '30px Anton'; ctx.fillStyle = C.white; ctx.textAlign = 'center';
    ctx.fillText(fee, cx, top + 56);
    label(ctx, 'SAT/VB', cx, top + 67, { size: 8, color: C.white, align: 'center' });
    label(ctx, `${fmtFee(b.minFee)}-${fmtFee(b.maxFee)}`, cx, top + 80, { size: 8, color: mix(col, '#ffffff', 0.7), align: 'center' });
    label(ctx, `${fmtInt(b.nTx)} TXS`, cx, top + 92, { size: 8, color: mix(col, '#ffffff', 0.7), align: 'center' });
    label(ctx, `IN ~${(i + 1) * 10} MIN`, x + s / 2 + 5, 125, { size: 8, color: C.gray, align: 'center' });
  }
  label(ctx, 'MINED', 8 + s / 2 + 5, 125, { size: 8, color: C.gray, align: 'center' });
  return canvas;
}

// ------------------------------------------------------------------------------------------
// Fear & Greed

const fgColor = (v) => (v < 25 ? '#FF4D5E' : v < 45 ? '#FF9A3C' : v < 56 ? '#FFE14D' : v < 76 ? '#8BDB5C' : '#2EE07A');

export function renderFearGreed(st) {
  const days = st.fng;
  if (!days?.length) return null;
  const now = days.at(-1);
  const col = fgColor(now.v);
  const { canvas, ctx } = pano();
  background(ctx, { glow: col, glowA: 0.08 });

  // screen 1: gauge made of pixel blocks
  const cx = 64, cy = 92, r = 46;
  label(ctx, 'FEAR & GREED', 64, 16, { size: 8, color: C.gray, align: 'center' });
  const segs = 20;
  for (let i = 0; i < segs; i++) {
    const a = Math.PI + (i + 0.5) * (Math.PI / segs);
    const v = ((i + 0.5) / segs) * 100;
    const on = v <= now.v;
    ctx.fillStyle = on ? fgColor(v) : rgba(fgColor(v), 0.22);
    for (const rr of [r - 8, r - 4, r]) ctx.fillRect(Math.round(cx + Math.cos(a) * rr) - 2, Math.round(cy + Math.sin(a) * rr) - 2, 4, 4);
  }
  const na = Math.PI + (now.v / 100) * Math.PI;
  ctx.strokeStyle = C.white; ctx.lineWidth = 3;
  ctx.beginPath(); ctx.moveTo(cx, cy); ctx.lineTo(cx + Math.cos(na) * (r - 14), cy + Math.sin(na) * (r - 14)); ctx.stroke();
  ctx.fillStyle = C.white; ctx.beginPath(); ctx.arc(cx, cy, 5, 0, Math.PI * 2); ctx.fill();
  label(ctx, 'FEAR', 18, 112, { size: 8, color: '#FF4D5E', align: 'center' });
  label(ctx, 'GREED', 108, 112, { size: 8, color: '#2EE07A', align: 'center' });

  // screens 2-3: the number
  const v = String(now.v);
  if (v.length <= 2) [...v].forEach((d, i) => bigText(ctx, d, (i + 1) * S + 64, 112, 92, { face: faceOf(col) }));
  else bigText(ctx, v, 256, 112, 92, { maxW: 236, face: faceOf(col) });

  // screen 4: words
  const words = now.label.toUpperCase().split(' ');
  words.forEach((w, i) => label(ctx, w, 3 * S + 64, 52 + i * 20 - (words.length - 1) * 10, { size: 16, bold: true, color: col, align: 'center', glow: 6 }));
  const yday = days.at(-2)?.v;
  const avg = Math.round(days.slice(-7).reduce((a, d) => a + d.v, 0) / Math.min(7, days.length));
  if (yday != null) label(ctx, `YESTERDAY ${yday}`, 3 * S + 64, 100, { size: 8, color: C.gray, align: 'center' });
  label(ctx, `7D AVG ${avg}`, 3 * S + 64, 112, { size: 8, color: C.gray, align: 'center' });

  // screen 5: 30 days
  label(ctx, '30 DAYS', 4 * S + 64, 16, { size: 8, color: C.gray, align: 'center' });
  const x0 = 4 * S + 6, bw = 4, base = 118;
  days.slice(-30).forEach((d, i) => {
    const h = Math.round((d.v / 100) * 92);
    ctx.fillStyle = fgColor(d.v);
    ctx.fillRect(x0 + i * bw, base - h, bw - 1, h);
  });
  dashH(ctx, x0, x0 + 30 * bw, base - 46, 'rgba(255,255,255,0.25)', 2, 2);
  return canvas;
}

// ------------------------------------------------------------------------------------------
// 21 million

export function renderSupply(st) {
  if (st.supply == null) return null;
  const { canvas, ctx } = pano();
  background(ctx);
  coin(ctx, 64, 52, 30);
  label(ctx, '21M', 64, 104, { size: 16, bold: true, color: C.cream, align: 'center' });
  label(ctx, 'HARD CAP', 64, 116, { size: 8, color: C.gray, align: 'center' });

  const pct = ((st.supply / 21e6) * 100).toFixed(2); // "95.85"
  const [whole, frac] = pct.split('.');
  [...whole.padStart(2, ' ')].forEach((d, i) => { if (d !== ' ') bigText(ctx, d, (i + 1) * S + 64, 100, 86); });
  bigText(ctx, `.${frac}%`, 3 * S + 64, 76, 50, { maxW: 116 });
  label(ctx, 'MINED', 3 * S + 64, 100, { size: 16, bold: true, color: C.cream, align: 'center' });

  const cx = 4 * S + 64;
  label(ctx, 'BTC MINED', cx, 26, { size: 8, color: C.gray, align: 'center' });
  label(ctx, fmtInt(Math.floor(st.supply)), cx, 40, { size: 8, color: C.white, align: 'center' });
  label(ctx, 'LEFT TO MINE', cx, 66, { size: 8, color: C.gray, align: 'center' });
  label(ctx, fmtInt(Math.ceil(21e6 - st.supply)), cx, 80, { size: 8, color: C.gold, align: 'center' });
  label(ctx, 'LAST ONE ~2140', cx, 100, { size: 8, color: C.gray, align: 'center' });

  cells(ctx, 6, W - 6, 112, 10, 21, st.supply / 1e6);
  return canvas;
}

// ------------------------------------------------------------------------------------------
// Moscow time: sats per dollar, one digit per screen like the price

export function renderMoscow(st) {
  if (!st.satsPerDollar) return null;
  const { canvas, ctx } = pano();
  background(ctx, { glow: C.gold, glowA: 0.07 });
  label(ctx, 'SATS', 64, 40, { size: 16, bold: true, color: C.gold, align: 'center', glow: 6 });
  label(ctx, 'PER', 64, 56, { size: 8, color: C.gray, align: 'center' });
  label(ctx, 'DOLLAR', 64, 76, { size: 16, bold: true, color: C.gold, align: 'center', glow: 6 });
  label(ctx, 'MOSCOW TIME', 64, 104, { size: 8, color: C.gray, align: 'center' });
  label(ctx, '1 BTC = 100M SATS', 64, 116, { size: 8, color: C.dim, align: 'center' });
  const digits = String(st.satsPerDollar).slice(-4).padStart(4, ' ');
  [...digits].forEach((d, i) => {
    if (d !== ' ') bigText(ctx, d, (i + 1) * S + 64, 116, 98, { face: ['#FFF3D6', C.gold, '#B8740E'] });
  });
  return canvas;
}

// ------------------------------------------------------------------------------------------
// News headline

/** Lay words out left to right from x0..x1, never letting a word straddle a screen bezel.
 *  Returns lines of [{ w, x }] or null if it needs more than maxLines lines. */
function bezelLayout(ctx, text, x0, x1, maxLines) {
  const words = text.split(/\s+/).filter(Boolean);
  const space = ctx.measureText(' ').width;
  const lines = [[]];
  let x = x0;
  for (const w of words) {
    const ww = ctx.measureText(w).width;
    for (;;) {
      if (x + ww > x1) {
        if (lines.at(-1).length === 0) return null; // a single word wider than a line
        lines.push([]); x = x0;
        if (lines.length > maxLines) return null;
        continue;
      }
      const a = Math.floor((x - 2) / S), b = Math.floor((x + ww + 2) / S);
      if (a !== b) { x = b * S + 4; continue; } // jump over the bezel
      break;
    }
    lines.at(-1).push({ w, x });
    x += ww + space;
  }
  return lines;
}

function wrap(ctx, text, maxW) {
  const words = text.split(/\s+/);
  const lines = [];
  let line = '';
  for (const w of words) {
    const t = line ? `${line} ${w}` : w;
    if (ctx.measureText(t).width <= maxW || !line) line = t;
    else { lines.push(line); line = w; }
  }
  if (line) lines.push(line);
  return lines;
}

export function renderNews(st, index = 0) {
  const items = st.news;
  if (!items?.length) return null;
  const item = items[index % Math.min(5, items.length)];
  const { canvas, ctx } = pano();
  background(ctx, { glowA: 0.05 });

  label(ctx, 'NEWS', 64, 38, { size: 16, bold: true, color: C.orange, align: 'center', glow: 6 });
  const src = (st.newsSource ?? '').toUpperCase().slice(0, 32);
  ctx.font = '8px Silk';
  wrap(ctx, src, 116).slice(0, 2).forEach((l, i) => label(ctx, l, 64, 60 + i * 11, { size: 8, color: C.gray, align: 'center' }));
  if (item.t) {
    const m = Math.max(0, Math.round((Date.now() / 1000 - item.t) / 60));
    const ago = m < 60 ? `${m} MIN AGO` : m < 1440 ? `${Math.floor(m / 60)}H AGO` : `${Math.floor(m / 1440)}D AGO`;
    label(ctx, ago, 64, 104, { size: 8, color: C.cream, align: 'center' });
  }

  // headline over screens 2-5, as big as fits; no word is cut by a bezel
  const x0 = S + 4, x1 = W - 4;
  let size = 40, lines = null, maxLines = 3;
  for (; size >= 12; size -= 1) {
    ctx.font = `${size}px Anton`;
    maxLines = Math.min(5, Math.floor(120 / (size * 1.1)));
    lines = bezelLayout(ctx, item.title, x0, x1, maxLines);
    if (lines) break;
  }
  if (!lines) return null;
  const lh = size * 1.1;
  const y0 = (H - lines.length * lh) / 2 + size * 0.88;
  ctx.font = `${size}px Anton`;
  ctx.textAlign = 'left';
  lines.forEach((ln, i) => {
    ctx.fillStyle = i === 0 ? C.cream : C.white;
    for (const { w, x } of ln) ctx.fillText(w, x, y0 + i * lh);
  });
  return canvas;
}

// ------------------------------------------------------------------------------------------
// New block found (shown for a few seconds)

export function renderBlock(st) {
  if (st.height == null) return null;
  const { canvas, ctx } = pano();
  background(ctx, { glow: C.gold, glowA: 0.12 });
  cube(ctx, 18, 16, 82, C.orange);
  label(ctx, 'NEW', 18 + 41, 58, { size: 16, bold: true, color: '#1A0D00', align: 'center' });
  label(ctx, 'BLOCK', 18 + 41, 76, { size: 16, bold: true, color: '#1A0D00', align: 'center' });

  label(ctx, 'FOUND!', 18 + 41, 122, { size: 8, bold: true, color: C.gold, align: 'center' });
  // the height in pairs of digits, one pair per screen (no digit sits on a bezel)
  const hs = String(st.height).padStart(6, ' ').slice(-6);
  for (let i = 0; i < 3; i++) bigText(ctx, hs.slice(i * 2, i * 2 + 2).trim(), (i + 1) * S + 64, 106, 84, { maxW: 116 });
  label(ctx, 'BLOCK HEIGHT', 2 * S + 64, 13, { size: 8, color: C.gray, align: 'center' });

  const cx = 4 * S + 64;
  label(ctx, (st.tipPool ?? 'UNKNOWN').slice(0, 14), cx, 30, { size: 8, bold: true, color: C.gold, align: 'center' });
  if (st.tipTxCount) label(ctx, `${fmtInt(st.tipTxCount)} TXS`, cx, 50, { size: 8, color: C.white, align: 'center' });
  if (st.tipFees != null) label(ctx, `FEES ${(st.tipFees / 1e8).toFixed(3)} BTC`, cx, 66, { size: 8, color: C.white, align: 'center' });
  if (st.tipMedianFee != null) label(ctx, `MEDIAN ${fmtFee(st.tipMedianFee)} SAT/VB`, cx, 82, { size: 8, color: C.white, align: 'center' });
  if (st.halving?.blocksLeft != null) label(ctx, `${fmtInt(st.halving.blocksLeft)} TO HALVING`, cx, 104, { size: 8, color: C.gray, align: 'center' });
  return canvas;
}
