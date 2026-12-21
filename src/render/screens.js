// Turns a data snapshot into five declarative screen specs (pure data, no drawing).
// A spec's JSON doubles as its cache key: if the key is unchanged, the screen is not re-sent.
import { ZONES } from '../cdc.js';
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

const seg = (t, c = C.white) => ({ t, c });
const tri = (dir, c) => (dir ? { tri: dir, c } : { t: '', c });

export function buildScreens(st) {
  const { slots, marks, suffix } = priceSlots(st.price);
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

  // CDC ActionZone: daily zone drives the header of screen 1 and the color strip on top of all 5.
  const d1 = ZONES[st.cdc?.d1?.zone ?? 'none'];
  const w1 = ZONES[st.cdc?.w1?.zone ?? 'none'];

  const screens = [
    {
      id: 'price',
      icon: 'live',
      iconColor: d1.color,
      label: 'CDC 1D',
      value: d1.label,
      valueColor: d1.color,
      pages: [
        [seg('24H ', C.gray), tri(arrow(ch), changeColor(ch)), seg(` ${fmtPct(ch)}`, changeColor(ch))],
        [seg('CDC 1W ', C.gray), { dot: w1.color }, seg(` ${w1.label}`, w1.color)],
        [seg(fmtInt(st.satsPerDollar), C.gold), seg(' SATS/$', C.gray)],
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
    mark: marks[i],
    zoneColor: st.cdc?.d1 ? d1.color : null,
    suffix: i === 4 ? suffix : '',
    dollar: i === 0,
  }));
}

export const specKey = (spec) => JSON.stringify(spec);
