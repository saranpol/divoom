// A stand-in Times Gate for testing without hardware. It checks the protocol rules the real
// device enforces silently (LocalToken, increasing PicID, consistent frames) and saves what
// each LCD would show to out/fake-gate/lcdN.jpg.
//   npm run fake-gate                         (listens on :9099)
//   DIVOOM_IP=127.0.0.1 DIVOOM_PORT=9099 DIVOOM_TOKEN=1234 npm run push -- --once
import { createServer } from 'node:http';
import { mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { ROOT } from '../config.js';

const PORT = Number(process.env.FAKE_PORT ?? 9099);
const TOKEN = Number(process.env.FAKE_TOKEN ?? 1234);
const out = join(ROOT, 'out', 'fake-gate');
mkdirSync(out, { recursive: true });

let lastPicId = 0;
const pending = new Map(); // picId -> { lcd, frames[], num }
let requests = 0;

function handle(cmd) {
  if (cmd.LocalToken !== TOKEN) return { error_code: 'DeviceToken is err' };
  switch (cmd.Command) {
    case 'Draw/ResetHttpGifId':
      lastPicId = 0;
      pending.clear();
      return { error_code: 0 };
    case 'Draw/SendHttpGif': {
      const { PicID, PicNum, PicOffset, LcdArray, PicData, PicWidth } = cmd;
      if (PicWidth !== 128 || !Array.isArray(LcdArray) || LcdArray.length !== 5) return { error_code: 'Request data illegal json' };
      if (PicNum >= 60) return { error_code: 'PicNum too large' };
      if (PicID < lastPicId || (PicID === lastPicId && !pending.has(PicID))) {
        console.warn(`  ! PicID ${PicID} not increasing (last ${lastPicId}): a real gate would ignore this`);
        return { error_code: 0 };
      }
      lastPicId = PicID;
      const p = pending.get(PicID) ?? { lcd: LcdArray.indexOf(1), frames: [], num: PicNum, speed: cmd.PicSpeed };
      p.frames[PicOffset] = Buffer.from(PicData, 'base64');
      pending.set(PicID, p);
      if (p.frames.filter(Boolean).length === p.num) {
        if (p.frames[0][0] !== 0xff || p.frames[0][1] !== 0xd8) console.warn('  ! frame is not JPEG');
        writeFileSync(join(out, `lcd${p.lcd}.jpg`), p.frames[0]);
        console.log(`  LCD ${p.lcd} <- PicID ${PicID}: ${p.num} frames @ ${p.speed}ms (${p.frames.reduce((a, f) => a + f.length, 0)} bytes)`);
        pending.delete(PicID);
      }
      return { error_code: 0 };
    }
    case 'Draw/CommandList': {
      if (!Array.isArray(cmd.CommandList)) return { error_code: 'Request data illegal json' };
      for (const c of cmd.CommandList) {
        const r = handle({ ...c, LocalToken: TOKEN });
        if (r.error_code !== 0) return r;
      }
      return { error_code: 0 };
    }
    case 'Device/PlayGif':
      console.log(`  LCD ${cmd.LcdArray.indexOf(1)} <- download ${cmd.FileName}`);
      return { error_code: 0 };
    default:
      console.log(`  ${cmd.Command}`);
      return { error_code: 0 };
  }
}

createServer((req, res) => {
  let body = '';
  req.on('data', (d) => (body += d));
  req.on('end', () => {
    requests++;
    let reply;
    try { reply = handle(JSON.parse(body)); } catch { reply = { error_code: 'Request data illegal json' }; }
    res.writeHead(200, { 'Content-Type': 'application/json' });
    res.end(JSON.stringify(reply));
  });
}).listen(PORT, () => console.log(`fake Times Gate on http://127.0.0.1:${PORT}/post (LocalToken ${TOKEN})`));

process.on('SIGINT', () => { console.log(`\n${requests} requests`); process.exit(0); });
