// Keeps the Times Gate in sync with the engine: only screens whose content changed are re-sent.
// Every CHART_EVERY seconds the price makes way for the 5-screen CDC chart, then comes back.
// Reads `config` live, so changes saved from the setup page apply without a restart.
import { config, saveSettings } from './config.js';
import { TimesGate } from './divoom.js';
import { discover } from './identify.js';

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

/** Shared with the web server so the setup page can show what's going on. */
export const status = {
  device: null, // "http://ip:port/path"
  connected: false,
  lastPush: null,
  lastError: null,
  mode: 'price', // 'price' | 'chart'
  nextChartAt: null,
};

export async function startPusher(engine, { once = false } = {}) {
  let gate = null;
  let gateKey = '';
  const pushed = []; // last hash per screen that the gate is showing
  const pushedDigit = [];
  const pushedAt = [];
  const pushedPage = [];
  let pushedPrice = null;
  let pushedHeight = null;
  let forceChart = false;
  // first chart soon after start (so people see it), then every CHART_EVERY
  status.nextChartAt = Date.now() + Math.min(60, config.chartEverySec || 60) * 1000;

  const lcd = (i) => config.divoom.order[i] ?? i;
  const resetPushed = () => { pushed.length = 0; };

  async function ensureGate() {
    const cfg = config.divoom;
    const key = JSON.stringify(cfg);
    if (key === gateKey && gate) return gate;
    gateKey = key;
    gate = null;
    resetPushed();
    if (!cfg.ip) { status.device = null; status.connected = false; return null; }
    const g = new TimesGate(cfg);
    status.device = g.url;
    console.log(`[gate] ${g.url}  mode=${cfg.mode}  order=${cfg.order.join(',')}`);
    if (cfg.mode !== 'url') await g.resetGifId();
    if (cfg.brightness !== '') await g.setBrightness(cfg.brightness).catch((e) => console.warn(`[gate] ${e.message}`));
    gate = g;
    return gate;
  }

  async function send(i, anim) {
    await gate.sendAnimation(lcd(i), anim.frames.map((f) => f.jpeg), anim.frameMs);
  }

  const stillMode = () => config.divoom.mode !== 'url' && config.animation === 'still';
  /** Pick some frames of an animation, to play it as a few quick stills. */
  const pick = (frames, idx) => idx.map((k) => frames[Math.min(frames.length - 1, Math.round(k))]);

  /** Play several still sequences together, one frame per screen in turn, so they move as one. */
  async function playStills(seqs) {
    const steps = Math.max(0, ...seqs.map((q) => q.frames.length));
    for (let k = 0; k < steps; k++) {
      for (const q of seqs) if (q.frames[k]) await gate.sendStill(lcd(q.i), q.frames[k].jpeg);
    }
  }

  async function showChart() {
    const chart = engine.chart();
    if (!chart) return;
    status.mode = 'chart';
    console.log('[gate] chart mode');
    const t0 = Date.now();
    if (config.divoom.mode === 'url') {
      for (let i = 0; i < 5; i++) await gate.playGifUrl(lcd(i), `${config.publicUrl}/chart/${i}/${chart.hash}.gif`);
    } else if (stillMode()) {
      // reveal the chart in a few steps on all screens, then leave the last frame up
      await playStills(chart.anims.map((a, i) => {
        const n = a.frames.length - 1;
        return { i, frames: pick(a.frames, [n * 0.2, n * 0.4, n * 0.6, n * 0.8, n]) };
      }));
    } else {
      for (let i = 0; i < 5; i++) await send(i, chart.anims[i]);
    }
    await sleep(Math.max(2000, config.chartSeconds * 1000 - (Date.now() - t0)));
    status.mode = 'price';
    resetPushed(); // bring every price screen back
  }

  async function syncPrice(state) {
    const urlMode = config.divoom.mode === 'url';
    if (urlMode && !config.publicUrl) throw new Error('DIVOOM_MODE=url needs PUBLIC_URL');

    // A screen is re-sent right away when its big digit changes. If only the small header or
    // footer info changed, it waits until INFO_REFRESH has passed, to spare the device.
    const now = Date.now();
    const newBlock = pushedHeight != null && state.height > pushedHeight;
    // In still mode the footer info pages turn every PAGE_SECONDS (one small picture per screen).
    const still = stillMode();
    const page = still ? Math.floor(now / (config.pageSeconds * 1000)) : 0;
    const pageOf = (i) => (still ? page % engine.pageCount(i) : 0);
    const keyOf = (i) => `${engine.hashes[i]}|${still ? 'still' : 'loop'}|${pageOf(i)}`;
    const changed = engine.hashes.map((h, i) => {
      if (keyOf(i) === pushed[i]) return false;
      if (pushed[i] == null || engine.specs[i].digit !== pushedDigit[i]) return true;
      if (i === 1 && newBlock) return true; // a new block always shows immediately
      if (still && pageOf(i) !== pushedPage[i]) return true;
      return now - (pushedAt[i] ?? 0) >= config.infoRefreshMs;
    });
    if (!changed.some(Boolean)) return;

    const dir = pushedPrice == null || state.price >= pushedPrice ? 1 : -1;
    const fullRefresh = pushed.length === 0;

    const done = (i) => {
      pushed[i] = keyOf(i);
      pushedDigit[i] = engine.specs[i].digit;
      pushedPage[i] = pageOf(i);
      pushedAt[i] = Date.now();
    };
    const digitMoved = (i) => changed[i] && pushedDigit[i] != null && pushedDigit[i] !== engine.specs[i].digit;
    const shouldLog = fullRefresh || newBlock || changed.some((c, i) => digitMoved(i));

    if (urlMode) {
      for (let i = 0; i < 5; i++) {
        if (!changed[i]) continue;
        await gate.playGifUrl(lcd(i), `${config.publicUrl}/gif/${i}/${engine.hashes[i]}.gif`);
        done(i);
      }
    } else if (still) {
      // Every screen is one still picture: it shows at once, no "loading" screen.
      // Digit changes roll through a few stills first; a new block bursts on the block screen.
      const fx = [];
      if (config.transitions && !fullRefresh) {
        const celebrate = newBlock && changed[1];
        if (celebrate) fx.push({ i: 1, frames: pick(engine.celebrate(1).frames, [1, 4, 8, 12, 16, 20]) });
        for (let i = 0; i < 5; i++) {
          if (!digitMoved(i) || (celebrate && i === 1)) continue;
          fx.push({ i, frames: pick(engine.roll(i, pushedDigit[i], dir).frames, [2, 5, 7, 13]) });
        }
      }
      await playStills(fx);
      for (let i = 0; i < 5; i++) {
        if (!changed[i]) continue;
        await gate.sendStill(lcd(i), engine.still(i, pageOf(i)).jpeg);
        done(i);
      }
    } else {
      // 1) quick one-shot effects first, so they land on all screens at about the same time
      const fx = [];
      if (config.transitions && !fullRefresh) {
        for (let i = 0; i < 5; i++) {
          const d = engine.specs[i].digit;
          if (changed[i] && pushedDigit[i] != null && pushedDigit[i] !== d) {
            const anim = engine.roll(i, pushedDigit[i], dir);
            await send(i, anim);
            fx.push(anim.durationMs);
          }
        }
        if (newBlock && changed[1]) {
          const anim = engine.celebrate(1);
          await send(1, anim);
          fx.push(anim.durationMs);
        }
        if (fx.length) await sleep(Math.max(...fx) * 0.6);
      }
      // 2) then the steady loops
      for (let i = 0; i < 5; i++) {
        if (!changed[i]) continue;
        await send(i, engine.steady(i));
        done(i);
      }
    }
    pushedPrice = state.price;
    pushedHeight = state.height;
    status.lastPush = Date.now();
    if (!shouldLog) return;
    const which = changed.map((c, i) => (c ? i : null)).filter((x) => x != null).join(',');
    console.log(`[gate] $${Math.floor(state.price)} #${state.height} fee ${state.fees?.fast} -> screens ${which}${newBlock ? ' (new block!)' : ''}`);
  }

  let lastFullAt = Date.now();

  async function sync() {
    if (!(await ensureGate())) return;
    const state = await engine.tick();
    if (!state) return console.warn('[gate] no price yet, waiting');
    // If someone switched channels in the Divoom phone app, we can't tell. Re-send every screen
    // now and then so the gate always finds its way back to the price.
    if (Date.now() - lastFullAt > 30 * 60_000) { resetPushed(); lastFullAt = Date.now(); }
    await syncPrice(state);
    status.connected = true;
    status.lastError = null;

    const chartOn = config.chartEverySec > 0;
    if (forceChart || (chartOn && Date.now() >= status.nextChartAt)) {
      forceChart = false;
      await showChart();
      status.nextChartAt = Date.now() + config.chartEverySec * 1000;
      await syncPrice(await engine.tick());
      lastFullAt = Date.now();
    }
    if (!chartOn) status.nextChartAt = null;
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
    resetPushed();
    console.log('[gate] back online');
  }

  (async function loop() {
    for (;;) {
      const t0 = Date.now();
      try {
        if (fails) await recover();
        await sync();
        fails = 0;
      } catch (e) {
        fails++;
        console.error(`[gate] ${e.message}`);
        status.connected = false;
        status.lastError = e.message;
        status.mode = 'price';
        if (fails % 3 === 0) await findMovedGate();
      }
      // short naps so a device configured from the setup page starts quickly
      const backoff = fails ? Math.min(5 * 60_000, 15_000 * 2 ** (fails - 1)) : 0;
      // still mode checks every second (info pages turn on time); a check that finds nothing new
      // sends nothing to the gate
      const every = stillMode() ? 1000 : config.pushIntervalMs;
      const wait = Math.max(1000, backoff, every - (Date.now() - t0));
      for (let w = 0; w < wait && !forceChart && JSON.stringify(config.divoom) === gateKey; w += 500) await sleep(500);
    }
  })();

  return {
    showChartNow() { forceChart = true; },
  };
}
