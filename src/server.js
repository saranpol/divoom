// Web server: live preview page, setup page, scene pictures, and the pusher that drives the gate.
import './log.js';
import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import { join, extname } from 'node:path';
import { exec } from 'node:child_process';
import { networkInterfaces } from 'node:os';
import { ROOT, config, currentSettings, saveSettings } from './config.js';
import { Engine, SCENE_LIST } from './engine.js';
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

async function api(req, res, p) {
  if (p === '/api/state') {
    if (!engine.state) await engine.tick();
    return json(res, 200, {
      state: engine.state,
      scene: status.scene,
      sceneUntil: status.sceneUntil,
      scenes: config.scenes,
      allScenes: SCENE_LIST.filter((n) => n !== 'block'),
      priceSeconds: config.priceSeconds,
      sceneSeconds: config.sceneSeconds,
      device: { configured: !!config.divoom.ip, connected: status.connected },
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
  if (p === '/api/setup/show-scene' && req.method === 'POST') {
    const { name } = await readBody(req);
    if (!SCENE_LIST.includes(name) && name !== 'price') return json(res, 400, { error: 'unknown scene' });
    pusher?.showScene(name);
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

    // /scene/price.png, /scene/cdc.png ...: the whole gate as one 640x128 picture
    const m = p.match(/^\/scene\/([a-z]+)\.png$/);
    if (m) {
      if (!engine.state) await engine.tick();
      const pic = engine.state && engine.scene(m[1], { stamp: Math.floor(Date.now() / 30_000) });
      if (!pic) return send(res, 503, 'not ready', 'text/plain');
      return send(res, 200, pic.canvas.encodeSync('png'), 'image/png', { 'Cache-Control': 'no-cache' });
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
