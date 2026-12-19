// Remembers paid jobs on the server. When a poster takes a paid job down on the chain, the board keeps
// showing it until the admin hides it. The server reads the chain itself, so the list cannot be forged.
import fs from "node:fs";
import { BorshAccountsCoder, utils, type Idl } from "@coral-xyz/anchor";
import { Connection } from "@solana/web3.js";
import idl from "@/lib/idl.json";
import { PROGRAM_ID, RPC } from "@/lib/config";
import { ARCHIVE_FILE, DATA_DIR } from "@/lib/server/data";

export interface PaidRecord {
  key: string;
  title: string;
  reward: string; // lamports
  winner: string;
  submissions: number;
  seenAt: number;
}

export function readArchive(): PaidRecord[] {
  try {
    const v = JSON.parse(fs.readFileSync(ARCHIVE_FILE, "utf8"));
    return Array.isArray(v) ? v : [];
  } catch {
    return [];
  }
}

function writeArchive(list: PaidRecord[]) {
  fs.mkdirSync(DATA_DIR, { recursive: true });
  fs.writeFileSync(ARCHIVE_FILE, JSON.stringify(list.slice(-2000)));
}

const coder = new BorshAccountsCoder(idl as Idl);
let lastSync = 0;

// Looks at the chain (at most every 5 seconds) and adds any newly paid job to the archive.
export async function syncArchive(force = false): Promise<PaidRecord[]> {
  const list = readArchive();
  if (!PROGRAM_ID || (!force && Date.now() - lastSync < 5000)) return list;
  lastSync = Date.now();
  const disc = (idl as { accounts: { name: string; discriminator: number[] }[] }).accounts.find((a) => a.name === "Bounty")!.discriminator;
  const conn = new Connection(RPC, "confirmed");
  const found = await conn.getProgramAccounts(PROGRAM_ID, {
    filters: [{ memcmp: { offset: 0, bytes: utils.bytes.bs58.encode(Buffer.from(disc)) } }],
  });
  const have = new Set(list.map((r) => r.key));
  let changed = false;
  for (const { pubkey, account } of found) {
    let b: any;
    try {
      b = coder.decode("Bounty", account.data);
    } catch {
      continue;
    }
    if (!b || !("Paid" in b.status || "paid" in b.status) || have.has(pubkey.toBase58())) continue;
    list.push({
      key: pubkey.toBase58(),
      title: String(b.title),
      reward: b.reward.toString(),
      winner: b.winner ? b.winner.toBase58() : "",
      submissions: Number(b.submission_count ?? b.submissionCount ?? 0),
      seenAt: Date.now(),
    });
    changed = true;
  }
  if (changed) writeArchive(list);
  return list;
}
