// Collects live Bitcoin data from public APIs (or your own mempool instance).
// Every source refreshes on its own interval and keeps its last good value on failure.
import { config } from './config.js';

const UA = { 'User-Agent': 'divoom-btc-gate/1.0', Accept: 'application/json' };

async function getJson(url) {
  const res = await fetch(url, { headers: UA, signal: AbortSignal.timeout(8000), redirect: 'follow' });
  if (!res.ok) throw new Error(`${res.status} ${url}`);
  return res.json();
}

const M = config.mempoolApi;

// --- individual sources -----------------------------------------------------------

async function fetchPrice() {
  // Coinbase gives last + 24h open. Fall back to Kraken, then mempool's price oracle.
  try {
    const s = await getJson('https://api.exchange.coinbase.com/products/BTC-USD/stats');
    return { price: +s.last, open24h: +s.open, high24h: +s.high, low24h: +s.low, source: 'coinbase' };
  } catch {}
  try {
    const k = await getJson('https://api.kraken.com/0/public/Ticker?pair=XBTUSD');
    const t = Object.values(k.result)[0];
    return { price: +t.c[0], open24h: +t.o, high24h: +t.h[1], low24h: +t.l[1], source: 'kraken' };
  } catch {}
  const p = await getJson(`${M}/v1/prices`);
  return { price: +p.USD, open24h: null, high24h: null, low24h: null, source: 'mempool' };
}

async function fetchChain() {
  const [fees, blocks, mempool, diff] = await Promise.all([
    getJson(`${M}/v1/fees/recommended`),
    getJson(`${M}/v1/blocks`),
    getJson(`${M}/mempool`),
    getJson(`${M}/v1/difficulty-adjustment`),
  ]);
  const tip = blocks[0];
  return {
    fees: { fast: fees.fastestFee, halfHour: fees.halfHourFee, hour: fees.hourFee, economy: fees.economyFee, min: fees.minimumFee },
    height: tip.height,
    tipTime: tip.timestamp,
    tipPool: tip.extras?.pool?.name ?? null,
    tipTxCount: tip.tx_count,
    recentBlockTimes: blocks.slice(0, 8).map((b) => b.timestamp),
    mempool: { count: mempool.count, vsize: mempool.vsize, totalFee: mempool.total_fee },
    difficulty: {
      progress: diff.progressPercent,
      change: diff.difficultyChange,
      remainingBlocks: diff.remainingBlocks,
      retargetAt: diff.estimatedRetargetDate,
      avgBlockMs: diff.timeAvg,
    },
  };
}

async function fetchHashrate() {
  const h = await getJson(`${M}/v1/mining/hashrate/3d`);
  return { hashrate: h.currentHashrate, difficulty: h.currentDifficulty };
}

async function fetchNodes() {
  // Reachable listening nodes (bitnodes) + public Lightning nodes (mempool).
  const [bitnodes, ln] = await Promise.allSettled([
    getJson('https://bitnodes.io/api/v1/snapshots/?limit=1'), // summary only; /latest/ is ~2.5 MB
    getJson(`${M}/v1/lightning/statistics/latest`),
  ]);
  if (bitnodes.status === 'rejected' && ln.status === 'rejected') throw bitnodes.reason;
  return {
    nodes: bitnodes.status === 'fulfilled' ? bitnodes.value.results[0].total_nodes : null,
    lnNodes: ln.status === 'fulfilled' ? ln.value.latest.node_count : null,
    lnChannels: ln.status === 'fulfilled' ? ln.value.latest.channel_count : null,
    lnCapacity: ln.status === 'fulfilled' ? ln.value.latest.total_capacity : null,
  };
}

// --- poller -----------------------------------------------------------------------

const sources = [
  { key: 'price', fn: fetchPrice, everyMs: 10_000 },
  { key: 'chain', fn: fetchChain, everyMs: 20_000 },
  { key: 'hash', fn: fetchHashrate, everyMs: 10 * 60_000 },
  { key: 'nodes', fn: fetchNodes, everyMs: 30 * 60_000 },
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
    fetchedAt: Date.now(),
  };
}
