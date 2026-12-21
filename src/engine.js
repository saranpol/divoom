// Holds the current screen specs and lazily renders/caches their animations.
import { createHash } from 'node:crypto';
import { config } from './config.js';
import { getState, getChartData } from './data.js';
import { buildScreens, specKey } from './render/screens.js';
import { renderSteady, renderStill, renderRoll, renderCelebrate, toGif } from './render/animate.js';
import { renderChart } from './render/chart.js';

const hash = (s) => createHash('sha1').update(s).digest('hex').slice(0, 12);

export class Engine {
  constructor() {
    this.state = null;
    this.specs = [];
    this.hashes = [];
    this.cache = new Map(); // hash -> { anim, gif }
    this.chartCache = null; // { hash, anims, gifs[] }
  }

  async tick() {
    const state = await getState();
    if (!state.ready) return null;
    this.state = state;
    this.specs = buildScreens(state);
    this.hashes = this.specs.map((s) => hash(specKey(s) + config.frames + config.frameMs));
    // drop renders that no longer match any live screen
    for (const k of this.cache.keys()) if (!this.hashes.includes(k)) this.cache.delete(k);
    return state;
  }

  entry(i) {
    const h = this.hashes[i];
    if (!this.cache.has(h)) this.cache.set(h, {});
    return this.cache.get(h);
  }

  steady(i) {
    const e = this.entry(i);
    e.anim ??= renderSteady(this.specs[i], { frames: config.frames, frameMs: config.frameMs });
    return e.anim;
  }

  gif(i) {
    const e = this.entry(i);
    e.gif ??= toGif(this.steady(i));
    return e.gif;
  }

  /** Number of footer info pages on screen i. */
  pageCount(i) {
    return this.specs[i]?.pages.filter(Boolean).length || 1;
  }

  /** Still picture of screen i showing info page `page` (JPEG frame). */
  still(i, page) {
    const e = this.entry(i);
    e.stills ??= new Map();
    const p = page % this.pageCount(i);
    if (!e.stills.has(p)) e.stills.set(p, renderStill(this.specs[i], p));
    return e.stills.get(p);
  }

  roll(i, fromDigit, dir) {
    return renderRoll(this.specs[i], fromDigit, dir);
  }

  celebrate(i) {
    return renderCelebrate(this.specs[i]);
  }

  // --- chart mode ---------------------------------------------------------------

  /** Hash of what the chart would show right now (changes with the live candle, ~0.1% steps). */
  chartHash() {
    const d = getChartData(config.chartDays);
    if (!d) return null;
    const last = d.candles[d.candles.length - 1];
    return hash(JSON.stringify([config.chartDays, config.chartFrames, last.t, Math.round(Math.log(last.c) * 1000), d.zone]));
  }

  /** Five per-screen chart animations (cached until the chart content changes). */
  chart() {
    const h = this.chartHash();
    if (!h) return null;
    if (this.chartCache?.hash !== h) {
      const d = getChartData(config.chartDays);
      this.chartCache = {
        hash: h,
        anims: renderChart(d, this.state, { frames: config.chartFrames, frameMs: config.chartFrameMs }),
        gifs: [],
      };
    }
    return this.chartCache;
  }

  chartGif(i) {
    const c = this.chart();
    if (!c) return null;
    c.gifs[i] ??= toGif(c.anims[i]);
    return c.gifs[i];
  }
}

export { toGif };
