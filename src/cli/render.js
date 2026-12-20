// Render all five screens to ./out (GIFs + a contact-sheet PNG) without a device.
// Usage: npm run render [-- --price 104624] [-- --demo]
import { mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { createCanvas } from '@napi-rs/canvas';
import { ROOT, config } from '../config.js';
import { getState } from '../data.js';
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

console.log(`price $${state.price}  height ${state.height}  fees ${JSON.stringify(state.fees)}`);
console.log(`wrote ${out}`);
