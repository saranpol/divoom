// Drives the Times Gate: the price stays up most of the time, and every PRICE_SECONDS one of the
// other scenes takes over all 5 screens for SCENE_SECONDS. A new block interrupts with a short
// "NEW BLOCK" scene. Only screens whose picture changed are sent, one still picture at a time.
// Reads `config` live, so changes saved from the setup page apply without a restart.
import { config, saveSettings } from './config.js';
import { TimesGate } from './divoom.js';
import { discover } from './identify.js';
import { priceSlots } from './render/price.js';
import { C } from './render/kit.js';

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const BLOCK_SECONDS = 12;

/** Shared with the web server so the pages can show what's going on. */
export const status = {
  device: null, // "http://ip:port/path"
  connected: false,
  lastPush: null,
  lastError: null,
  scene: 'price',
  sceneUntil: null,
};

export async function startPusher(engine, { once = false } = {}) {
  let gate = null;
  let gateKey = '';
  const shown = []; // picture hash each LCD is showing
  let shownSlots = null; // price digits on the gate (to flash the ones that change)
  let shownPrice = null;
  let lastHeight = null;
  let sceneIdx = -1;
  let newsIndex = 0;
  let forceScene = null;
  let current = { name: 'price', until: Date.now() + config.priceSeconds * 1000 };

  const lcd = (i) => config.divoom.order[i] ?? i;
  const forget = () => { shown.length = 0; shownSlots = null; };

  async function ensureGate() {
    const cfg = config.divoom;
    const key = JSON.stringify(cfg);
    if (key === gateKey && gate) return gate;
    gateKey = key;
    gate = null;
    forget();
    if (!cfg.ip) { status.device = null; status.connected = false; return null; }
    const g = new TimesGate(cfg);
    status.device = g.url;
    console.log(`[gate] ${g.url}  order=${cfg.order.join(',')}`);
    await g.resetGifId();
    if (cfg.brightness !== '') await g.setBrightness(cfg.brightness).catch((e) => console.warn(`[gate] ${e.message}`));
    gate = g;
    return gate;
  }

  // How often a scene may re-render while it is up ("x min ago" labels and such).
  const stampFor = (name) => (name === 'mempool' || name === 'liq' ? Math.floor(Date.now() / 30_000) : 0);

  /** Next scene in SCENES that has data, or null. */
  function nextScene() {
    const list = config.scenes;
    for (let k = 0; k < list.length; k++) {
      sceneIdx = (sceneIdx + 1) % list.length;
      const name = list[sceneIdx];
      if (name === 'news') newsIndex++;
      if (engine.scene(name, { stamp: stampFor(name), newsIndex })) return name;
    }
    return null;
  }

  function schedule(st) {
    const now = Date.now();
    if (forceScene) {
      current = { name: forceScene, until: now + config.sceneSeconds * 1000 };
      forceScene = null;
    }
    const newBlock = lastHeight != null && st.height > lastHeight;
    if (st.height != null) lastHeight = st.height;
    if (newBlock && config.newBlock && current.name !== 'block') {
      current = { name: 'block', until: now + BLOCK_SECONDS * 1000 };
      console.log(`[gate] new block #${st.height}`);
    } else if (now >= current.until) {
      const next = current.name === 'price' ? nextScene() : null;
      current = next
        ? { name: next, until: now + config.sceneSeconds * 1000 }
        : { name: 'price', until: now + config.priceSeconds * 1000 };
      if (next) console.log(`[gate] scene ${next}`);
    }
    status.scene = current.name;
    status.sceneUntil = current.until;
  }

  async function show(st) {
    let pic;
    let flash = null;
    if (current.name === 'price') {
      const slots = priceSlots(st.price).slots;
      if (config.transitions && shownSlots && shown.length) {
        const moved = slots.map((d, i) => (d !== shownSlots[i] ? i : -1)).filter((i) => i >= 0);
        if (moved.length) flash = { screens: moved, color: st.price >= shownPrice ? C.green : C.red };
      }
      // a changed digit flashes green (up) or red (down) first, then settles
      if (flash) {
        const lit = engine.price(flash);
        for (const i of flash.screens) {
          await gate.sendStill(lcd(i), lit.jpegs[i]);
          shown[i] = lit.hashes[i];
        }
        console.log(`[gate] $${Math.floor(st.price)} -> screens ${flash.screens.join(',')}`);
      }
      pic = engine.price();
      shownSlots = slots;
      shownPrice = st.price;
    } else {
      pic = engine.scene(current.name, { stamp: stampFor(current.name), newsIndex });
      if (!pic) { current.until = 0; return; } // its data went missing: back to the price
      shownSlots = null;
    }
    for (let i = 0; i < 5; i++) {
      if (shown[i] === pic.hashes[i]) continue;
      await gate.sendStill(lcd(i), pic.jpegs[i]);
      shown[i] = pic.hashes[i];
      status.lastPush = Date.now();
    }
  }

  let lastFullAt = Date.now();

  async function sync() {
    if (!(await ensureGate())) return;
    const st = await engine.tick();
    if (!st) return console.warn('[gate] no price yet, waiting');
    // If someone switched channels in the Divoom phone app, we can't tell. Re-send every screen
    // now and then so the gate always finds its way back.
    if (Date.now() - lastFullAt > 30 * 60_000) { forget(); lastFullAt = Date.now(); }
    schedule(st);
    await show(st);
    status.connected = true;
    status.lastError = null;
  }

  if (once) return sync();

  // After a failure, wait longer and longer before trying again, and only upload once a light
  // request gets an answer: hammering a gate that is rebooting can knock it off Wi-Fi.
  let fails = 0;

  /** The gate's IP can change (router DHCP). Ask Divoom's cloud where it is now. */
  async function findMovedGate() {
    try {
      const found = (await discover()).filter((d) => /times\s*gate/i.test(d.name));
      if (found.length !== 1 || found[0].ip === config.divoom.ip) return;
      console.log(`[gate] Times Gate moved: ${config.divoom.ip} -> ${found[0].ip}`);
      saveSettings({ DIVOOM_IP: found[0].ip });
    } catch { /* discovery is best effort */ }
  }

  async function recover() {
    if (!(await ensureGate())) return;
    await gate.ping();
    await gate.resetGifId(); // the gate may have rebooted: start a fresh PicID sequence
    forget();
    console.log('[gate] back online');
  }

  (async function loop() {
    for (;;) {
      try {
        if (fails) await recover();
        await sync();
        fails = 0;
      } catch (e) {
        fails++;
        console.error(`[gate] ${e.message}`);
        status.connected = false;
        status.lastError = e.message;
        if (fails % 3 === 0) await findMovedGate();
      }
      const wait = fails ? Math.min(5 * 60_000, 15_000 * 2 ** (fails - 1)) : 1000;
      for (let w = 0; w < wait && !forceScene && JSON.stringify(config.divoom) === gateKey; w += 500) await sleep(500);
    }
  })();

  return {
    /** Show a scene right away (button on the preview/setup page). */
    showScene(name) { forceScene = name; },
  };
}
