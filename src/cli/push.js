// Drive the Times Gate without the web server.
//   npm run push            keep the gate updated forever
//   npm run push -- --once  push one snapshot and exit
import '../log.js';
import { Engine } from '../engine.js';
import { startPusher } from '../pusher.js';

const once = process.argv.includes('--once');
await startPusher(new Engine(), { once });
if (once) console.log('done');
