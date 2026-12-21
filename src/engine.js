// Turns live data into scenes: each scene is one 640x128 picture, cut into five 128x128 JPEGs.
// Renders are cached by a content key, so an unchanged scene costs nothing.
import { createHash } from 'node:crypto';
import { getState, getDaily, getWeekly, getLiqData, getBackdrop } from './data.js';
import { renderPrice, priceSlots } from './render/price.js';
import { slice } from './render/kit.js';
import * as scenes from './render/scenes.js';

export const hashOf = (buf) => createHash('sha1').update(buf).digest('hex').slice(0, 12);

/** Scene name -> renderer(state, opts). Returns a canvas, or null when its data is missing. */
const RENDER = {
  cdc: (st) => scenes.renderCdc(st, getDaily(120)),
  halving: (st) => scenes.renderHalving(st),
  chart: (st) => scenes.renderChart(st, getWeekly(208)),
  liq: (st) => scenes.renderLiq(st, getLiqData()),
  mempool: (st) => scenes.renderMempool(st),
  feargreed: (st) => scenes.renderFearGreed(st),
  supply: (st) => scenes.renderSupply(st),
  moscow: (st) => scenes.renderMoscow(st),
  news: (st, o) => scenes.renderNews(st, o.newsIndex ?? 0),
  block: (st) => scenes.renderBlock(st),
};
export const SCENE_LIST = Object.keys(RENDER);

export class Engine {
  constructor() {
    this.state = null;
    this.cache = new Map(); // key -> { canvas, jpegs, hashes }
  }

  async tick() {
    const st = await getState();
    if (!st.ready) return null;
    this.state = st;
    return st;
  }

  #store(key, make) {
    if (!this.cache.has(key)) {
      const canvas = make();
      if (!canvas) return null;
      if (this.cache.size > 40) this.cache.delete(this.cache.keys().next().value);
      const jpegs = slice(canvas);
      this.cache.set(key, { canvas, jpegs, hashes: jpegs.map(hashOf) });
    }
    return this.cache.get(key);
  }

  /** The price scene. flash = { screens: number[], color } tints digits that just changed. */
  price(flash = null) {
    const st = this.state;
    if (!st) return null;
    const zone = st.cdc?.d1?.zone ?? null;
    const backdrop = getBackdrop(365);
    const key = JSON.stringify(['price', priceSlots(st.price), zone, backdrop.length, backdrop.at(-1), flash]);
    return this.#store(key, () => renderPrice(st, {
      backdrop, zone, flash: flash && { screens: new Set(flash.screens), color: flash.color },
    }));
  }

  /** Any scene. `stamp` sets how often it may re-render (callers pass a time bucket). */
  scene(name, { stamp = 0, newsIndex = 0 } = {}) {
    if (name === 'price') return this.price();
    const fn = RENDER[name];
    if (!fn || !this.state) return null;
    const key = JSON.stringify([name, stamp, newsIndex, this.state.height]);
    return this.#store(key, () => fn(this.state, { newsIndex }));
  }
}
