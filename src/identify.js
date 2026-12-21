// Device helpers shared by the CLI and the setup page: LAN discovery and the "which screen is
// which" test pattern.
import { createCanvas } from '@napi-rs/canvas';
import './render/draw.js'; // registers fonts

/**
 * Ask Divoom's cloud which devices share this network's public IP. This is a convenience only:
 * if Divoom ever shuts the service down, type the IP by hand (find it in your router).
 */
export async function discover() {
  const res = await fetch('https://app.divoom-gz.com/Device/ReturnSameLANDevice', {
    method: 'POST',
    signal: AbortSignal.timeout(8000),
  });
  const j = await res.json();
  return (j.DeviceList ?? []).map((d) => ({
    name: d.DeviceName,
    ip: d.DevicePrivateIP,
    hardware: d.Hardware,
    // HW 402 Times Gates listen on another port/path
    port: d.Hardware === 402 ? 9000 : 80,
    path: d.Hardware === 402 ? '/divoom_api' : '/post',
  }));
}

/** Show a big LCD number on each screen so people can read off SCREEN_ORDER. */
export async function showLcdNumbers(gate) {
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
  }
}
