import type { BN } from "@coral-xyz/anchor";
import type { PublicKey } from "@solana/web3.js";

export interface BountyAccount {
  creator: PublicKey;
  id: BN;
  mint: PublicKey;
  reward: BN;
  deadline: BN;
  status: object;
  submissionCount: number;
  winner: PublicKey | null;
  bump: number;
  title: string;
  details: string;
}

export interface SubmissionAccount {
  bounty: PublicKey;
  hunter: PublicKey;
  submittedAt: BN;
  bump: number;
  workUri: string;
}

export interface Keyed<T> {
  publicKey: PublicKey;
  account: T;
}
