// Keeps the Times Gate in sync with the engine: only screens whose content changed are re-sent.
// Every CHART_EVERY seconds the price makes way for the 5-screen CDC chart, then comes back.
// Reads `config` live, so changes saved from the setup page apply without a restart.
import { config } from './config.js';
import { TimesGate } from './divoom.js';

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

  async function showChart() {
    const chart = engine.chart();
    if (!chart) return;
    status.mode = 'chart';
    console.log('[gate] chart mode');
    const t0 = Date.now();
    if (config.divoom.mode === 'url') {
      for (let i = 0; i < 5; i++) await gate.playGifUrl(lcd(i), `${config.publicUrl}/chart/${i}/${chart.hash}.gif`);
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
    const changed = engine.hashes.map((h, i) => {
      if (h === pushed[i]) return false;
      if (pushed[i] == null || engine.specs[i].digit !== pushedDigit[i]) return true;
      if (i === 1 && newBlock) return true; // a new block always shows immediately
      return now - (pushedAt[i] ?? 0) >= config.infoRefreshMs;
    });
    if (!changed.some(Boolean)) return;

    const dir = pushedPrice == null || state.price >= pushedPrice ? 1 : -1;
    const fullRefresh = pushed.length === 0;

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
        pushed[i] = engine.hashes[i];
        pushedDigit[i] = engine.specs[i].digit;
        pushedAt[i] = Date.now();
      }
    }
    pushedPrice = state.price;
    pushedHeight = state.height;
    status.lastPush = Date.now();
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
    if (Date.now() - lastFullAt > 10 * 60_000) { resetPushed(); lastFullAt = Date.now(); }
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

  (async function loop() {
    for (;;) {
      const t0 = Date.now();
      try {
        await sync();
      } catch (e) {
        console.error(`[gate] ${e.message}`);
        status.connected = false;
        status.lastError = e.message;
        status.mode = 'price';
        // Device may have rebooted: force a full resend with a fresh PicID sequence.
        resetPushed();
        await gate?.resetGifId().catch(() => {});
      }
      // short naps so a device configured from the setup page starts quickly
      const wait = Math.max(1000, config.pushIntervalMs - (Date.now() - t0));
      for (let w = 0; w < wait && !forceChart && JSON.stringify(config.divoom) === gateKey; w += 500) await sleep(500);
    }
  })();

  return {
    showChartNow() { forceChart = true; },
  };
}
