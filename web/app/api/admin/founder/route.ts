// Records (or clears) the founder coin so the site can show its address. Admin only.
import fs from "node:fs";
import { Connection, PublicKey } from "@solana/web3.js";
import { jsonNoStore, requireAdmin } from "@/lib/server/admin-auth";
import { DATA_DIR, FOUNDER_FILE, type Founder } from "@/lib/server/data";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const MAINNET_GENESIS = "5eykt4UsFv8P8NJdTREpY1vzqKqZKvdpKuc147dw2N9d";
const str = (v: unknown, max: number) => (typeof v === "string" ? v.trim().slice(0, max) : "");

export async function POST(req: Request) {
  const denied = await requireAdmin(req);
  if (denied) return denied;
  let b: Record<string, unknown>;
  try {
    b = await req.json();
  } catch {
    return jsonNoStore({ error: "Send JSON." }, 400);
  }
  if (b.clear === true) {
    fs.rmSync(FOUNDER_FILE, { force: true });
    return jsonNoStore({ ok: true });
  }
  let mint: PublicKey;
  try {
    mint = new PublicKey(str(b.mint, 60));
  } catch {
    return jsonNoStore({ error: "That is not a valid coin address." }, 400);
  }
  const signature = str(b.signature, 120);
  const name = str(b.name, 32), symbol = str(b.symbol, 10);
  if (!/^[1-9A-HJ-NP-Za-km-z]{60,100}$/.test(signature)) return jsonNoStore({ error: "That is not a valid transaction signature." }, 400);
  if (!name || !/^[A-Za-z0-9$._-]{1,10}$/.test(symbol)) return jsonNoStore({ error: "Add the coin name and ticker." }, 400);

  // The server checks the chain itself, so a typo cannot put a wrong address on the site.
  const rpc = process.env.NEXT_PUBLIC_SOLANA_RPC?.trim() || "https://api.devnet.solana.com";
  let cluster: Founder["cluster"];
  try {
    const conn = new Connection(rpc, "confirmed");
    cluster = (await conn.getGenesisHash()) === MAINNET_GENESIS ? "mainnet" : "devnet";
    const [info, st] = await Promise.all([conn.getAccountInfo(mint), conn.getSignatureStatuses([signature], { searchTransactionHistory: true })]);
    if (!info) return jsonNoStore({ error: `No coin exists at that address on ${cluster}.` }, 422);
    const s = st.value[0];
    if (!s || s.err) return jsonNoStore({ error: `That transaction did not succeed on ${cluster}.` }, 422);
  } catch (e) {
    return jsonNoStore({ error: "Could not check the chain: " + (e instanceof Error ? e.message : String(e)) }, 502);
  }
  const rec: Founder = { mint: mint.toBase58(), name, symbol, signature, cluster, at: Date.now() };
  fs.mkdirSync(DATA_DIR, { recursive: true });
  fs.writeFileSync(FOUNDER_FILE, JSON.stringify(rec));
  return jsonNoStore({ ok: true, founder: rec });
}
