// Find the gate, check the connection and show which LCD index is which physical screen.
//   npm run probe
import { config } from '../config.js';
import { TimesGate } from '../divoom.js';
import { discover, showLcdNumbers } from '../identify.js';

try {
  const found = await discover();
  console.log(found.length ? 'Divoom devices on this network:' : 'No Divoom device found via Divoom cloud discovery.');
  for (const d of found) console.log(`  ${d.name}  ${d.ip}  (hardware ${d.hardware})`);
} catch (e) {
  console.log(`discovery unavailable: ${e.message}`);
}

if (!config.divoom.ip) {
  console.log('\nSet DIVOOM_IP (and DIVOOM_TOKEN) in .env or on the /setup page, then run this again.');
  process.exit(0);
}

const gate = new TimesGate(config.divoom);
console.log(`\nPOST ${gate.url}`);
try {
  const info = await gate.post({ Command: 'Channel/GetAllConf' });
  console.log('device answered:', JSON.stringify(info).slice(0, 300));
} catch (e) {
  console.log(`GetAllConf: ${e.message}`);
}
await showLcdNumbers(gate);
console.log('\nRead the numbers left to right and put them in SCREEN_ORDER, e.g. SCREEN_ORDER=0,1,2,3,4');
