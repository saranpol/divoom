// Web server: live preview page + GIF endpoints. If DIVOOM_IP is set it also drives the gate.
import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import { join, extname } from 'node:path';
import { ROOT, config } from './config.js';
import { Engine, toGif } from './engine.js';
import { startPusher } from './pusher.js';

const engine = new Engine();
const PUBLIC = join(ROOT, 'public');
const FONTS = join(ROOT, 'assets', 'fonts');
const TYPES = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.css': 'text/css', '.svg': 'image/svg+xml', '.png': 'image/png', '.ico': 'image/x-icon', '.ttf': 'font/ttf' };

// Background refresh for the web preview (the pusher ticks the same engine on its own schedule).
async function refreshLoop() {
  try { await engine.tick(); } catch (e) { console.error(`[web] ${e.message}`); }
  setTimeout(refreshLoop, 10_000);
}

function send(res, code, body, type, extra = {}) {
  res.writeHead(code, { 'Content-Type': type, 'Access-Control-Allow-Origin': '*', ...extra });
  res.end(body);
}

const fxCache = new Map();
function fxGif(name, i, dir) {
  const key = `${name}:${i}:${dir}:${engine.hashes[i]}`;
  if (!fxCache.has(key)) {
    if (fxCache.size > 40) fxCache.clear();
    const spec = engine.specs[i];
    const anim = name === 'block' ? engine.celebrate(i) : engine.roll(i, String((Number(spec.digit.slice(-1)) + (dir > 0 ? 9 : 1)) % 10), dir);
    fxCache.set(key, toGif(anim));
  }
  return fxCache.get(key);
}

const server = createServer(async (req, res) => {
  try {
    const url = new URL(req.url, 'http://x');
    const p = url.pathname;

    if (p === '/healthz') return send(res, 200, 'ok', 'text/plain');

    if (p === '/api/state') {
      if (!engine.state) await engine.tick();
      return send(res, 200, JSON.stringify({ state: engine.state, screens: engine.hashes }), 'application/json', { 'Cache-Control': 'no-store' });
    }

    // /gif/2.gif  or  /gif/2/<hash>.gif  (hashed URLs are immutable, handy for the device's URL mode)
    let m = p.match(/^\/gif\/([0-4])(?:\/([0-9a-f]+))?\.gif$/);
    if (m) {
      if (!engine.state) await engine.tick();
      const i = Number(m[1]);
      const immutable = m[2] && m[2] === engine.hashes[i];
      return send(res, 200, engine.gif(i), 'image/gif', {
        'Cache-Control': immutable ? 'public, max-age=86400, immutable' : 'no-cache',
      });
    }

    // /fx/4/roll.gif?dir=1   /fx/1/block.gif   one-shot effect previews
    m = p.match(/^\/fx\/([0-4])\/(roll|block)\.gif$/);
    if (m) {
      if (!engine.state) await engine.tick();
      const dir = url.searchParams.get('dir') === '-1' ? -1 : 1;
      return send(res, 200, fxGif(m[2], Number(m[1]), dir), 'image/gif', { 'Cache-Control': 'no-cache' });
    }

    // static files
    const safe = p.replace(/\.\.+/g, '');
    const file = safe.startsWith('/fonts/') ? join(FONTS, safe.slice(7)) : join(PUBLIC, p === '/' ? 'index.html' : safe);
    if (!file.startsWith(PUBLIC) && !file.startsWith(FONTS)) return send(res, 403, 'forbidden', 'text/plain');
    const body = await readFile(file).catch(() => null);
    if (!body) return send(res, 404, 'not found', 'text/plain');
    return send(res, 200, body, TYPES[extname(file)] ?? 'application/octet-stream');
  } catch (e) {
    console.error(e);
    return send(res, 500, 'error', 'text/plain');
  }
});

server.listen(config.port, () => {
  console.log(`[web] http://localhost:${config.port}`);
  refreshLoop();
  if (config.divoom.ip) {
    startPusher(engine).catch((e) => console.error(`[gate] could not start: ${e.message}`));
  } else {
    console.log('[gate] DIVOOM_IP not set: preview only (no device push)');
  }
});
