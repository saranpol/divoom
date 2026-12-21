import { test } from 'node:test';
import assert from 'node:assert/strict';
import { ema, zoneOf, actionZone } from '../src/cdc.js';

test('ema is seeded with the SMA like Pine ta.ema', () => {
  const e = ema([1, 2, 3, 4, 5], 3);
  assert.deepEqual(e.slice(0, 2), [null, null]);
  assert.equal(e[2], 2); // SMA(1,2,3)
  assert.equal(e[3], 3); // 0.5*4 + 0.5*2
  assert.equal(e[4], 4);
});

test('zone rules match the CDC ActionZone V3 script', () => {
  // bull (fast > slow)
  assert.equal(zoneOf(110, 100, 90), 'green');
  assert.equal(zoneOf(95, 100, 90), 'yellow');
  assert.equal(zoneOf(85, 100, 90), 'orange');
  // bear (fast < slow)
  assert.equal(zoneOf(80, 90, 100), 'red');
  assert.equal(zoneOf(95, 90, 100), 'aqua');
  assert.equal(zoneOf(110, 90, 100), 'blue');
});

test('uptrend ends green with a bull trend, downtrend ends red', () => {
  const mk = (f) => Array.from({ length: 120 }, (_, i) => ({ t: i * 86400, o: f(i), h: f(i), l: f(i), c: f(i) }));
  const up = actionZone(mk((i) => 100 + i));
  assert.equal(up.zone, 'green');
  const vee = actionZone(mk((i) => (i < 60 ? 100 + i : 220 - i * 1.5)));
  assert.equal(vee.zone, 'red');
  assert.equal(vee.trend, 'bear');
  assert.ok(vee.series.signals.includes('sell'));
});
