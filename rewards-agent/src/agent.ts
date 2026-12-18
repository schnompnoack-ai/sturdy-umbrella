import type { RewardCandidate, RewardsAdapter, Signer, ClaimResult } from './types.js';

export interface AgentOptions {
  dryRun: boolean;
  maxClaimsPerRun: number;
  /** Candidates with a smaller reward are skipped. */
  minRewardWei: bigint;
  /** Candidates whose estimated gas exceeds this are skipped; 0 blocks every claim. */
  maxGasWei: bigint;
}

export class RewardsAgent {
  private readonly adapters: RewardsAdapter[];
  private readonly signer: Signer;
  private readonly options: AgentOptions;
  constructor(
    adapters: RewardsAdapter[],
    signer: Signer,
    options: AgentOptions,
  ) {
    if (!options.dryRun) throw new Error('live-claims-disabled: Sicherheitsprüfungen fehlen');
    if (!Number.isSafeInteger(options.maxClaimsPerRun) || options.maxClaimsPerRun < 0 || options.minRewardWei < 0n || options.maxGasWei < 0n) throw new Error('invalid-agent-options');
    this.adapters = adapters;
    this.signer = signer;
    this.options = options;
  }

  async run(): Promise<ClaimResult[]> {
    const results: ClaimResult[] = [];
    // Dry runs count toward the limit too, so they report what a live run would do.
    let claims = 0;

    for (const adapter of this.adapters) {
      let candidates: RewardCandidate[];
      try {
        candidates = await adapter.discover();
      } catch (error) {
        results.push({ adapter: adapter.id, submitted: false, reason: `discover-failed: ${message(error)}` });
        continue;
      }

      for (const candidate of candidates) {
        const context = { adapter: adapter.id, chainId: candidate.chainId, contract: candidate.contract };
        const skip = this.skipReason(candidate) ?? (claims >= this.options.maxClaimsPerRun ? 'claim-limit-reached' : undefined);
        if (skip) {
          results.push({ ...context, submitted: false, reason: skip });
          continue;
        }

        claims += 1;
        try {
          const request = await adapter.buildClaim(candidate);
          if (this.options.dryRun) {
            results.push({ ...context, submitted: false, reason: 'dry-run' });
            continue;
          }
          const hash = await this.signer.signAndSend(request);
          results.push({ ...context, submitted: true, transactionHash: hash });
        } catch (error) {
          results.push({ ...context, submitted: false, reason: `claim-failed: ${message(error)}` });
        }
      }
    }
    return results;
  }

  private skipReason(candidate: RewardCandidate): string | undefined {
    if (!candidate.claimable) return 'not-claimable';
    if (candidate.rewardAmount < this.options.minRewardWei) return 'below-min-reward';
    if (this.options.maxGasWei === 0n || candidate.estimatedGasWei > this.options.maxGasWei) return 'gas-above-limit';
    if (candidate.estimatedGasWei > candidate.nativeBalanceWei) return 'insufficient-gas-balance';
    return undefined;
  }
}

function message(error: unknown): string {
  return error instanceof Error ? error.message : String(error);
}
