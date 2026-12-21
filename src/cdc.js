// CDC ActionZone V3 2020 (Chaloke.com / piriya33), ported from the open Pine Script source:
// https://www.tradingview.com/script/rGpAOoLi-CDC-ActionZone-V3-2020/
// Defaults: source = close, Fast EMA 12, Slow EMA 26, smoothing 1.
//
//   Green  = Bull and price > Fast              buy
//   Blue   = Bear and price > Fast and > Slow   pre-buy 2
//   Aqua   = Bear and price > Fast and < Slow   pre-buy 1
//   Red    = Bear and price < Fast              sell
//   Orange = Bull and price < Fast and < Slow   pre-sell 2
//   Yellow = Bull and price < Fast and > Slow   pre-sell 1
// Buy on the first green bar, sell on the first red bar.

export const ZONES = {
  green: { color: '#2EE07A', label: 'GREEN', th: 'เขียว', action: 'BUY' },
  blue: { color: '#4C8DFF', label: 'BLUE', th: 'น้ำเงิน', action: 'PRE-BUY' },
  aqua: { color: '#3FE0E0', label: 'AQUA', th: 'ฟ้า', action: 'PRE-BUY' },
  red: { color: '#FF4D5E', label: 'RED', th: 'แดง', action: 'SELL' },
  orange: { color: '#FF9A3C', label: 'ORANGE', th: 'ส้ม', action: 'PRE-SELL' },
  yellow: { color: '#FFE14D', label: 'YELLOW', th: 'เหลือง', action: 'PRE-SELL' },
  none: { color: '#7D8590', label: '—', th: '—', action: '' },
};

/** Pine's ta.ema: seeded with the SMA of the first `n` values. */
export function ema(values, n) {
  const out = new Array(values.length).fill(null);
  const a = 2 / (n + 1);
  let prev = null;
  let sum = 0;
  for (let i = 0; i < values.length; i++) {
    if (prev == null) {
      sum += values[i];
      if (i === n - 1) prev = sum / n;
      else continue;
    } else {
      prev = a * values[i] + (1 - a) * prev;
    }
    out[i] = prev;
  }
  return out;
}

export function zoneOf(price, fast, slow) {
  if (fast == null || slow == null) return 'none';
  const bull = fast > slow;
  const bear = fast < slow;
  if (bull && price > fast) return 'green';
  if (bear && price > fast && price > slow) return 'blue';
  if (bear && price > fast && price < slow) return 'aqua';
  if (bear && price < fast) return 'red';
  if (bull && price < fast && price < slow) return 'orange';
  if (bull && price < fast && price > slow) return 'yellow';
  return 'none';
}

/**
 * candles: [{ t, o, h, l, c }] oldest first. The last candle may be the live, unfinished one,
 * exactly like the indicator on a live TradingView chart.
 */
export function actionZone(candles, { fast = 12, slow = 26 } = {}) {
  const closes = candles.map((k) => k.c);
  const f = ema(closes, fast);
  const s = ema(closes, slow);
  const zones = closes.map((c, i) => zoneOf(c, f[i], s[i]));

  // Signals: first green bar after a non-green bar = buy; first red after non-red = sell.
  // Like the script, a buy only counts while bearish (and vice versa).
  const signals = new Array(zones.length).fill(null);
  let state = null; // 'bull' | 'bear'
  let stateSince = null;
  for (let i = 1; i < zones.length; i++) {
    const buyCond = zones[i] === 'green' && zones[i - 1] !== 'green';
    const sellCond = zones[i] === 'red' && zones[i - 1] !== 'red';
    if (buyCond && state !== 'bull') { if (state) signals[i] = 'buy'; state = 'bull'; stateSince = i; }
    if (sellCond && state !== 'bear') { if (state) signals[i] = 'sell'; state = 'bear'; stateSince = i; }
  }

  const last = zones.length - 1;
  let zoneSince = last;
  while (zoneSince > 0 && zones[zoneSince - 1] === zones[last]) zoneSince--;

  return {
    zone: zones[last],
    zoneBars: last - zoneSince + 1, // how many bars the current color has lasted
    trend: state, // 'bull' after a buy signal, 'bear' after a sell signal
    trendBars: stateSince == null ? null : last - stateSince + 1,
    fast: f[last],
    slow: s[last],
    series: { fast: f, slow: s, zones, signals },
  };
}
