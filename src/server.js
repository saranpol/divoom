// Web server: live preview page, setup page, GIF endpoints, and the pusher that drives the gate.
import './log.js';
import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import { join, extname } from 'node:path';
import { exec } from 'node:child_process';
import { networkInterfaces } from 'node:os';
import { ROOT, config, currentSettings, saveSettings } from './config.js';
import { Engine, toGif } from './engine.js';
import { startPusher, status } from './pusher.js';
import { TimesGate } from './divoom.js';
import { discover, showLcdNumbers } from './identify.js';

const engine = new Engine();
const PUBLIC = join(ROOT, 'public');
const FONTS = join(ROOT, 'assets', 'fonts');
const TYPES = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.css': 'text/css', '.svg': 'image/svg+xml', '.png': 'image/png', '.ico': 'image/x-icon', '.ttf': 'font/ttf' };
let pusher = null;

// Background refresh for the web preview (the pusher ticks the same engine on its own schedule).
async function refreshLoop() {
  try { await engine.tick(); } catch (e) { console.error(`[web] ${e.message}`); }
  setTimeout(refreshLoop, 10_000);
}

function send(res, code, body, type, extra = {}) {
  res.writeHead(code, { 'Content-Type': type, ...extra });
  res.end(body);
}
const json = (res, code, obj) => send(res, code, JSON.stringify(obj), 'application/json', { 'Cache-Control': 'no-store' });

async function readBody(req) {
  let body = '';
  for await (const chunk of req) { body += chunk; if (body.length > 1e5) throw new Error('too large'); }
  return body ? JSON.parse(body) : {};
}

/**
 * The setup API changes which device this server talks to, so it is only open to the local
 * network: no proxy headers (a cloud deploy sits behind one) and a loopback/private client.
 */
function setupAllowed(req) {
  if (!config.setupEnabled) return false;
  if (req.headers['x-forwarded-for'] || req.headers['forwarded']) return false;
  const ip = (req.socket.remoteAddress || '').replace(/^::ffff:/, '');
  return ip === '::1' || /^(127\.|10\.|192\.168\.|172\.(1[6-9]|2\d|3[01])\.|169\.254\.|f[cd]|fe80:)/i.test(ip);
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

async function api(req, res, p) {
  if (p === '/api/state') {
    if (!engine.state) await engine.tick();
    return json(res, 200, {
      state: engine.state,
      screens: engine.hashes,
      chart: { every: config.chartEverySec, seconds: config.chartSeconds, hash: engine.chartHash() },
      device: { configured: !!config.divoom.ip, connected: status.connected, mode: status.mode },
      setup: setupAllowed(req),
    });
  }

  if (!p.startsWith('/api/setup/')) return false;
  if (!setupAllowed(req)) return json(res, 403, { error: 'Setup is only available from the local network.' });

  if (p === '/api/setup/settings' && req.method === 'GET') {
    return json(res, 200, { settings: currentSettings(), status });
  }
  if (p === '/api/setup/settings' && req.method === 'POST') {
    const before = config.host;
    saveSettings(await readBody(req));
    if (config.host !== before) setImmediate(relisten); // after this reply is sent
    return json(res, 200, { ok: true, settings: currentSettings() });
  }
  if (p === '/api/setup/discover' && req.method === 'POST') {
    try { return json(res, 200, { devices: await discover() }); }
    catch (e) { return json(res, 200, { devices: [], error: e.message }); }
  }
  if (p === '/api/setup/test' && req.method === 'POST') {
    const b = await readBody(req);
    try {
      const gate = new TimesGate({ ip: b.DIVOOM_IP, port: Number(b.DIVOOM_PORT || 80), path: b.DIVOOM_PATH || '/post', token: b.DIVOOM_TOKEN ?? '' });
      await gate.post({ Command: 'Channel/GetAllConf' });
      await showLcdNumbers(gate);
      return json(res, 200, { ok: true });
    } catch (e) {
      return json(res, 200, { ok: false, error: e.message });
    }
  }
  if (p === '/api/setup/chart-now' && req.method === 'POST') {
    pusher?.showChartNow();
    return json(res, 200, { ok: !!pusher });
  }
  return json(res, 404, { error: 'unknown' });
}

const server = createServer(async (req, res) => {
  try {
    const url = new URL(req.url, 'http://x');
    const p = url.pathname;

    if (p === '/healthz') return send(res, 200, 'ok', 'text/plain');
    // Desktop shortcut target: setup until a Divoom is configured, then the live view.
    if (p === '/start') return send(res, 302, '', 'text/plain', { Location: config.divoom.ip ? '/' : '/setup' });
    if (p.startsWith('/api/')) {
      const handled = await api(req, res, p);
      if (handled !== false) return;
      return json(res, 404, { error: 'unknown' });
    }

    // /gif/2.gif  or  /gif/2/<hash>.gif  (hashed URLs are immutable, handy for the device's URL mode)
    let m = p.match(/^\/(gif|chart)\/([0-4])(?:\/([0-9a-f]+))?\.gif$/);
    if (m) {
      if (!engine.state) await engine.tick();
      const i = Number(m[2]);
      const isChart = m[1] === 'chart';
      const body = isChart ? engine.chartGif(i) : engine.gif(i);
      if (!body) return send(res, 503, 'not ready', 'text/plain');
      const current = isChart ? engine.chartHash() : engine.hashes[i];
      return send(res, 200, body, 'image/gif', {
        'Cache-Control': m[3] && m[3] === current ? 'public, max-age=86400, immutable' : 'no-cache',
        'Access-Control-Allow-Origin': '*',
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
    const page = { '/': 'index.html', '/setup': 'setup.html' }[p];
    const file = safe.startsWith('/fonts/') ? join(FONTS, safe.slice(7)) : join(PUBLIC, page ?? safe);
    if (!file.startsWith(PUBLIC) && !file.startsWith(FONTS)) return send(res, 403, 'forbidden', 'text/plain');
    const body = await readFile(file).catch(() => null);
    if (!body) return send(res, 404, 'not found', 'text/plain');
    return send(res, 200, body, TYPES[extname(file)] ?? 'application/octet-stream');
  } catch (e) {
    console.error(e);
    return send(res, 500, 'error', 'text/plain');
  }
});

function lanAddress() {
  for (const list of Object.values(networkInterfaces())) {
    for (const a of list ?? []) if (a.family === 'IPv4' && !a.internal) return a.address;
  }
  return null;
}

function announce() {
  const local = `http://localhost:${config.port}`;
  console.log(`[web] ${local}   setup: ${local}/setup`);
  const lan = config.host === '0.0.0.0' && lanAddress();
  if (lan) console.log(`[web] on your network: http://${lan}:${config.port}`);
}

/** Re-bind when the "allow other devices" setting changes. */
function relisten() {
  server.closeAllConnections?.();
  server.close(() => server.listen(config.port, config.host, announce));
}

server.listen(config.port, config.host, async () => {
  announce();
  const local = `http://localhost:${config.port}`;
  refreshLoop();
  if (!config.divoom.ip) console.log('[gate] no device yet: open the setup page to connect your Times Gate');
  pusher = await startPusher(engine);
  // The Windows launcher sets OPEN_BROWSER=1 so double-click users land on the right page.
  if (process.env.OPEN_BROWSER === '1') {
    const target = config.divoom.ip ? local : `${local}/setup`;
    const cmd = process.platform === 'win32' ? `start "" "${target}"` : process.platform === 'darwin' ? `open "${target}"` : `xdg-open "${target}"`;
    exec(cmd, () => {});
  }
});
server.on('error', (e) => {
  if (e.code === 'EADDRINUSE') console.error(`[web] port ${config.port} is busy. Is it already running? Close it or set PORT=8081.`);
  else console.error(e);
  process.exit(1);
});
