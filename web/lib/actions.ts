import { BN } from "@coral-xyz/anchor";
import { PublicKey, SystemProgram } from "@solana/web3.js";
import { bountyPda, submissionPda, type BountyProgram } from "./program";
import { toLamports } from "./format";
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
  return acc(program).submission.all([{ memcmp: { offset: 8, bytes: bounty.toBase58() } }]);
}

export async function createBounty(
  program: BountyProgram,
  creator: PublicKey,
  input: { title: string; details: string; rewardSol: number; deadline: Date }
) {
  const id = BigInt(Date.now());
  const bounty = bountyPda(creator, id);
  const sig = await program.methods
    .createBounty(
      new BN(id.toString()),
      new BN(toLamports(input.rewardSol).toString()),
      new BN(Math.floor(input.deadline.getTime() / 1000)),
      input.title,
      input.details
    )
    .accountsPartial({ creator, bounty, systemProgram: SystemProgram.programId })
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
  return program.methods.accept().accountsPartial({ creator, bounty, submission, hunter }).rpc();
}

export async function cancelBounty(program: BountyProgram, creator: PublicKey, bounty: PublicKey) {
  return program.methods.cancel().accountsPartial({ creator, bounty }).rpc();
}

export async function refundBounty(program: BountyProgram, creator: PublicKey, bounty: PublicKey) {
  return program.methods.refund().accountsPartial({ creator, bounty }).rpc();
}

export async function closeBounty(program: BountyProgram, creator: PublicKey, bounty: PublicKey) {
  return program.methods.closeBounty().accountsPartial({ creator, bounty }).rpc();
}
