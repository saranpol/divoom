// Render every scene to ./out without a device: one PNG per scene (640x128, all 5 screens),
// a contact sheet, and a sheet of price formats.
// Usage: npm run render [-- --price 104624]
import { mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { createCanvas } from '@napi-rs/canvas';
import { ROOT } from '../config.js';
import { getState } from '../data.js';
import { Engine, SCENE_LIST } from '../engine.js';
import { renderPrice } from '../render/price.js';
import { C } from '../render/kit.js';

const args = process.argv.slice(2);
const arg = (k) => { const i = args.indexOf(k); return i >= 0 ? args[i + 1] : undefined; };
const out = join(ROOT, 'out');
mkdirSync(out, { recursive: true });

// The slower sources (long history, news, ...) need a moment on the first call.
await getState({ force: true });
await new Promise((r) => setTimeout(r, 5000));
const engine = new Engine();
await engine.tick();
if (arg('--price')) engine.state.price = Number(arg('--price'));

const GAP = 8; // drawn bezel between screens on the sheets
function sheet(rows, file) {
  const c = createCanvas(5 * 128 + 4 * GAP + 20, rows.length * 142 + 6);
  const ctx = c.getContext('2d');
  ctx.fillStyle = '#16161a';
  ctx.fillRect(0, 0, c.width, c.height);
  rows.forEach((cv, r) => {
    for (let i = 0; i < 5; i++) ctx.drawImage(cv, i * 128, 0, 128, 128, 10 + i * (128 + GAP), 8 + r * 142, 128, 128);
  });
  writeFileSync(join(out, file), c.encodeSync('png'));
}

const rows = [];
for (const name of ['price', ...SCENE_LIST]) {
  const pic = engine.scene(name);
  if (!pic) { console.log(`${name}: no data yet, skipped`); continue; }
  writeFileSync(join(out, `scene-${name}.png`), pic.canvas.encodeSync('png'));
  rows.push(pic.canvas);
}
sheet(rows, 'sheet.png');

// price formats: below $100k, above $100k (k), above $1M (M)
const st = engine.state;
sheet([46262, 123456, 1234567, 12345678].map((price) => renderPrice({ ...st, price }, { zone: st.cdc?.d1?.zone })), 'formats.png');
sheet([renderPrice(st, { zone: st.cdc?.d1?.zone, flash: { screens: new Set([3, 4]), color: C.green } })], 'flash.png');
console.log(`wrote ${rows.length} scenes to ${out}`);
process.exit(0);
