// Runtime configuration, read once from environment variables (and an optional .env file).
import { readFileSync, existsSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';

export const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');

// Minimal .env loader so `npm start` works without extra dependencies.
const envFile = join(ROOT, '.env');
if (existsSync(envFile)) {
  for (const line of readFileSync(envFile, 'utf8').split(/\r?\n/)) {
    const m = line.match(/^\s*([A-Z0-9_]+)\s*=\s*(.*?)\s*$/);
    if (m && process.env[m[1]] === undefined) process.env[m[1]] = m[2].replace(/^['"]|['"]$/g, '');
  }
}

const env = (k, d) => (process.env[k] === undefined || process.env[k] === '' ? d : process.env[k]);
const num = (k, d) => Number(env(k, d));

export const config = {
  port: num('PORT', 8080),
  publicUrl: env('PUBLIC_URL', '').replace(/\/$/, ''),

  divoom: {
    ip: env('DIVOOM_IP', ''),
    port: num('DIVOOM_PORT', 80),
    path: env('DIVOOM_PATH', '/post'), // Times Gate HW 402 uses port 9000 + /divoom_api
    token: env('DIVOOM_TOKEN', ''), // LocalToken from the Divoom app (integer)
    // "frames": push JPEG frames with Draw/SendHttpGif (works everywhere on the LAN)
    // "url":    tell the device to download GIFs from PUBLIC_URL with Device/PlayGif
    mode: env('DIVOOM_MODE', 'frames'),
    // Physical screen order, left to right. Change if your gate maps LCDs differently.
    order: env('SCREEN_ORDER', '0,1,2,3,4').split(',').map(Number),
    brightness: env('DIVOOM_BRIGHTNESS', ''),
  },

  pushIntervalMs: num('PUSH_INTERVAL', 15) * 1000,
  infoRefreshMs: num('INFO_REFRESH', 60) * 1000, // min gap between re-sends for small-text-only changes
  frames: Math.min(59, num('FRAMES', 40)), // device limit: PicNum < 60
  frameMs: num('FRAME_MS', 150),
  transitions: env('TRANSITIONS', 'on') !== 'off',

  mempoolApi: env('MEMPOOL_API', 'https://mempool.space/api').replace(/\/$/, ''),
};
