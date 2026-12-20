// Holds the current screen specs and lazily renders/caches their animations.
import { createHash } from 'node:crypto';
import { config } from './config.js';
import { getState } from './data.js';
import { buildScreens, specKey } from './render/screens.js';
import { renderSteady, renderRoll, renderCelebrate, toGif } from './render/animate.js';

const hash = (s) => createHash('sha1').update(s).digest('hex').slice(0, 12);

export class Engine {
  constructor() {
    this.state = null;
    this.specs = [];
    this.hashes = [];
    this.cache = new Map(); // hash -> { anim, gif }
  }

  async tick() {
    const state = await getState();
    if (!state.ready) return null;
    this.state = state;
    this.specs = buildScreens(state);
    this.hashes = this.specs.map((s) => hash(specKey(s)));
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

  roll(i, fromDigit, dir) {
    return renderRoll(this.specs[i], fromDigit, dir);
  }

  celebrate(i) {
    return renderCelebrate(this.specs[i]);
  }
}

export { toGif };
