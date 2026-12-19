// Hides (or shows again) a paid job on the board. Admin only. The job stays on the chain.
import fs from "node:fs";
import { PublicKey } from "@solana/web3.js";
import { jsonNoStore, requireAdmin } from "@/lib/server/admin-auth";
import { DATA_DIR, HIDDEN_FILE, readHidden } from "@/lib/server/data";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function POST(req: Request) {
  const denied = await requireAdmin(req);
  if (denied) return denied;
  let b: Record<string, unknown>;
  try {
    b = await req.json();
  } catch {
    return jsonNoStore({ error: "Send JSON." }, 400);
  }
  let key: string;
  try {
    key = new PublicKey(String(b.key ?? "")).toBase58();
  } catch {
    return jsonNoStore({ error: "That is not a valid job address." }, 400);
  }
  const set = new Set(readHidden());
  if (b.hidden === false) set.delete(key);
  else set.add(key);
  const list = [...set].slice(-2000);
  fs.mkdirSync(DATA_DIR, { recursive: true });
  fs.writeFileSync(HIDDEN_FILE, JSON.stringify(list));
  return jsonNoStore({ ok: true, hidden: list });
}
