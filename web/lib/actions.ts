import { BN } from "@coral-xyz/anchor";
import {
  TOKEN_PROGRAM_ID,
  createAssociatedTokenAccountIdempotentInstruction,
  getAssociatedTokenAddressSync,
} from "@solana/spl-token";
import { PublicKey, SystemProgram } from "@solana/web3.js";
import { REWARD_MINT } from "./config";
import { bountyPda, submissionPda, vaultPda, type BountyProgram } from "./program";
import { toRaw } from "./format";
import type { BountyAccount, Keyed, SubmissionAccount } from "./types";

// The IDL is loaded as plain JSON, so account clients are untyped. Give them shapes here.
// eslint-disable-next-line @typescript-eslint/no-explicit-any
const acc = (program: BountyProgram) => program.account as any;

export async function fetchBounties(program: BountyProgram): Promise<Keyed<BountyAccount>[]> {
  return acc(program).bounty.all();
}

export async function fetchBounty(program: BountyProgram, key: PublicKey): Promise<BountyAccount> {
  return acc(program).bounty.fetch(key);
}

export async function fetchSubmissions(
  program: BountyProgram,
  bounty: PublicKey
): Promise<Keyed<SubmissionAccount>[]> {
  // 8 byte discriminator, then the `bounty` pubkey is the first field.
  return acc(program).submission.all([
    { memcmp: { offset: 8, bytes: bounty.toBase58() } },
  ]);
}

export async function createBounty(
  program: BountyProgram,
  creator: PublicKey,
  input: { title: string; details: string; reward: number; deadline: Date }
) {
  const id = BigInt(Date.now());
  const bounty = bountyPda(creator, id);
  const sig = await program.methods
    .createBounty(
      new BN(id.toString()),
      new BN(toRaw(input.reward).toString()),
      new BN(Math.floor(input.deadline.getTime() / 1000)),
      input.title,
      input.details
    )
    .accountsPartial({
      creator,
      mint: REWARD_MINT,
      bounty,
      vault: vaultPda(bounty),
      creatorAta: getAssociatedTokenAddressSync(REWARD_MINT, creator),
      tokenProgram: TOKEN_PROGRAM_ID,
      systemProgram: SystemProgram.programId,
    })
    .rpc();
  return { sig, bounty };
}

export async function submitWork(
  program: BountyProgram,
  hunter: PublicKey,
  bounty: PublicKey,
  workUri: string
) {
  return program.methods
    .submit(workUri)
    .accountsPartial({
      hunter,
      bounty,
      submission: submissionPda(bounty, hunter),
      systemProgram: SystemProgram.programId,
    })
    .rpc();
}

export async function acceptSubmission(
  program: BountyProgram,
  creator: PublicKey,
  bounty: PublicKey,
  submission: PublicKey,
  hunter: PublicKey
) {
  const hunterAta = getAssociatedTokenAddressSync(REWARD_MINT, hunter);
  return program.methods
    .accept()
    .accountsPartial({
      creator,
      bounty,
      submission,
      vault: vaultPda(bounty),
      hunterAta,
      tokenProgram: TOKEN_PROGRAM_ID,
    })
    // Hunter may never have held this token, so create their account first.
    .preInstructions([
      createAssociatedTokenAccountIdempotentInstruction(creator, hunterAta, hunter, REWARD_MINT),
    ])
    .rpc();
}

export async function cancelBounty(program: BountyProgram, creator: PublicKey, bounty: PublicKey) {
  return program.methods
    .cancel()
    .accountsPartial({
      creator,
      bounty,
      vault: vaultPda(bounty),
      creatorAta: getAssociatedTokenAddressSync(REWARD_MINT, creator),
      tokenProgram: TOKEN_PROGRAM_ID,
    })
    .rpc();
}

export async function refundBounty(program: BountyProgram, creator: PublicKey, bounty: PublicKey) {
  return program.methods
    .refund()
    .accountsPartial({
      creator,
      bounty,
      vault: vaultPda(bounty),
      creatorAta: getAssociatedTokenAddressSync(REWARD_MINT, creator),
      tokenProgram: TOKEN_PROGRAM_ID,
    })
    .rpc();
}
