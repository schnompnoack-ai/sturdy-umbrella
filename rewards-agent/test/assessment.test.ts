import { test } from 'node:test';
import assert from 'node:assert/strict';
import { assessOpportunity, rankOpportunities, type Opportunity } from '../src/assessment.js';

const now = 1_000_000;
const quote = (price: bigint) => ({ microEuroPerToken: price, observedAtMs: now, source: 'Testdaten' });
const base: Opportunity = { id: 'A', rewardUnits: 10_000_000n, rewardDecimals: 6, rewardQuote: quote(1_000_000n), gasWei: 1_000_000_000_000_000n, nativeBalanceWei: 2_000_000_000_000_000n, nativeQuote: quote(2_000_000_000n), claimable: true, verified: true };
test('calculates comparable euro values and conservative costs', () => {
  const a = assessOpportunity(base, now, 60_000);
  assert.equal(a.grossMicroEuro, 10_000_000n); assert.equal(a.gasMicroEuro, 2_000_000n); assert.equal(a.netMicroEuro, 8_000_000n);
});
test('sorts positive estimates before negative and unknown', () => {
  const out = rankOpportunities([{ ...base, id: 'B', rewardUnits: 3_000_000n }, { ...base, id: 'C', verified: false }, base, { ...base, id: 'D', rewardUnits: 1n }], now, 60_000);
  assert.deepEqual(out.map(x => x.id), ['A', 'B', 'D', 'C']);
});
test('refuses stale, future or missing prices, and unverified claims', () => {
  for (const change of [{ rewardQuote: undefined }, { rewardQuote: { ...quote(1n), observedAtMs: now - 60_001 } }, { nativeQuote: { ...quote(1n), observedAtMs: now + 1 } }, { verified: false }]) assert.equal(assessOpportunity({ ...base, ...change }, now, 60_000).status, 'ungeprüft');
});
test('recognizes expired claims and insufficient gas balances', () => {
  assert.equal(assessOpportunity({ ...base, expiresAtMs: now }, now, 60_000).reason, 'Frist abgelaufen');
  assert.equal(assessOpportunity({ ...base, nativeBalanceWei: 0n }, now, 60_000).status, 'nicht-lohnend');
});
test('rounds fractions conservatively', () => {
  const a = assessOpportunity({ ...base, rewardUnits: 1n, rewardDecimals: 6, rewardQuote: quote(1n), gasWei: 1n, nativeQuote: quote(1n) }, now, 60_000);
  assert.equal(a.grossMicroEuro, 0n); assert.equal(a.gasMicroEuro, 1n); assert.equal(a.status, 'nicht-lohnend');
});
