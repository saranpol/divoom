// Minimal client for the Divoom Times Gate local HTTP API (LAN only).
// Docs: https://doc.divoom-gz.com  (TimeGate section)
//
// The gate is a small device and easy to overload: big uploads or requests sent in parallel can
// make it reboot (and sometimes drop off Wi-Fi). So every request goes through one queue, with a
// short pause between requests, and animations go up in small batches.

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

/** Frames per Draw/CommandList request. Measured on a real gate: 40 frames in one request still
 *  works, 5 x 40 in one request froze it. 8 keeps each request around 60 KB. */
export const BATCH = 8;
/** Pause between two requests to the gate. Measured on a real gate: bursts of ~30 pictures
 *  60 ms apart knocked it off Wi-Fi about a minute later (twice). Other projects use >= 500 ms. */
export const GAP_MS = 700;
/** Pixoo firmware is known to stop responding after ~300 pictures without a counter reset
 *  (the pixoo library resets every 32). Resetting is a request too, so do it now and then only. */
export const RESET_EVERY = 200;

export class TimesGate {
  constructor({ ip, port = 80, path = '/post', token = '' }) {
    if (!ip) throw new Error('DIVOOM_IP is not set');
    this.url = `http://${ip}:${port}${path}`;
    this.token = token === '' ? null : Number(token);
    this.picId = 0;
    this.queue = Promise.resolve();
    this.batchOk = true; // falls back to one request per frame if Draw/CommandList is refused
  }

  /** Send one command. Requests never overlap, even when called from several places at once. */
  post(body) {
    const run = this.queue.then(() => this.#send(body));
    this.queue = run.then(() => sleep(GAP_MS), () => sleep(GAP_MS));
    return run;
  }

  async #send(body) {
    const payload = this.token != null ? { ...body, LocalToken: this.token } : body;
    const res = await fetch(this.url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
      signal: AbortSignal.timeout(10_000),
    });
    const text = await res.text();
    let json;
    try { json = JSON.parse(text); } catch { throw new Error(`Bad response to ${body.Command}: ${text.slice(0, 120)}`); }
    if (json.error_code !== 0 && json.error_code !== undefined) {
      throw new Error(`${body.Command} failed: ${JSON.stringify(json)}`);
    }
    return json;
  }

  /** Light request used to check the gate is there before uploading anything. */
  ping() {
    return this.post({ Command: 'Channel/GetAllConf' });
  }

  /** PicID must strictly increase; reset it at startup and before it grows large. */
  async resetGifId() {
    await this.post({ Command: 'Draw/ResetHttpGifId' });
    this.picId = 0;
  }

  async setBrightness(value) {
    return this.post({ Command: 'Channel/SetBrightness', Brightness: Number(value) });
  }

  #frame(lcd, picId, n, i, frameMs, jpeg) {
    const lcdArray = [0, 0, 0, 0, 0];
    lcdArray[lcd] = 1;
    return {
      Command: 'Draw/SendHttpGif',
      LcdArray: lcdArray,
      PicNum: n,
      PicWidth: 128,
      PicOffset: i,
      PicID: picId,
      PicSpeed: frameMs,
      PicData: Buffer.from(jpeg).toString('base64'),
    };
  }

  /** Upload an animation (array of JPEG buffers) to one LCD. The device loops it.
   *  A single frame shows at once; several frames show "loading" until the last one arrives. */
  async sendAnimation(lcd, jpegFrames, frameMs) {
    if (this.picId >= RESET_EVERY) await this.resetGifId();
    const picId = ++this.picId;
    const n = jpegFrames.length;
    const cmds = jpegFrames.map((j, i) => this.#frame(lcd, picId, n, i, frameMs, j));
    if (n > 1 && this.batchOk) {
      try {
        for (let i = 0; i < n; i += BATCH) await this.post({ Command: 'Draw/CommandList', CommandList: cmds.slice(i, i + BATCH) });
        return;
      } catch (e) {
        if (!/CommandList failed/.test(e.message)) throw e;
        this.batchOk = false; // firmware without CommandList: send frame by frame from now on
      }
    }
    for (const c of cmds) await this.post(c);
  }

  /** Show one still picture on one LCD (no "loading" screen). */
  sendStill(lcd, jpeg) {
    return this.sendAnimation(lcd, [jpeg], 1000);
  }

  /** Let the device download a GIF itself (URL mode). The URL must be reachable from the gate. */
  async playGifUrl(lcd, url) {
    const lcdArray = [0, 0, 0, 0, 0];
    lcdArray[lcd] = 1;
    return this.post({ Command: 'Device/PlayGif', LcdArray: lcdArray, FileName: url });
  }
}
