// Minimal client for the Divoom Times Gate local HTTP API (LAN only).
// Docs: https://doc.divoom-gz.com  (TimeGate section)
export class TimesGate {
  constructor({ ip, port = 80, path = '/post', token = '' }) {
    if (!ip) throw new Error('DIVOOM_IP is not set');
    this.url = `http://${ip}:${port}${path}`;
    this.token = token === '' ? null : Number(token);
    this.picId = 0;
  }

  async post(body) {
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

  /** PicID must strictly increase; reset it at startup and before it grows large. */
  async resetGifId() {
    await this.post({ Command: 'Draw/ResetHttpGifId' });
    this.picId = 0;
  }

  async setBrightness(value) {
    return this.post({ Command: 'Channel/SetBrightness', Brightness: Number(value) });
  }

  /** Upload an animation (array of JPEG buffers) to one LCD. The device loops it. */
  async sendAnimation(lcd, jpegFrames, frameMs) {
    if (this.picId >= 900) await this.resetGifId();
    const picId = ++this.picId;
    const lcdArray = [0, 0, 0, 0, 0];
    lcdArray[lcd] = 1;
    for (let i = 0; i < jpegFrames.length; i++) {
      await this.post({
        Command: 'Draw/SendHttpGif',
        LcdArray: lcdArray,
        PicNum: jpegFrames.length,
        PicWidth: 128,
        PicOffset: i,
        PicID: picId,
        PicSpeed: frameMs,
        PicData: Buffer.from(jpegFrames[i]).toString('base64'),
      });
    }
  }

  /** Let the device download a GIF itself (URL mode). The URL must be reachable from the gate. */
  async playGifUrl(lcd, url) {
    const lcdArray = [0, 0, 0, 0, 0];
    lcdArray[lcd] = 1;
    return this.post({ Command: 'Device/PlayGif', LcdArray: lcdArray, FileName: url });
  }
}
