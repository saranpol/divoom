// Runtime configuration.
// Precedence: built-in defaults < environment variables / .env < settings saved from the /setup page.
// Settings are stored in <DATA_DIR>/settings.json using the same names as the env vars.
import { readFileSync, writeFileSync, existsSync, mkdirSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';

export const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');

// Minimal .env loader so `npm start` works without extra dependencies.
const envFile = join(ROOT, '.env');
if (existsSync(envFile)) {
  for (const line of readFileSync(envFile, 'utf8').split(/\r?\n/)) {
    const m = line.match(/^\s*([A-Z0-9_]+)\s*=\s*([^#]*?)\s*(#.*)?$/);
    if (m && process.env[m[1]] === undefined) process.env[m[1]] = m[2].replace(/^['"]|['"]$/g, '');
  }
}

export const DATA_DIR = process.env.DATA_DIR || ROOT;
const SETTINGS_FILE = join(DATA_DIR, 'settings.json');

/** Settings the /setup page may change (everything else is env-only). */
export const EDITABLE = [
  'DIVOOM_IP', 'DIVOOM_TOKEN', 'DIVOOM_PORT', 'DIVOOM_PATH', 'SCREEN_ORDER', 'DIVOOM_BRIGHTNESS', 'DIVOOM_MODE',
  'PUSH_INTERVAL', 'INFO_REFRESH', 'FRAMES', 'FRAME_MS', 'TRANSITIONS', 'ANIMATION', 'PAGE_SECONDS',
  'CHART_EVERY', 'CHART_SECONDS', 'CHART_DAYS', 'PUBLIC_URL', 'MEMPOOL_API', 'HOST',
];

function readSettings() {
  try { return JSON.parse(readFileSync(SETTINGS_FILE, 'utf8')); } catch { return {}; }
}

function build(v) {
  const s = (k, d) => (v[k] === undefined || v[k] === null || v[k] === '' ? d : String(v[k]));
  const n = (k, d) => {
    const x = Number(s(k, d));
    return Number.isFinite(x) ? x : d;
  };
  return {
    port: n('PORT', 8080),
    // 127.0.0.1 = only this computer can open the pages, so Windows never asks for a firewall
    // exception (talking *to* the Divoom needs none). 0.0.0.0 = phones/PCs on the LAN can too.
    host: s('HOST', '127.0.0.1'),
    publicUrl: s('PUBLIC_URL', '').replace(/\/$/, ''),
    setupEnabled: s('SETUP', 'on') !== 'off',

    divoom: {
      ip: s('DIVOOM_IP', '').trim(),
      port: n('DIVOOM_PORT', 80),
      path: s('DIVOOM_PATH', '/post'), // Times Gate HW 402 uses port 9000 + /divoom_api
      token: s('DIVOOM_TOKEN', '').trim(), // LocalToken from the Divoom app (integer)
      // "frames": push JPEG frames with Draw/SendHttpGif (works everywhere on the LAN)
      // "url":    tell the device to download GIFs from PUBLIC_URL with Device/PlayGif
      mode: s('DIVOOM_MODE', 'frames'),
      // Physical screen order, left to right. Change if your gate maps LCDs differently.
      order: s('SCREEN_ORDER', '0,1,2,3,4').split(',').map(Number),
      brightness: s('DIVOOM_BRIGHTNESS', ''),
    },

    pushIntervalMs: n('PUSH_INTERVAL', 15) * 1000,
    infoRefreshMs: n('INFO_REFRESH', 60) * 1000, // min gap between re-sends for small-text-only changes
    // "still": every screen is one still picture. Updates show at once (no "loading" screen) and
    //          the gate gets very little data. The digit roll and the info pages are sent as a
    //          few quick stills in a row.
    // "loop":  every screen is a looping animation (glow, shine). Each update makes the gate show
    //          "loading" while the frames upload, and it is much heavier for the device.
    animation: s('ANIMATION', 'still') === 'loop' ? 'loop' : 'still',
    pageSeconds: Math.max(5, n('PAGE_SECONDS', 20)), // still mode: time per footer info page
    frames: Math.min(59, n('FRAMES', 24)), // loop mode; device limit: PicNum < 60
    frameMs: n('FRAME_MS', 200),
    transitions: s('TRANSITIONS', 'on') !== 'off',

    // Chart mode: every CHART_EVERY seconds the price makes way for a 5-screen CDC chart
    // for CHART_SECONDS, then comes back. CHART_EVERY=0 turns it off.
    chartEverySec: n('CHART_EVERY', 900),
    chartSeconds: n('CHART_SECONDS', 20),
    chartDays: Math.max(30, Math.min(400, n('CHART_DAYS', 90))),
    chartFrames: Math.min(59, n('CHART_FRAMES', 24)),
    chartFrameMs: n('CHART_FRAME_MS', 200),

    mempoolApi: s('MEMPOOL_API', 'https://mempool.space/api').replace(/\/$/, ''),
  };
}

let saved = readSettings();
const merged = () => ({ ...process.env, ...saved });

/** Live config object. It is updated in place when settings are saved. */
export const config = build(merged());

/** Current values of the editable settings, for the setup page. */
export function currentSettings() {
  const m = merged();
  return Object.fromEntries(EDITABLE.map((k) => [k, m[k] ?? '']));
}

export function saveSettings(values) {
  const clean = Object.fromEntries(
    Object.entries(values).filter(([k]) => EDITABLE.includes(k)).map(([k, x]) => [k, String(x ?? '').trim()]),
  );
  saved = { ...saved, ...clean };
  mkdirSync(DATA_DIR, { recursive: true });
  writeFileSync(SETTINGS_FILE, JSON.stringify(saved, null, 2));
  const next = build(merged());
  Object.assign(config.divoom, next.divoom);
  for (const [k, x] of Object.entries(next)) if (k !== 'divoom') config[k] = x;
  return config;
}
