// Builds frame sequences (steady loop, digit roll, new-block burst) and encodes them.
import gifenc from 'gifenc';
import { drawFrame, newCanvas, SIZE } from './draw.js';
import { C } from './screens.js';

const { GIFEncoder, quantize, applyPalette } = gifenc;

function capture(canvas, ctx) {
  return {
    jpeg: canvas.encodeSync('jpeg', 92),
    rgba: ctx.getImageData(0, 0, SIZE, SIZE).data,
  };
}

/** Seamless loop that the device plays forever. */
export function renderSteady(spec, { frames = 40, frameMs = 150 } = {}) {
  const { canvas, ctx } = newCanvas();
  const out = [];
  for (let f = 0; f < frames; f++) {
    drawFrame(ctx, spec, f / frames);
    out.push(capture(canvas, ctx));
  }
  return { frames: out, frameMs, kind: 'steady' };
}

/** Phase of the steady loop used for still pictures (glow and shine at a calm moment). */
export const STILL_T = 0.5;

/** One still picture of a screen, showing footer info page number `page`. */
export function renderStill(spec, page = 0) {
  const { canvas, ctx } = newCanvas();
  const n = spec.pages.filter(Boolean).length || 1;
  drawFrame(ctx, spec, STILL_T, { pageT: ((page % n) + 0.5) / n });
  return capture(canvas, ctx);
}

/**
 * One-shot odometer roll from the old digit to the new one, flashing green (up) or red (down).
 * Ends on a long hold so that if it loops while the steady animation uploads, it barely shows.
 */
export function renderRoll(spec, fromDigit, dir) {
  const { canvas, ctx } = newCanvas();
  const out = [];
  const rollN = 8, holdN = 12;
  const tint = dir > 0 ? C.green : C.red;
  for (let f = 0; f < rollN + holdN; f++) {
    const t = f / (rollN + holdN);
    if (f < rollN) {
      drawFrame(ctx, spec, t, { pageT: 0, roll: { from: fromDigit, to: spec.digit, p: (f + 1) / rollN, dir }, tint: { color: tint, k: 1 } });
    } else {
      const k = 1 - (f - rollN + 1) / holdN;
      drawFrame(ctx, spec, t, { pageT: 0, tint: { color: tint, k: Math.max(0, k) } });
    }
    out.push(capture(canvas, ctx));
  }
  return { frames: out, frameMs: 55, kind: 'roll', durationMs: (rollN + holdN) * 55 };
}

/** Burst on the block screen when a new block arrives. */
export function renderCelebrate(spec) {
  const { canvas, ctx } = newCanvas();
  const out = [];
  const n = 26;
  for (let f = 0; f < n; f++) {
    drawFrame(ctx, spec, f / n, { pageT: 0, celebrate: f / (n - 1) });
    out.push(capture(canvas, ctx));
  }
  return { frames: out, frameMs: 80, kind: 'celebrate', durationMs: n * 80 };
}

// 4x4 Bayer matrix: a light ordered dither hides banding in the dark orange glow of 256-color GIFs.
const BAYER = [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5].map((v) => (v / 16 - 0.5) * 6);
function dither(rgba) {
  const out = new Uint8ClampedArray(rgba);
  for (let y = 0; y < SIZE; y++) {
    for (let x = 0; x < SIZE; x++) {
      const d = BAYER[(y & 3) * 4 + (x & 3)];
      const o = (y * SIZE + x) * 4;
      out[o] += d; out[o + 1] += d; out[o + 2] += d;
    }
  }
  return out;
}

/** GIF for the web preview and the device's URL mode (the LAN push uses JPEG frames). */
export function toGif(anim) {
  const gif = GIFEncoder();
  for (const fr of anim.frames) {
    const px = dither(fr.rgba);
    const palette = quantize(px, 256);
    const index = applyPalette(px, palette);
    gif.writeFrame(index, SIZE, SIZE, { palette, delay: anim.frameMs });
  }
  gif.finish();
  return Buffer.from(gif.bytes());
}
