/* eslint-disable @typescript-eslint/no-explicit-any */
// Claims pump.fun creator fees for the connected wallet. The fees are paid to the wallet that launched the coin,
// and the transaction only moves them from pump's creator vaults into that same wallet.
import { ComputeBudgetProgram, Connection, PublicKey, SystemProgram, Transaction, TransactionInstruction, VersionedTransaction } from "@solana/web3.js";
import { ASSOCIATED_TOKEN_PROGRAM_ID, TOKEN_2022_PROGRAM_ID, TOKEN_PROGRAM_ID } from "@solana/spl-token";
import { OnlinePumpSdk, PUMP_AMM_PROGRAM_ID, PUMP_PROGRAM_ID, SOL_LIKE_QUOTE_MINTS } from "@pump-fun/pump-sdk";
import { MAX_TX_BYTES, sendAndPoll } from "./launch";

type SignTx = <T extends Transaction | VersionedTransaction>(tx: T) => Promise<T>;

export interface Claimable {
  sol: number; // SOL waiting, across pump and pump-amm
  otherTokens: number; // how many non-SOL quote mints also have a balance
}

export async function checkClaimable(conn: Connection, wallet: PublicKey): Promise<Claimable> {
  const sdk = new OnlinePumpSdk(conn);
  const rows = await sdk.getCreatorVaultQuoteBalances(wallet);
  let lamports = 0n;
  let other = 0;
  for (const r of rows) {
    const total = BigInt(r.total.toString());
    if (total === 0n) continue;
    if (SOL_LIKE_QUOTE_MINTS.some((m: PublicKey) => m.equals(r.mint))) lamports += total;
    else other++;
  }
  return { sol: Number(lamports) / 1e9, otherTokens: other };
}

const ALLOWED = new Set<string>([
  PUMP_PROGRAM_ID.toBase58(),
  PUMP_AMM_PROGRAM_ID.toBase58(),
  SystemProgram.programId.toBase58(),
  TOKEN_PROGRAM_ID.toBase58(),
  TOKEN_2022_PROGRAM_ID.toBase58(),
  ASSOCIATED_TOKEN_PROGRAM_ID.toBase58(),
  ComputeBudgetProgram.programId.toBase58(),
]);

// Refuses to sign anything that calls a program other than pump, its AMM, or the usual token and system programs.
export function check(ixs: TransactionInstruction[]) {
  if (!ixs.length) throw new Error("Nothing to claim.");
  for (const ix of ixs) {
    if (!ALLOWED.has(ix.programId.toBase58())) throw new Error("The claim transaction contains an unexpected instruction, so it was not sent.");
    if (ix.programId.equals(SystemProgram.programId)) {
      // Only the plain account setup that wrapping SOL needs. Nothing may send SOL out of the wallet.
      const kind = ix.data.length >= 4 ? ix.data.readUInt32LE(0) : -1;
      if (kind === 2) throw new Error("The claim transaction tries to send SOL out of your wallet, so it was not sent.");
    }
  }
}

async function build(conn: Connection, wallet: PublicKey, ixs: TransactionInstruction[], priority: number) {
  const latest = await conn.getLatestBlockhash("confirmed");
  const tx = new Transaction({ feePayer: wallet, blockhash: latest.blockhash, lastValidBlockHeight: latest.lastValidBlockHeight });
  if (priority > 0) tx.add(ComputeBudgetProgram.setComputeUnitPrice({ microLamports: priority }));
  tx.add(...ixs);
  return { tx, latest };
}

export async function claimFees(
  opts: { conn: Connection; user: PublicKey; signTransaction: SignTx; priority: number },
  step: (name: string) => (state: "ok" | "run" | "err" | "warn", detail?: string) => void
): Promise<string> {
  const { conn, user, signTransaction, priority } = opts;
  const sdk = new OnlinePumpSdk(conn);
  const s = step("Find fees");
  s("run");
  let ixs: TransactionInstruction[] = await sdk.collectCoinCreatorFeeAllQuotesInstructions(user);
  let built = await build(conn, user, ixs, priority);
  if (built.tx.serialize({ requireAllSignatures: false, verifySignatures: false }).length > MAX_TX_BYTES) {
    // Too many token types for one transaction: claim the SOL part now.
    ixs = await sdk.collectCoinCreatorFeeInstructions(user);
    built = await build(conn, user, ixs, priority);
  }
  check(ixs);
  s("ok", `${ixs.length} instructions`);
  const dry = step("Dry run");
  dry("run");
  const sim = await conn.simulateTransaction(built.tx);
  if (sim.value.err) {
    dry("err", JSON.stringify(sim.value.err));
    throw new Error("The dry run failed, so nothing was sent. " + (sim.value.logs ?? []).slice(-3).join(" | "));
  }
  dry("ok");
  const approve = step("Approve in wallet");
  approve("run");
  const signed = await signTransaction(built.tx);
  approve("ok");
  const send = step("Send");
  send("run");
  const sig = await sendAndPoll(conn, signed.serialize(), built.latest.lastValidBlockHeight);
  send("ok", sig);
  return sig;
}
