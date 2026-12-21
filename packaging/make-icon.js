// Generates packaging/icon.ico (orange rounded square with a white ₿) for the Windows installer.
//   node packaging/make-icon.js
import { createCanvas, GlobalFonts } from '@napi-rs/canvas';
import { writeFileSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const here = dirname(fileURLToPath(import.meta.url));
GlobalFonts.registerFromPath(join(here, '..', 'assets', 'fonts', 'Anton-Regular.ttf'), 'Anton');

function png(size) {
  const c = createCanvas(size, size);
  const x = c.getContext('2d');
  const r = size * 0.22;
  const g = x.createLinearGradient(0, 0, 0, size);
  g.addColorStop(0, '#FFB347');
  g.addColorStop(1, '#E8780C');
  x.fillStyle = g;
  x.beginPath();
  x.roundRect(0, 0, size, size, r);
  x.fill();
  x.fillStyle = '#fff';
  x.textAlign = 'center';
  x.textBaseline = 'middle';
  x.font = `${Math.round(size * 0.78)}px Anton`;
  x.fillText('₿', size / 2, size * 0.53);
  return c.encodeSync('png');
}

// ICO container with PNG-compressed entries (supported since Windows Vista).
const sizes = [16, 24, 32, 48, 64, 128, 256];
const images = sizes.map(png);
const header = Buffer.alloc(6 + 16 * sizes.length);
header.writeUInt16LE(0, 0);
header.writeUInt16LE(1, 2);
header.writeUInt16LE(sizes.length, 4);
let offset = header.length;
sizes.forEach((s, i) => {
  const e = 6 + i * 16;
  header.writeUInt8(s >= 256 ? 0 : s, e);
  header.writeUInt8(s >= 256 ? 0 : s, e + 1);
  header.writeUInt8(0, e + 2);
  header.writeUInt8(0, e + 3);
  header.writeUInt16LE(1, e + 4);
  header.writeUInt16LE(32, e + 6);
  header.writeUInt32LE(images[i].length, e + 8);
  header.writeUInt32LE(offset, e + 12);
  offset += images[i].length;
});
writeFileSync(join(here, 'icon.ico'), Buffer.concat([header, ...images]));
writeFileSync(join(here, 'icon.png'), images[sizes.length - 1]);
console.log('wrote packaging/icon.ico');
