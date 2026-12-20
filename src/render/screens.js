// Turns a data snapshot into five declarative screen specs (pure data, no drawing).
// A spec's JSON doubles as its cache key: if the key is unchanged, the screen is not re-sent.
import { fmtInt, fmtCompact, fmtHashrate, fmtAgo, fmtDays, fmtPct, fmtFee } from './format.js';

export const C = {
  orange: '#F7931A',
  gold: '#FFC46B',
  white: '#F2F4F7',
  gray: '#7D8590',
  dim: '#4A5059',
  green: '#2EE07A',
  red: '#FF4D5E',
  amber: '#FFB020',
  blue: '#5CC8FF',
  purple: '#B98CFF',
};

/** Fee level color: cheap blocks are green, a hot mempool goes red. */
const feeColor = (f) => (f == null ? C.gray : f <= 5 ? C.green : f <= 20 ? C.amber : f <= 60 ? C.orange : C.red);
const changeColor = (p) => (p == null ? C.gray : p >= 0 ? C.green : C.red);
const arrow = (p) => (p == null ? null : p >= 0 ? 'up' : 'down');

/** Split the price into 5 screen slots. Extra leading digits share screen 0. */
export function priceDigits(price) {
  if (price == null) return { slots: ['-', '-', '-', '-', '-'], commaSlot: -1 };
  const s = String(Math.floor(price));
  let slots;
  if (s.length >= 5) slots = [s.slice(0, s.length - 4), ...s.slice(-4)];
  else slots = [...'$'.padEnd(5 - s.length, ' '), ...s].slice(0, 5); // < $10k: lead with "$"
  // Thousands separator follows slot 1: slots 2-4 always hold the last three digits.
  return { slots, commaSlot: s.length >= 4 ? 1 : -1 };
}

const seg = (t, c = C.white) => ({ t, c });
const tri = (dir, c) => (dir ? { tri: dir, c } : { t: '', c });

export function buildScreens(st) {
  const { slots, commaSlot } = priceDigits(st.price);
  const ch = st.change24h;
  const fees = st.fees ?? {};
  const diff = st.difficulty ?? {};
  const hv = st.halving ?? {};

  const range =
    st.high24h && st.low24h && st.high24h > st.low24h
      ? Math.min(1, Math.max(0, (st.price - st.low24h) / (st.high24h - st.low24h)))
      : null;

  const since = st.sinceBlockSec;
  // Bars are quantized so tiny moves don't count as a content change.
  const q = (x, steps = 40) => Math.round(x * steps) / steps;
  const blockBar = since == null ? null : q(Math.min(1, since / 600), 20);

  const screens = [
    {
      id: 'price',
      icon: 'live',
      iconColor: changeColor(ch),
      label: 'LIVE',
      value: 'BTC/USD',
      valueColor: C.gray,
      pages: [
        [seg('24H ', C.gray), tri(arrow(ch), changeColor(ch)), seg(` ${fmtPct(ch)}`, changeColor(ch))],
        [seg(fmtInt(st.satsPerDollar), C.gold), seg(' SATS/$', C.gray)],
        [seg('H ', C.gray), seg(fmtCompact(st.high24h)), seg('  L ', C.gray), seg(fmtCompact(st.low24h))],
      ],
      bar: range == null ? null : { pct: q(range), color: C.orange, marker: true },
    },
    {
      id: 'block',
      icon: 'cube',
      iconColor: C.orange,
      label: 'BLOCK',
      value: fmtInt(st.height),
      valueColor: C.white,
      pages: [
        [seg(fmtAgo(since), since != null && since > 1200 ? C.red : C.white)],
        [seg('BY ', C.gray), seg((st.tipPool ?? 'UNKNOWN').toUpperCase().slice(0, 14))],
        [seg(fmtInt(st.tipTxCount), C.white), seg(' TXS', C.gray)],
      ],
      bar: blockBar == null ? null : { pct: blockBar, color: since > 900 ? C.red : C.orange },
    },
    {
      id: 'fees',
      icon: 'bars',
      iconColor: feeColor(fees.fast),
      label: 'FEE',
      value: `${fmtFee(fees.fast)} sat/vB`,
      valueColor: feeColor(fees.fast),
      pages: [
        [
          seg('H', C.gray), seg(fmtFee(fees.fast), feeColor(fees.fast)),
          seg(' M', C.gray), seg(fmtFee(fees.halfHour), feeColor(fees.halfHour)),
          seg(' L', C.gray), seg(fmtFee(fees.hour), feeColor(fees.hour)),
        ],
        [seg(fmtCompact(st.mempool?.count), C.white), seg(' TX IN POOL', C.gray)],
        [seg(st.mempool ? (st.mempool.vsize / 1e6).toFixed(0) : '—', C.white), seg(' vMB', C.gray), seg(' ~', C.gray),
          seg(st.mempool ? String(Math.ceil(st.mempool.vsize / 1e6)) : '—', C.gold), seg(' BLK', C.gray)],
      ],
      bar: null,
      mempoolBlocks: st.mempool ? Math.min(12, Math.ceil(st.mempool.vsize / 1e6)) : 0,
    },
    {
      id: 'hash',
      icon: 'wave',
      iconColor: C.orange,
      label: 'HASH',
      value: fmtHashrate(st.hashrate),
      valueColor: C.white,
      pages: [
        [seg('DIFF ', C.gray), tri(arrow(diff.change), changeColor(diff.change)), seg(` ${fmtPct(diff.change)}`, changeColor(diff.change))],
        [seg('ADJ IN ', C.gray), seg(fmtInt(diff.remainingBlocks)), seg(' BLK', C.gray)],
        [seg('EPOCH ', C.gray), seg(diff.progress != null ? `${diff.progress.toFixed(1)}%` : '—', C.gold)],
      ],
      bar: diff.progress == null ? null : { pct: diff.progress / 100, color: C.gold },
    },
    {
      id: 'nodes',
      icon: 'nodes',
      iconColor: C.orange,
      label: 'NODES',
      value: fmtInt(st.nodes),
      valueColor: C.white,
      pages: [
        [seg('HALVING ', C.gray), seg(fmtDays(hv.daysLeft), C.gold)],
        [seg('LN ', C.gray), seg(fmtInt(st.lnNodes)), seg(' NODES', C.gray)],
        [seg('SUBSIDY ', C.gray), seg(hv.subsidy != null ? String(hv.subsidy) : '—'), seg(' BTC', C.gray)],
      ],
      bar: hv.progress == null ? null : { pct: hv.progress / 100, color: C.orange },
    },
  ];

  return screens.map((s, i) => ({
    ...s,
    index: i,
    digit: slots[i],
    comma: i === commaSlot,
    dollar: i === 0 && slots[0] !== '$',
  }));
}

export const specKey = (spec) => JSON.stringify(spec);
