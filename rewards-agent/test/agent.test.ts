import { test } from 'node:test';
import assert from 'node:assert/strict';
import { RewardsAgent, type AgentOptions } from '../src/agent.js';
import type { Hex, RewardCandidate, RewardsAdapter, Signer } from '../src/types.js';
const addr: Hex = '0x1111111111111111111111111111111111111111';
const candidate = (extra: Partial<RewardCandidate> = {}): RewardCandidate => ({ adapter: 'test', chainId: 1, contract: addr, recipient: addr, claimable: true, rewardAmount: 1000n, estimatedGasWei: 100n, nativeBalanceWei: 1000n, ...extra });
const adapter = (items: RewardCandidate[]): RewardsAdapter => ({ id: 'test', discover: async () => items, buildClaim: async c => ({ chainId: c.chainId, contract: c.contract, data: '0x', recipient: c.recipient, valueWei: 0n }) });
const signer: Signer = { signAndSend: async () => { throw new Error('Darf nicht signieren'); } };
const options: AgentOptions = { dryRun: true, maxClaimsPerRun: 1, minRewardWei: 500n, maxGasWei: 200n };
test('dry run checks and limit without signing', async () => {
  const result = await new RewardsAgent([adapter([candidate(), candidate()])], signer, options).run();
  assert.deepEqual(result.map(x => x.reason), ['dry-run', 'claim-limit-reached']);
});
test('rejects live mode regardless of signer', () => assert.throws(() => new RewardsAgent([], signer, { ...options, dryRun: false }), /live-claims-disabled/));
test('filters candidates and zero gas limit always blocks', async () => {
  const items = [candidate({ claimable: false }), candidate({ rewardAmount: 499n }), candidate({ estimatedGasWei: 201n }), candidate({ nativeBalanceWei: 99n })];
  assert.deepEqual((await new RewardsAgent([adapter(items)], signer, options).run()).map(x => x.reason), ['not-claimable', 'below-min-reward', 'gas-above-limit', 'insufficient-gas-balance']);
  assert.equal((await new RewardsAgent([adapter([candidate({ estimatedGasWei: 0n })])], signer, { ...options, maxGasWei: 0n }).run())[0]?.reason, 'gas-above-limit');
});
test('invalid limits are rejected', () => assert.throws(() => new RewardsAgent([], signer, { ...options, maxClaimsPerRun: -1 }), /invalid-agent-options/));
test('discovery error does not stop another adapter', async () => {
  const broken: RewardsAdapter = { ...adapter([]), id: 'broken', discover: async () => { throw Error('rpc down'); } };
  const results = await new RewardsAgent([broken, adapter([candidate()])], signer, options).run();
  assert.equal(results[0]?.reason, 'discover-failed: rpc down'); assert.equal(results[1]?.reason, 'dry-run');
});
