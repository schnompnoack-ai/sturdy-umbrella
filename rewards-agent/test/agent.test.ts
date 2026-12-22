import { test } from 'node:test';
import assert from 'node:assert/strict';
import { RewardsAgent, type AgentOptions } from '../src/agent.js';
import { ManualApprovalGate } from '../src/approval.js';
import { HashChainAudit, MemoryAuditSink } from '../src/audit.js';
import type { SecurityPolicy } from '../src/security.js';
import type { ClaimRequest, Hex, RewardCandidate, RewardsAdapter, Signer } from '../src/types.js';

const CONTRACT: Hex = '0x1111111111111111111111111111111111111111';
const WALLET: Hex = '0x2222222222222222222222222222222222222222';
const OTHER: Hex = '0x3333333333333333333333333333333333333333';

const policy: SecurityPolicy = {
  allowedChainIds: [1],
  allowedContracts: [CONTRACT],
  allowedRecipients: [WALLET],
  minRewardWei: 500n,
  maxRewardWei: 10_000n,
  maxGasWei: 200n,
  maxNativeBalanceWei: 10_000n,
  maxClaimsPerRun: 5,
};

const dryRun: AgentOptions = { dryRun: true, maxClaimsPerRun: 5 };

function candidate(overrides: Partial<RewardCandidate> = {}): RewardCandidate {
  return {
    adapter: 'test',
    chainId: 1,
    contract: CONTRACT,
    recipient: WALLET,
    claimable: true,
    rewardAmount: 1_000n,
    estimatedGasWei: 100n,
    nativeBalanceWei: 1_000n,
    ...overrides,
  };
}

function adapter(candidates: RewardCandidate[]): RewardsAdapter {
  return {
    id: 'test',
    discover: async () => candidates,
    buildClaim: async (c) => ({ chainId: c.chainId, contract: c.contract, data: '0x', recipient: c.recipient, valueWei: 0n }),
  };
}

function createAgent(candidates: RewardCandidate[], options: AgentOptions = dryRun, p: SecurityPolicy = policy) {
  const sent: ClaimRequest[] = [];
  const signer: Signer = {
    signAndSend: async (request) => {
      sent.push(request);
      return '0xabc';
    },
  };
  const gate = new ManualApprovalGate(async () => true);
  return { agent: new RewardsAgent([adapter(candidates)], signer, options, p, gate, new MemoryAuditSink()), sent };
}

async function reasons(candidates: RewardCandidate[], options?: AgentOptions, p?: SecurityPolicy) {
  const { agent, sent } = createAgent(candidates, options, p);
  const results = await agent.run();
  assert.equal(sent.length, 0);
  return results.map((r) => r.reason ?? 'submitted');
}

test('refuses live claims while they are locked', () => {
  assert.throws(() => createAgent([candidate()], { dryRun: false, maxClaimsPerRun: 1 }), /live-claims-disabled/);
});

test('a dry run accepts a candidate that passes the policy, without signing', async () => {
  const [result] = await reasons([candidate()]);
  assert.match(result ?? '', /^dry-run:0x[0-9a-f]{64}$/);
});

test('rejects candidates that fail the policy', async () => {
  assert.deepEqual(
    await reasons([
      candidate({ chainId: 2 }),
      candidate({ contract: OTHER }),
      candidate({ recipient: OTHER }),
      candidate({ rewardAmount: 499n }),
      candidate({ rewardAmount: 10_001n }),
      candidate({ estimatedGasWei: 201n }),
      candidate({ nativeBalanceWei: 10_001n }),
      candidate({ nativeBalanceWei: 99n }),
    ]),
    [
      'chain-not-allowed:2',
      'contract-not-allowed',
      'recipient-not-allowed',
      'reward-below-minimum',
      'reward-limit-exceeded',
      'gas-limit-exceeded',
      'native-balance-policy-violation',
      'insufficient-gas-balance',
    ],
  );
});

test('maxGasWei of 0 blocks every candidate', async () => {
  assert.deepEqual(await reasons([candidate({ estimatedGasWei: 0n })], dryRun, { ...policy, maxGasWei: 0n }), ['gas-limit-exceeded']);
});

test('a dry run stops at maxClaimsPerRun', async () => {
  const results = await reasons([candidate(), candidate(), candidate()], { dryRun: true, maxClaimsPerRun: 2 });
  assert.equal(results.length, 2);
  assert.ok(results.every((r) => r.startsWith('dry-run:0x')));
});

test('refuses a claim limit above the policy', async () => {
  await assert.rejects(createAgent([], { dryRun: true, maxClaimsPerRun: 6 }).agent.run(), /invalid-claim-limit/);
});

test('an approval token works once, only for its digest and only before it expires', async () => {
  const gate = new ManualApprovalGate(async () => true);
  const request: ClaimRequest = { chainId: 1, contract: CONTRACT, data: '0x', recipient: WALLET, valueWei: 0n };
  const token = await gate.requestApproval(request, '0xaa');
  assert.ok(token);
  assert.equal(await gate.consumeApproval(token, '0xbb'), false);
  assert.equal(await gate.consumeApproval(token, '0xaa'), true);
  assert.equal(await gate.consumeApproval(token, '0xaa'), false);
  const expired = { ...(await gate.requestApproval(request, '0xaa'))!, expiresAt: Date.now() - 1 };
  assert.equal(await gate.consumeApproval(expired, '0xaa'), false);
});

test('the audit hash chain links each event to the previous one', async () => {
  const sink = new MemoryAuditSink();
  const audit = new HashChainAudit(sink);
  await audit.append({ id: '1', at: 't', event: 'a', status: 'accepted', details: {} });
  await audit.append({ id: '2', at: 't', event: 'b', status: 'accepted', details: {} });
  const [first, second] = sink.events;
  assert.equal(first?.previousHash, undefined);
  assert.equal(second?.previousHash, first?.hash);
});
