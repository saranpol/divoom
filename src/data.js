// Collects live Bitcoin data from public APIs (or your own mempool instance).
// Every source refreshes on its own interval and keeps its last good value on failure.
import { config } from './config.js';
import { actionZone } from './cdc.js';

const UA = { 'User-Agent': 'divoom-btc-gate/1.0', Accept: 'application/json' };

async function getJson(url) {
  const res = await fetch(url, { headers: UA, signal: AbortSignal.timeout(8000), redirect: 'follow' });
  if (!res.ok) throw new Error(`${res.status} ${url}`);
  return res.json();
}

const M = () => config.mempoolApi; // read live: it can change from the setup page

// --- individual sources -----------------------------------------------------------

/** Try each source in order and return the first that works. No API keys anywhere. */
async function firstOf(name, tries) {
  let lastErr;
  for (const fn of tries) {
    try { return await fn(); } catch (e) { lastErr = e; }
  }
  throw new Error(`${name}: every source failed (${lastErr?.message})`);
}

function fetchPrice() {
  return firstOf('price', [
    async () => {
      const s = await getJson('https://api.exchange.coinbase.com/products/BTC-USD/stats');
      return { price: +s.last, open24h: +s.open, high24h: +s.high, low24h: +s.low, source: 'coinbase' };
    },
    async () => {
      const k = await getJson('https://api.kraken.com/0/public/Ticker?pair=XBTUSD');
      const t = Object.values(k.result)[0];
      return { price: +t.c[0], open24h: +t.o, high24h: +t.h[1], low24h: +t.l[1], source: 'kraken' };
    },
    async () => {
      const b = await getJson('https://www.bitstamp.net/api/v2/ticker/btcusd/');
      return { price: +b.last, open24h: +(b.open_24 ?? b.open), high24h: +b.high, low24h: +b.low, source: 'bitstamp' };
    },
    async () => {
      const p = await getJson(`${M()}/v1/prices`);
      return { price: +p.USD, open24h: null, high24h: null, low24h: null, source: 'mempool' };
    },
  ]);
}

function fetchChain() {
  return firstOf('chain', [
    // mempool.space API (or your own mempool instance)
    async () => {
      const [fees, blocks, mempool, diff] = await Promise.all([
        getJson(`${M()}/v1/fees/recommended`),
        getJson(`${M()}/v1/blocks`),
        getJson(`${M()}/mempool`),
        getJson(`${M()}/v1/difficulty-adjustment`).catch(() => null),
      ]);
      const tip = blocks[0];
      return {
        fees: { fast: fees.fastestFee, halfHour: fees.halfHourFee, hour: fees.hourFee, economy: fees.economyFee, min: fees.minimumFee },
        height: tip.height,
        tipTime: tip.timestamp,
        tipPool: tip.extras?.pool?.name ?? null,
        tipTxCount: tip.tx_count,
        mempool: { count: mempool.count, vsize: mempool.vsize, totalFee: mempool.total_fee },
        difficulty: diff && {
          progress: diff.progressPercent,
          change: diff.difficultyChange,
          remainingBlocks: diff.remainingBlocks,
          retargetAt: diff.estimatedRetargetDate,
          avgBlockMs: diff.timeAvg,
        },
      };
    },
    // Blockstream Esplora: no pool names or difficulty estimate, but blocks, fees and mempool
    async () => {
      const E = 'https://blockstream.info/api';
      const [est, blocks, mempool] = await Promise.all([getJson(`${E}/fee-estimates`), getJson(`${E}/blocks`), getJson(`${E}/mempool`)]);
      const tip = blocks[0];
      const f = (n) => (est[n] != null ? Math.max(1, Math.round(est[n])) : null);
      return {
        fees: { fast: f(1), halfHour: f(3), hour: f(6), economy: f(144), min: 1 },
        height: tip.height,
        tipTime: tip.timestamp,
        tipPool: null,
        tipTxCount: tip.tx_count,
        mempool: { count: mempool.count, vsize: mempool.vsize, totalFee: mempool.total_fee },
        difficulty: null,
      };
    },
  ]);
}

async function fetchHashrate() {
  const h = await getJson(`${M()}/v1/mining/hashrate/3d`);
  return { hashrate: h.currentHashrate, difficulty: h.currentDifficulty };
}

async function fetchNodes() {
  // Reachable listening nodes (bitnodes) + public Lightning nodes (mempool).
  const [bitnodes, ln] = await Promise.allSettled([
    getJson('https://bitnodes.io/api/v1/snapshots/?limit=1'), // summary only; /latest/ is ~2.5 MB
    getJson(`${M()}/v1/lightning/statistics/latest`),
  ]);
  if (bitnodes.status === 'rejected' && ln.status === 'rejected') throw bitnodes.reason;
  return {
    nodes: bitnodes.status === 'fulfilled' ? bitnodes.value.results[0].total_nodes : null,
    lnNodes: ln.status === 'fulfilled' ? ln.value.latest.node_count : null,
    lnChannels: ln.status === 'fulfilled' ? ln.value.latest.channel_count : null,
    lnCapacity: ln.status === 'fulfilled' ? ln.value.latest.total_capacity : null,
  };
}

/** Daily BTC/USD candles, oldest first, as { t (sec, UTC midnight), o, h, l, c }. */
async function fetchCandles() {
  const tries = [
    async () => {
      const k = await getJson('https://api.kraken.com/0/public/OHLC?pair=XBTUSD&interval=1440');
      if (k.error?.length) throw new Error(k.error.join());
      const rows = Object.entries(k.result).find(([key]) => key !== 'last')[1];
      return rows.map((r) => ({ t: r[0], o: +r[1], h: +r[2], l: +r[3], c: +r[4] }));
    },
    async () => {
      const b = await getJson('https://www.bitstamp.net/api/v2/ohlc/btcusd/?step=86400&limit=1000');
      return b.data.ohlc.map((r) => ({ t: +r.timestamp, o: +r.open, h: +r.high, l: +r.low, c: +r.close }));
    },
    async () => {
      const rows = await getJson('https://api.exchange.coinbase.com/products/BTC-USD/candles?granularity=86400');
      return rows.map((r) => ({ t: r[0], l: r[1], h: r[2], o: r[3], c: r[4] })).reverse();
    },
  ];
  let lastErr;
  for (const fn of tries) {
    try {
      const d = await fn();
      if (d.length >= 60) return { daily: d.sort((a, b) => a.t - b.t) };
    } catch (e) { lastErr = e; }
  }
  throw lastErr ?? new Error('no candle source');
}

// --- poller -----------------------------------------------------------------------

const sources = [
  { key: 'price', fn: fetchPrice, everyMs: 10_000 },
  { key: 'chain', fn: fetchChain, everyMs: 20_000 },
  { key: 'hash', fn: fetchHashrate, everyMs: 10 * 60_000 },
  { key: 'nodes', fn: fetchNodes, everyMs: 30 * 60_000 },
  { key: 'candles', fn: fetchCandles, everyMs: 15 * 60_000 },
];

const cache = {};
const lastRun = {};
const inflight = {};

async function refresh(src, force) {
  if (inflight[src.key]) return inflight[src.key];
  // Sources that have never succeeded retry every 30s instead of waiting their full interval.
  const every = cache[src.key] ? src.everyMs : Math.min(src.everyMs, 30_000);
  if (!force && Date.now() - (lastRun[src.key] ?? 0) < every) return;
  lastRun[src.key] = Date.now();
  inflight[src.key] = src
    .fn()
    .then((v) => {
      // Merge so a partially failed source keeps its last good fields.
      const fresh = Object.fromEntries(Object.entries(v).filter(([, x]) => x != null));
      cache[src.key] = { ...cache[src.key], ...fresh, updatedAt: Date.now() };
    })
    .catch((e) => { console.warn(`[data] ${src.key} failed: ${e.message}`); })
    .finally(() => { delete inflight[src.key]; });
  return inflight[src.key];
}

/** Returns the latest snapshot, refreshing any source whose interval has elapsed. */
export async function getState({ force = false } = {}) {
  await Promise.all(sources.map((s) => refresh(s, force)));
  return buildState();
}

const HALVING_INTERVAL = 210_000;

const DAY = 86400;

/** Daily candles with the live price folded into today's (unfinished) candle. */
function liveDaily(daily, price) {
  if (!daily?.length) return null;
  const out = daily.slice();
  if (price == null) return out;
  const today = Math.floor(Date.now() / 1000 / DAY) * DAY;
  const last = out[out.length - 1];
  if (last.t === today) out[out.length - 1] = { ...last, c: price, h: Math.max(last.h, price), l: Math.min(last.l, price) };
  else if (last.t < today) out.push({ t: today, o: last.c, h: Math.max(last.c, price), l: Math.min(last.c, price), c: price });
  return out;
}

/** Weekly candles starting Monday 00:00 UTC, like TradingView. */
function toWeekly(daily) {
  const weeks = [];
  for (const d of daily) {
    const dow = (Math.floor(d.t / DAY) + 3) % 7; // 0 = Monday (1970-01-01 was a Thursday)
    const wt = d.t - dow * DAY;
    const w = weeks[weeks.length - 1];
    if (w && w.t === wt) { w.h = Math.max(w.h, d.h); w.l = Math.min(w.l, d.l); w.c = d.c; }
    else weeks.push({ t: wt, o: d.o, h: d.h, l: d.l, c: d.c });
  }
  return weeks;
}

function cdcSummary(candles) {
  if (!candles || candles.length < 30) return null;
  const z = actionZone(candles);
  return { zone: z.zone, zoneBars: z.zoneBars, trend: z.trend, trendBars: z.trendBars, fast: z.fast, slow: z.slow };
}

/** Full series for the chart (last `n` daily candles with CDC colors and EMA lines). */
export function getChartData(n = 120) {
  const daily = liveDaily(cache.candles?.daily, cache.price?.price);
  if (!daily) return null;
  const z = actionZone(daily);
  const from = Math.max(0, daily.length - n);
  return {
    candles: daily.slice(from),
    fast: z.series.fast.slice(from),
    slow: z.series.slow.slice(from),
    zones: z.series.zones.slice(from),
    signals: z.series.signals.slice(from),
    zone: z.zone,
    zoneBars: z.zoneBars,
    trend: z.trend,
    trendBars: z.trendBars,
  };
}

function buildState() {
  const p = cache.price ?? {};
  const c = cache.chain ?? {};
  const h = cache.hash ?? {};
  const n = cache.nodes ?? {};
  const now = Date.now() / 1000;

  const height = c.height ?? null;
  const nextHalving = height != null ? Math.ceil((height + 1) / HALVING_INTERVAL) * HALVING_INTERVAL : null;
  const halvingBlocks = nextHalving != null ? nextHalving - height : null;
  const avgBlockSec = c.difficulty?.avgBlockMs ? c.difficulty.avgBlockMs / 1000 : 600;
  const epoch = height != null ? Math.floor(height / HALVING_INTERVAL) : null;

  return {
    ready: p.price != null,
    price: p.price ?? null,
    change24h: p.price && p.open24h ? ((p.price - p.open24h) / p.open24h) * 100 : null,
    high24h: p.high24h ?? null,
    low24h: p.low24h ?? null,
    satsPerDollar: p.price ? Math.round(1e8 / p.price) : null,
    priceSource: p.source ?? null,

    height,
    tipTime: c.tipTime ?? null,
    sinceBlockSec: c.tipTime ? Math.max(0, now - c.tipTime) : null,
    tipPool: c.tipPool ?? null,
    tipTxCount: c.tipTxCount ?? null,
    fees: c.fees ?? null,
    mempool: c.mempool ?? null,
    difficulty: c.difficulty ?? null,
    avgBlockSec,

    hashrate: h.hashrate ?? null,

    nodes: n.nodes ?? null,
    lnNodes: n.lnNodes ?? null,
    lnChannels: n.lnChannels ?? null,
    lnCapacity: n.lnCapacity ?? null,

    halving: {
      nextHeight: nextHalving,
      blocksLeft: halvingBlocks,
      daysLeft: halvingBlocks != null ? (halvingBlocks * avgBlockSec) / 86400 : null,
      progress: height != null ? ((height % HALVING_INTERVAL) / HALVING_INTERVAL) * 100 : null,
      subsidy: epoch != null ? 50 / 2 ** epoch : null,
    },
    cdc: (() => {
      const daily = liveDaily(cache.candles?.daily, p.price);
      if (!daily) return null;
      return { d1: cdcSummary(daily), w1: cdcSummary(toWeekly(daily)) };
    })(),
    fetchedAt: Date.now(),
  };
}
