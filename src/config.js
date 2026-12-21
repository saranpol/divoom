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

/** Scenes that can rotate with the price, in their default order. */
export const SCENE_NAMES = ['cdc', 'halving', 'chart', 'liq', 'mempool', 'feargreed', 'supply', 'moscow', 'news'];
const DEFAULT_SCENES = SCENE_NAMES;

/** Settings the /setup page may change (everything else is env-only). */
export const EDITABLE = [
  'DIVOOM_IP', 'DIVOOM_TOKEN', 'DIVOOM_PORT', 'DIVOOM_PATH', 'SCREEN_ORDER', 'DIVOOM_BRIGHTNESS',
  'SCENES', 'PRICE_SECONDS', 'SCENE_SECONDS', 'NEW_BLOCK', 'TRANSITIONS', 'NEWS_FEED', 'MEMPOOL_API', 'HOST',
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
    setupEnabled: s('SETUP', 'on') !== 'off',

    divoom: {
      ip: s('DIVOOM_IP', '').trim(),
      port: n('DIVOOM_PORT', 80),
      path: s('DIVOOM_PATH', '/post'), // Times Gate HW 402 uses port 9000 + /divoom_api
      token: s('DIVOOM_TOKEN', '').trim(), // LocalToken from the Divoom app (integer)
      // Physical screen order, left to right. Change if your gate maps LCDs differently.
      order: s('SCREEN_ORDER', '0,1,2,3,4').split(',').map(Number),
      brightness: s('DIVOOM_BRIGHTNESS', ''),
    },

    // The price shows for PRICE_SECONDS, then one of SCENES (in turn) for SCENE_SECONDS, then the
    // price again. Every screen is one still picture: changes show at once, without the gate's
    // "loading" screen, and the gate gets very little work.
    scenes: s('SCENES', DEFAULT_SCENES.join(',')).split(',').map((x) => x.trim().toLowerCase()).filter((x) => SCENE_NAMES.includes(x)),
    priceSeconds: Math.max(10, n('PRICE_SECONDS', 60)),
    sceneSeconds: Math.max(5, n('SCENE_SECONDS', 15)),
    newBlock: s('NEW_BLOCK', 'on') !== 'off', // show "NEW BLOCK" for a few seconds when one is found
    transitions: s('TRANSITIONS', 'on') !== 'off', // green/red flash when a price digit changes
    newsFeed: s('NEWS_FEED', '').trim(), // RSS feed for the news scene (default: Bitcoin Magazine)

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
