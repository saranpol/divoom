// Keeps the Times Gate in sync with the engine: only screens whose content changed are re-sent.
import { config } from './config.js';
import { TimesGate } from './divoom.js';

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

export async function startPusher(engine, { once = false } = {}) {
  const cfg = config.divoom;
  const gate = new TimesGate(cfg);
  const urlMode = cfg.mode === 'url';
  if (urlMode && !config.publicUrl) throw new Error('DIVOOM_MODE=url needs PUBLIC_URL');

  console.log(`[gate] ${gate.url}  mode=${cfg.mode}  order=${cfg.order.join(',')}`);
  if (!urlMode) await gate.resetGifId();
  if (cfg.brightness !== '') await gate.setBrightness(cfg.brightness).catch((e) => console.warn(`[gate] ${e.message}`));

  const pushed = []; // last hash per screen that the gate is showing
  const pushedDigit = [];
  const pushedAt = [];
  let pushedPrice = null;
  let pushedHeight = null;

  async function sync() {
    const state = await engine.tick();
    if (!state) return console.warn('[gate] no price yet, waiting');

    // A screen is re-sent right away when its big digit changes. If only the small header or
    // footer info changed, it waits until INFO_REFRESH has passed, to spare the device.
    const now = Date.now();
    const newBlock = pushedHeight != null && state.height > pushedHeight;
    const changed = engine.hashes.map((h, i) => {
      if (h === pushed[i]) return false;
      if (pushed[i] == null || engine.specs[i].digit !== pushedDigit[i]) return true;
      if (i === 1 && newBlock) return true; // a new block always shows immediately
      return now - (pushedAt[i] ?? 0) >= config.infoRefreshMs;
    });
    if (!changed.some(Boolean)) return;

    const dir = pushedPrice == null || state.price >= pushedPrice ? 1 : -1;
    const lcd = (i) => cfg.order[i];

    if (urlMode) {
      for (let i = 0; i < 5; i++) {
        if (!changed[i]) continue;
        await gate.playGifUrl(lcd(i), `${config.publicUrl}/gif/${i}/${engine.hashes[i]}.gif`);
        pushed[i] = engine.hashes[i];
        pushedDigit[i] = engine.specs[i].digit;
        pushedAt[i] = Date.now();
      }
    } else {
      // 1) quick one-shot effects first, so they land on all screens at about the same time
      const fx = [];
      if (config.transitions) {
        for (let i = 0; i < 5; i++) {
          const d = engine.specs[i].digit;
          if (changed[i] && pushedDigit[i] != null && pushedDigit[i] !== d) {
            const anim = engine.roll(i, pushedDigit[i], dir);
            await gate.sendAnimation(lcd(i), anim.frames.map((f) => f.jpeg), anim.frameMs);
            fx.push(anim.durationMs);
          }
        }
        if (newBlock && changed[1]) {
          const anim = engine.celebrate(1);
          await gate.sendAnimation(lcd(1), anim.frames.map((f) => f.jpeg), anim.frameMs);
          fx.push(anim.durationMs);
        }
        if (fx.length) await sleep(Math.max(...fx) * 0.6);
      }
      // 2) then the steady loops
      for (let i = 0; i < 5; i++) {
        if (!changed[i]) continue;
        const anim = engine.steady(i);
        await gate.sendAnimation(lcd(i), anim.frames.map((f) => f.jpeg), anim.frameMs);
        pushed[i] = engine.hashes[i];
        pushedDigit[i] = engine.specs[i].digit;
        pushedAt[i] = Date.now();
      }
    }
    pushedPrice = state.price;
    pushedHeight = state.height;
    const which = changed.map((c, i) => (c ? i : null)).filter((x) => x != null).join(',');
    console.log(`[gate] $${Math.floor(state.price)} #${state.height} fee ${state.fees?.fast} -> screens ${which}${newBlock ? ' (new block!)' : ''}`);
  }

  if (once) return sync();

  (async function loop() {
    for (;;) {
      const t0 = Date.now();
      try {
        await sync();
      } catch (e) {
        console.error(`[gate] ${e.message}`);
        // Device may have rebooted: force a full resend with a fresh PicID sequence.
        pushed.length = 0;
        await gate.resetGifId().catch(() => {});
      }
      await sleep(Math.max(1000, config.pushIntervalMs - (Date.now() - t0)));
    }
  })();
}
