// Render all five screens to ./out (GIFs + a contact-sheet PNG) without a device.
// Usage: npm run render [-- --price 104624] [-- --demo]
import { mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { createCanvas, loadImage } from '@napi-rs/canvas';
import { ROOT, config } from '../config.js';
import { getState, getChartData } from '../data.js';
import { renderChart } from '../render/chart.js';
import { buildScreens } from '../render/screens.js';
import { renderSteady, renderRoll, renderCelebrate, toGif } from '../render/animate.js';
import { drawFrame, SIZE } from '../render/draw.js';

const args = process.argv.slice(2);
const arg = (k) => { const i = args.indexOf(k); return i >= 0 ? args[i + 1] : undefined; };

const out = join(ROOT, 'out');
mkdirSync(out, { recursive: true });

const state = await getState({ force: true });
if (arg('--price')) state.price = Number(arg('--price'));
const specs = buildScreens(state);

for (const spec of specs) {
  const anim = renderSteady(spec, { frames: config.frames, frameMs: config.frameMs });
  writeFileSync(join(out, `screen-${spec.index}.gif`), toGif(anim));
}
// Extra one-shot animations, for previewing the effects.
writeFileSync(join(out, 'fx-roll-up.gif'), toGif(renderRoll(specs[4], String((+specs[4].digit + 9) % 10), 1)));
writeFileSync(join(out, 'fx-roll-down.gif'), toGif(renderRoll(specs[3], String((+specs[3].digit + 1) % 10), -1)));
writeFileSync(join(out, 'fx-new-block.gif'), toGif(renderCelebrate(specs[1])));

// Contact sheet: rows at several loop phases, scaled 3x, laid out like the gate.
const scale = 3, gap = 12, phases = [0.02, 0.2, 0.55];
const sheet = createCanvas(5 * SIZE * scale + 6 * gap, phases.length * (SIZE * scale + gap) + gap);
const sctx = sheet.getContext('2d');
sctx.fillStyle = '#111';
sctx.fillRect(0, 0, sheet.width, sheet.height);
sctx.imageSmoothingEnabled = false;
const tile = createCanvas(SIZE, SIZE);
const tctx = tile.getContext('2d');
phases.forEach((t, row) => {
  specs.forEach((spec, i) => {
    drawFrame(tctx, spec, t);
    sctx.drawImage(tile, gap + i * (SIZE * scale + gap), gap + row * (SIZE * scale + gap), SIZE * scale, SIZE * scale);
  });
});
writeFileSync(join(out, 'sheet.png'), sheet.encodeSync('png'));

// How the layout adapts as the price grows: $46,262 -> $123.45k -> $1.2345M -> $12.345M
{
  const prices = [46262, 123456, 1234567, 12345678];
  const fs = createCanvas(5 * SIZE * 2 + 6 * 6, prices.length * (SIZE * 2 + 6) + 6);
  const fc = fs.getContext('2d');
  fc.fillStyle = '#111';
  fc.fillRect(0, 0, fs.width, fs.height);
  prices.forEach((price, r) => {
    buildScreens({ ...state, price }).forEach((spec, i) => {
      drawFrame(tctx, spec, 0.02);
      fc.drawImage(tile, 6 + i * (SIZE * 2 + 6), 6 + r * (SIZE * 2 + 6), SIZE * 2, SIZE * 2);
    });
  });
  writeFileSync(join(out, 'formats.png'), fs.encodeSync('png'));
}

// Chart mode: the 5 slices side by side at a few moments of the loop.
const chartData = getChartData(120);
if (chartData) {
  const anims = renderChart(chartData, state, { frames: config.chartFrames, frameMs: config.chartFrameMs });
  anims.forEach((a, i) => writeFileSync(join(out, `chart-${i}.gif`), toGif(a)));
  const at = [0.1, 0.25, 0.7].map((t) => Math.floor(t * config.chartFrames));
  const cs = createCanvas(5 * SIZE * 2 + 6 * 6, at.length * (SIZE * 2 + 6) + 6);
  const cc = cs.getContext('2d');
  cc.fillStyle = '#111';
  cc.fillRect(0, 0, cs.width, cs.height);
  cc.imageSmoothingEnabled = false;
  for (const [r, f] of at.entries()) {
    for (let i = 0; i < 5; i++) {
      const img = await loadImage(anims[i].frames[f].jpeg);
      cc.drawImage(img, 6 + i * (SIZE * 2 + 6), 6 + r * (SIZE * 2 + 6), SIZE * 2, SIZE * 2);
    }
  }
  writeFileSync(join(out, 'chart-sheet.png'), cs.encodeSync('png'));
}

console.log(`price $${state.price}  height ${state.height}  fees ${JSON.stringify(state.fees)}`);
console.log(`wrote ${out}`);
