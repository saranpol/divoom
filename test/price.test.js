import { test } from 'node:test';
import assert from 'node:assert/strict';
import { priceSlots } from '../src/render/screens.js';

const show = (p) => {
  const r = priceSlots(p);
  return r.slots.map((d, i) => d + (r.marks[i] ?? '')).join('') + r.suffix;
};

test('5 significant digits on 5 screens, from $1k to $1T', () => {
  assert.equal(show(46262.9), '46,262');
  assert.equal(show(99999.99), '99,999');
  assert.equal(show(100000), '100.00k');
  assert.equal(show(123456), '123.45k'); // truncated, never rounded up
  assert.equal(show(999999), '999.99k');
  assert.equal(show(1_000_000), '1.0000M');
  assert.equal(show(1_234_567), '1.2345M');
  assert.equal(show(12_345_678), '12.345M');
  assert.equal(show(123_456_789), '123.45M');
  assert.equal(show(1.5e9), '1.5000B');
  assert.equal(show(9876.54), '9,876.5');
});

test('each slot is exactly one digit', () => {
  for (const p of [1234, 54321, 123456, 7654321, 87654321, 999999999, 1e12 - 1]) {
    const r = priceSlots(p);
    assert.equal(r.slots.length, 5);
    for (const d of r.slots) assert.match(d, /^\d$/);
  }
});

test('missing price shows dashes', () => {
  assert.deepEqual(priceSlots(null).slots, ['-', '-', '-', '-', '-']);
});
