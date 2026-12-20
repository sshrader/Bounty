/* eslint-disable @typescript-eslint/no-explicit-any */
// Launches one coin on pump.fun from the connected wallet, with an optional first buy, in a single transaction.
// Adapted from sshrader/trumppad src/pump.js and src/common.js, without the creator fee split.
// A launch with a first buy does not fit in one transaction on its own, so it uses an address lookup table
// (set up once per wallet) to keep creating the coin and the first buy atomic. A launch without a first buy needs no table.
import {
  AddressLookupTableAccount,
  AddressLookupTableProgram,
  ComputeBudgetProgram,
  Connection,
  Keypair,
  PublicKey,
  Transaction,
  TransactionMessage,
  VersionedTransaction,
  LAMPORTS_PER_SOL,
} from "@solana/web3.js";
import { NATIVE_MINT } from "@solana/spl-token";
import { PUMP_SDK, OnlinePumpSdk, getBuyTokenAmountFromSolAmount } from "@pump-fun/pump-sdk";
import BN from "bn.js";
import { inspectPump } from "./guard";

export const MAX_TX_BYTES = 1232;
const COST_FLOOR_SOL = 0.05; // rough rent and network fees for one launch, plus the one-time lookup table

export interface Coin {
  name: string;
  symbol: string;
  uri: string;
}

export type Step = (label: string) => (state: "run" | "ok" | "err" | "warn", detail?: string, href?: string) => void;

export async function buildInstructions(args: { global: any; feeConfig: any; user: PublicKey; mint: PublicKey; coin: Coin; lamports: BN }) {
  const { global, feeConfig, user, mint, coin, lamports } = args;
  const base = { global, mint, name: coin.name, symbol: coin.symbol, uri: coin.uri, creator: user, user, mayhemMode: false };
  if (lamports.gtn(0)) {
    // A brand new coin has no curve yet, so the first buy is priced against a fresh one.
    const amount = getBuyTokenAmountFromSolAmount({ global, feeConfig, mintSupply: null, bondingCurve: null, amount: lamports, quoteMint: NATIVE_MINT } as any);
    if (amount.lten(0)) throw new Error("That first buy returns no tokens. Try a larger amount.");
    return PUMP_SDK.createV2AndBuyV2Instructions({ amount, quoteAmount: lamports, slippage: 1, ...base } as any);
  }
  return [await PUMP_SDK.createV2Instruction(base as any)];
}

// Builds the transaction (no signatures yet) and runs the pre-signing check on it. The program picks its fee accounts at
// random, so with a lookup table the build is repeated until the accounts it picked are ones the table holds.
export async function buildLaunchTx(args: {
  global: any;
  feeConfig: any;
  user: PublicKey;
  mint: PublicKey;
  coin: Coin;
  lamports: BN;
  blockhash: string;
  priority: number;
  table?: AddressLookupTableAccount | null;
}) {
  const pre = [ComputeBudgetProgram.setComputeUnitLimit({ units: 600000 })];
  if (args.priority) pre.push(ComputeBudgetProgram.setComputeUnitPrice({ microLamports: args.priority }));
  const tables = args.table ? [args.table] : [];
  let smallest = Infinity;
  for (let i = 0; i < (args.table ? 150 : 1); i++) {
    const ixs = await buildInstructions(args);
    let msg: any, tx: VersionedTransaction, size: number;
    try {
      msg = new TransactionMessage({ payerKey: args.user, recentBlockhash: args.blockhash, instructions: [...pre, ...ixs] }).compileToV0Message(tables);
      tx = new VersionedTransaction(msg);
      size = tx.serialize().length;
    } catch (e: any) {
      if (!/overrun|too large|range/i.test(errText(e))) throw e;
      smallest = Infinity;
      continue;
    }
    smallest = Math.min(smallest, size);
    if (size <= MAX_TX_BYTES) {
      inspectPump(msg, msg.getAccountKeys({ addressLookupTableAccounts: tables }), {
        user: args.user,
        mint: args.mint,
        name: args.coin.name,
        symbol: args.coin.symbol,
        uri: args.coin.uri,
        lamports: BigInt(args.lamports.toString()),
      });
      return { tx, size };
    }
  }
  return { tx: null, size: smallest };
}

// ---------- lookup table ----------
const LUT_CHUNK = 18;
const keysOf = (ixs: any[]) => {
  const out = new Set<string>();
  for (const ix of ixs) {
    out.add(ix.programId.toBase58());
    for (const k of ix.keys) out.add(k.pubkey.toBase58());
  }
  return out;
};

// Addresses that stay the same from one coin to the next, which is what the table holds. Found by building for throwaway
// coins until the program's random choices have been seen enough times.
export async function sharedAddresses(args: { global: any; feeConfig: any; user: PublicKey }): Promise<string[]> {
  const sample = async () =>
    keysOf(await buildInstructions({ ...args, mint: Keypair.generate().publicKey, lamports: new BN(1000000), coin: { name: "x", symbol: "x", uri: "x" } }));
  const first = await sample();
  let best: string[] = [];
  for (let i = 0; i < 120; i++) {
    const other = await sample();
    const both = [...first].filter((k) => other.has(k) && k !== args.user.toBase58());
    if (both.length > best.length) best = both;
  }
  return best;
}

const tableKeyName = (cluster: string, user: PublicKey) => `bounty-admin-lut:${cluster}:${user.toBase58()}`;
const savedTable = (cluster: string, user: PublicKey) => {
  try {
    return localStorage.getItem(tableKeyName(cluster, user));
  } catch {
    return null;
  }
};
const saveTable = (cluster: string, user: PublicKey, addr: string) => {
  try {
    localStorage.setItem(tableKeyName(cluster, user), addr);
  } catch {
    /* only a convenience */
  }
};

type SignTx = <T extends Transaction | VersionedTransaction>(tx: T) => Promise<T>;

async function signSendLegacy(conn: Connection, user: PublicKey, sign: SignTx, tx: Transaction, explorer: (s: string) => string) {
  const latest = await conn.getLatestBlockhash("confirmed");
  tx.feePayer = user;
  tx.recentBlockhash = latest.blockhash;
  const sim = await conn.simulateTransaction(tx);
  if (sim.value.err) throw new Error("The network rejected it: " + JSON.stringify(sim.value.err) + ". " + (sim.value.logs || []).slice(-4).join(" | "));
  const signed = await sign(tx);
  void explorer;
  return sendAndPoll(conn, signed.serialize(), latest.lastValidBlockHeight);
}

// Finds or builds this wallet's lookup table. Building it takes a wallet approval or two, the first time only.
async function lookupTable(opts: { conn: Connection; cluster: string; user: PublicKey; sign: SignTx; args: { global: any; feeConfig: any; user: PublicKey }; explorer: (s: string) => string }, step: Step) {
  const { conn, cluster, user, sign, args, explorer } = opts;
  let table: AddressLookupTableAccount | null = null;
  const saved = savedTable(cluster, user);
  if (saved) {
    try {
      table = (await conn.getAddressLookupTable(new PublicKey(saved))).value;
    } catch {
      table = null;
    }
    // Only a table this wallet controls is trusted, so an altered saved value cannot swap in someone else's.
    if (table && !(table.state.authority && table.state.authority.equals(user))) table = null;
  }
  const keys = await sharedAddresses(args);
  const have = new Set(table ? table.state.addresses.map((x) => x.toBase58()) : []);
  const missing = keys.filter((k) => !have.has(k));
  // A saved table made for other random fee accounts is still good: launches are rebuilt until they pick ones it holds.
  if (table && missing.length <= 4) {
    step("Lookup table")("ok", "Using your saved table");
    return table;
  }

  let tableKey: PublicKey | null = table ? table.key : null;
  for (let i = 0; i < missing.length; i += LUT_CHUNK) {
    const n = ` ${i / LUT_CHUNK + 1} of ${Math.ceil(missing.length / LUT_CHUNK)}`;
    for (let attempt = 0; ; attempt++) {
      const tx = new Transaction();
      const creating = !tableKey || (!table && i === 0);
      if (creating) {
        // A node a little behind can refuse the newest slot, so use a finalized one and go older on a retry.
        const slot = Math.max(0, (await conn.getSlot("finalized")) - attempt * 24);
        const [ix, addr] = AddressLookupTableProgram.createLookupTable({ authority: user, payer: user, recentSlot: slot });
        tx.add(ix);
        tableKey = addr;
      }
      tx.add(AddressLookupTableProgram.extendLookupTable({ payer: user, authority: user, lookupTable: tableKey!, addresses: missing.slice(i, i + LUT_CHUNK).map((k) => new PublicKey(k)) }));
      const done = step("Lookup table (one time)" + n);
      try {
        const sig = await signSendLegacy(conn, user, sign, tx, explorer);
        done("ok", "Confirmed", explorer(sig));
        break;
      } catch (e: any) {
        done("err", errText(e));
        if (!creating || attempt >= 3 || !/not a recent slot|invalid instruction data/i.test(errText(e))) throw e;
        await wait(1000);
      }
    }
    saveTable(cluster, user, tableKey!.toBase58()); // remembered early, so a declined second step is picked up next time
  }
  for (let i = 0; i < 20; i++) {
    const t = (await conn.getAddressLookupTable(tableKey!)).value;
    if (t && missing.every((k) => t.state.addresses.some((x) => x.toBase58() === k))) {
      await wait(2500);
      return t;
    }
    await wait(1000);
  }
  throw new Error("The lookup table was created but is not readable yet. Press Launch again in a few seconds.");
}

const wait = (ms: number) => new Promise((r) => setTimeout(r, ms));
export const errText = (e: any): string => {
  if (e && e.code === 4001) return "You declined the request.";
  let m = (e && e.message) || String(e);
  const logs = e && e.logs;
  if (Array.isArray(logs) && logs.length) m += " Logs: " + logs.slice(-3).join(" | ");
  return m;
};

async function phase<T>(step: Step, label: string, fn: (done: ReturnType<Step>) => Promise<T>): Promise<T> {
  const done = step(label);
  try {
    return await fn(done);
  } catch (e) {
    done("err", errText(e));
    throw e;
  }
}

export async function sendAndPoll(conn: Connection, raw: Uint8Array, lastValidBlockHeight: number): Promise<string> {
  const sig = await conn.sendRawTransaction(raw, { skipPreflight: false, preflightCommitment: "processed" });
  for (let i = 0; i < 80; i++) {
    let st: any = null;
    try {
      st = (await conn.getSignatureStatuses([sig])).value[0];
    } catch {
      /* ask again */
    }
    if (st && st.err) throw Object.assign(new Error("Transaction failed: " + JSON.stringify(st.err)), { signature: sig });
    if (st && (st.confirmationStatus === "confirmed" || st.confirmationStatus === "finalized")) return sig;
    if (i > 0 && i % 4 === 0) {
      let height = 0;
      try {
        height = await conn.getBlockHeight("confirmed");
      } catch {
        /* ask again */
      }
      if (height > lastValidBlockHeight) {
        const last = (await conn.getSignatureStatuses([sig], { searchTransactionHistory: true })).value[0];
        if (last && !last.err) return sig;
        throw Object.assign(new Error("The transaction expired before it was confirmed, so nothing happened. Try again and approve it promptly."), { signature: sig });
      }
    }
    await wait(1200);
  }
  throw Object.assign(new Error("Still waiting after about 90 seconds. Check the signature on Solana Explorer before launching again."), { signature: sig });
}

export interface LaunchResult {
  mint: string;
  signature: string;
}

export async function launchCoin(
  opts: {
    conn: Connection;
    cluster: string;
    user: PublicKey;
    signTransaction: SignTx;
    coin: Coin;
    buySol: number;
    priority: number;
    explorer: (sig: string) => string;
  },
  step: Step
): Promise<LaunchResult> {
  const { conn, user, signTransaction, coin, buySol } = opts;

  const ctx = await phase(step, "Wallet and network check", async (done) => {
    const online = new OnlinePumpSdk(conn);
    const [global, bal] = await Promise.all([online.fetchGlobal(), conn.getBalance(user)]);
    let feeConfig: any = null;
    try {
      feeConfig = await online.fetchFeeConfig();
    } catch {
      /* the quote also works without it */
    }
    const need = buySol * 1.03 + COST_FLOOR_SOL;
    if (bal / LAMPORTS_PER_SOL < need) throw new Error(`This wallet has ${(bal / LAMPORTS_PER_SOL).toFixed(3)} SOL and the launch needs about ${need.toFixed(3)} SOL.`);
    done("ok", `${(bal / LAMPORTS_PER_SOL).toFixed(3)} SOL available`);
    return { global, feeConfig };
  });

  const mint = Keypair.generate();
  const lamports = new BN(Math.round(buySol * LAMPORTS_PER_SOL));
  // A first buy makes the launch too large for one transaction, so it uses the wallet's lookup table.
  const table = buySol > 0 ? await lookupTable({ conn, cluster: opts.cluster, user, sign: signTransaction, args: { ...ctx, user }, explorer: opts.explorer }, step) : null;
  const built = await phase(step, "Build and check the launch", async (done) => {
    const latest = await conn.getLatestBlockhash("confirmed");
    const b = await buildLaunchTx({ ...ctx, user, mint: mint.publicKey, coin, lamports, blockhash: latest.blockhash, priority: opts.priority, table });
    if (!b.tx) throw new Error("This launch is too large for one transaction. Try a shorter name, or a smaller first buy of 0.");
    done("ok", `One transaction (${b.size} bytes), checked`);
    return b as { tx: VersionedTransaction; size: number };
  });

  await phase(step, "Dry run", async (done) => {
    const sim = await conn.simulateTransaction(built.tx, { sigVerify: false, replaceRecentBlockhash: true });
    if (sim.value.err) throw new Error("The network rejected the launch: " + JSON.stringify(sim.value.err) + ". " + (sim.value.logs || []).slice(-4).join(" | "));
    done("ok", "The network accepts the launch");
  });

  // A transaction is only good for about 30 seconds, so a fresh blockhash is taken right before the wallet is asked.
  const approved = await phase(step, "Approve in your wallet", async (done) => {
    for (let n = 1; ; n++) {
      const latest = await conn.getLatestBlockhash("confirmed");
      built.tx.message.recentBlockhash = latest.blockhash;
      built.tx.signatures = built.tx.signatures.map(() => new Uint8Array(64));
      const signed = await signTransaction(built.tx);
      let height = 0;
      try {
        height = await conn.getBlockHeight("confirmed");
      } catch {
        /* send and see */
      }
      if (height <= latest.lastValidBlockHeight - 15) {
        signed.sign([mint]); // the wallet signs first, then the new coin signs its own launch
        done("ok", "Approved");
        return { signed, latest };
      }
      if (n >= 3) throw new Error("Approval took too long (the network allows about 30 seconds), so nothing was sent. Try again and approve right away.");
      done("run", "That approval took too long, so nothing was sent. Approve the new request in your wallet");
    }
  });

  return phase(step, "Launch", async (done) => {
    let sig = "";
    try {
      sig = await sendAndPoll(conn, approved.signed.serialize(), approved.latest.lastValidBlockHeight);
    } catch (e: any) {
      if (e.signature) done("err", errText(e), opts.explorer(e.signature));
      throw e;
    }
    done("ok", "Coin created", opts.explorer(sig));
    return { mint: mint.publicKey.toBase58(), signature: sig };
  });
}
