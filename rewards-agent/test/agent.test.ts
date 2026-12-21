import { test } from 'node:test';
import assert from 'node:assert/strict';
import { RewardsAgent, type AgentOptions } from '../src/agent.js';
import { ManualApprovalGate } from '../src/approval.js';
import { HashChainAudit, MemoryAuditSink } from '../src/audit.js';
import type { SecurityPolicy } from '../src/security.js';
import type { ApprovalToken, ClaimRequest, Hex, RewardCandidate, RewardsAdapter, Signer } from '../src/types.js';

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

const live: AgentOptions = { dryRun: false, maxClaimsPerRun: 5 };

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

function signer(fail = false): Signer & { sent: ClaimRequest[] } {
  const sent: ClaimRequest[] = [];
  return {
    sent,
    signAndSend: async (request: ClaimRequest, _approval: ApprovalToken) => {
      sent.push(request);
      if (fail) throw new Error('nonce too low');
      return '0xabc';
    },
  };
}

function agent(candidates: RewardCandidate[], options: AgentOptions = live, s = signer(), approve = true) {
  const audit = new MemoryAuditSink();
  const gate = new ManualApprovalGate(async () => approve);
  return { run: () => new RewardsAgent([adapter(candidates)], s, options, policy, gate, audit).run(), signer: s, audit };
}

const reasons = async (a: ReturnType<typeof agent>) => (await a.run()).map((r) => r.reason ?? 'submitted');

test('submits an approved candidate that passes the policy', async () => {
  const a = agent([candidate()]);
  assert.deepEqual(await a.run(), [{ submitted: true, transactionHash: '0xabc' }]);
  assert.equal(a.signer.sent.length, 1);
});

test('rejects candidates that fail the policy, without signing', async () => {
  const a = agent([
    candidate({ chainId: 2 }),
    candidate({ contract: OTHER }),
    candidate({ recipient: OTHER }),
    candidate({ rewardAmount: 499n }),
    candidate({ rewardAmount: 10_001n }),
    candidate({ estimatedGasWei: 201n }),
    candidate({ nativeBalanceWei: 10_001n }),
    candidate({ nativeBalanceWei: 99n }),
  ]);
  assert.deepEqual(await reasons(a), [
    'chain-not-allowed:2',
    'contract-not-allowed',
    'recipient-not-allowed',
    'reward-below-minimum',
    'reward-limit-exceeded',
    'gas-limit-exceeded',
    'native-balance-policy-violation',
    'insufficient-gas-balance',
  ]);
  assert.equal(a.signer.sent.length, 0);
});

test('does not sign without manual approval', async () => {
  const a = agent([candidate()], live, signer(), false);
  assert.deepEqual(await reasons(a), ['manual-approval-required']);
  assert.equal(a.signer.sent.length, 0);
});

test('a dry run stops at maxClaimsPerRun like a live run', async () => {
  const batch = [candidate(), candidate(), candidate()];
  const dry = await reasons(agent(batch, { dryRun: true, maxClaimsPerRun: 2 }));
  assert.equal(dry.length, 2);
  assert.ok(dry.every((r) => r.startsWith('dry-run:0x')));
  assert.deepEqual(await reasons(agent(batch, { dryRun: false, maxClaimsPerRun: 2 })), ['submitted', 'submitted']);
});

test('a failed send counts toward the limit', async () => {
  const a = agent([candidate(), candidate()], { dryRun: false, maxClaimsPerRun: 1 }, signer(true));
  assert.deepEqual(await reasons(a), ['sign-or-send-failed']);
  assert.equal(a.signer.sent.length, 1);
});

test('refuses a claim limit above the policy', async () => {
  await assert.rejects(agent([], { dryRun: true, maxClaimsPerRun: 6 }).run(), /invalid-claim-limit/);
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
