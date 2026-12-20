import { Keypair, SystemProgram, TransactionInstruction } from "@solana/web3.js";
import { PUMP_PROGRAM_ID } from "@pump-fun/pump-sdk";
import { check } from "../lib/pump/claim";

const a = Keypair.generate().publicKey, b = Keypair.generate().publicKey;
let pass = 0, fail = 0;
const expect = (name: string, fn: () => void, throws: boolean) => {
  let threw = false;
  try { fn(); } catch { threw = true; }
  if (threw === throws) { pass++; console.log("PASS", name); } else { fail++; console.log("FAIL", name); }
};
const pump = new TransactionInstruction({ programId: PUMP_PROGRAM_ID, keys: [], data: Buffer.alloc(8) });
expect("pump instruction allowed", () => check([pump]), false);
expect("empty claim refused", () => check([]), true);
expect("unknown program refused", () => check([pump, new TransactionInstruction({ programId: b, keys: [], data: Buffer.alloc(1) })]), true);
expect("SOL transfer out refused", () => check([pump, SystemProgram.transfer({ fromPubkey: a, toPubkey: b, lamports: 1 })]), true);
expect("system account setup allowed", () => check([pump, SystemProgram.createAccount({ fromPubkey: a, newAccountPubkey: b, lamports: 1, space: 0, programId: SystemProgram.programId })]), false);
console.log(`${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
