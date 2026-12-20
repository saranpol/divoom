// Check the connection to the gate and show which LCD index is which physical screen.
//   npm run probe
import { createCanvas } from '@napi-rs/canvas';
import { config } from '../config.js';
import { TimesGate } from '../divoom.js';
import '../render/draw.js'; // registers fonts

const gate = new TimesGate(config.divoom);
console.log(`POST ${gate.url}`);

try {
  const info = await gate.post({ Command: 'Channel/GetAllConf' });
  console.log('device answered:', JSON.stringify(info).slice(0, 300));
} catch (e) {
  console.log(`GetAllConf: ${e.message} (not fatal, continuing)`);
}

await gate.resetGifId();
for (let lcd = 0; lcd < 5; lcd++) {
  const c = createCanvas(128, 128);
  const ctx = c.getContext('2d');
  ctx.fillStyle = '#000';
  ctx.fillRect(0, 0, 128, 128);
  ctx.fillStyle = '#F7931A';
  ctx.textAlign = 'center';
  ctx.font = '90px Anton';
  ctx.fillText(String(lcd), 64, 100);
  ctx.font = '12px JBM';
  ctx.fillStyle = '#fff';
  ctx.fillText(`LCD ${lcd}`, 64, 120);
  await gate.sendAnimation(lcd, [c.encodeSync('jpeg', 92)], 1000);
  console.log(`LCD ${lcd} ok`);
}
console.log('\nRead the numbers left to right and put them in SCREEN_ORDER, e.g. SCREEN_ORDER=0,1,2,3,4');
