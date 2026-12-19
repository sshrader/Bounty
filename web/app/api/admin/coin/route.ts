// Saves a coin's picture and details and returns the address the launch will point at. Admin only.
import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import { jsonNoStore, requireAdmin } from "@/lib/server/admin-auth";
import { IMG_DIR, META_DIR, ensureDirs, publicBase } from "@/lib/server/data";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const str = (v: unknown, max: number) => (typeof v === "string" ? v.trim().slice(0, max) : "");
const httpsOrEmpty = (v: unknown, max = 100) => {
  const s = str(v, max);
  if (!s) return "";
  try {
    const u = new URL(s);
    return u.protocol === "https:" ? u.toString() : null;
  } catch {
    return null;
  }
};
const PNG = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
const MAX_IMAGE = 700 * 1024;

export async function POST(req: Request) {
  const denied = await requireAdmin(req);
  if (denied) return denied;
  let b: Record<string, unknown>;
  try {
    b = await req.json();
  } catch {
    return jsonNoStore({ error: "Send JSON." }, 400);
  }
  const name = str(b.name, 32);
  const symbol = str(b.symbol, 10);
  const description = str(b.description, 500);
  if (!name) return jsonNoStore({ error: "Add the coin name (up to 32 characters)." }, 400);
  if (!/^[A-Za-z0-9$._-]{1,10}$/.test(symbol)) return jsonNoStore({ error: "The ticker is 1 to 10 letters, numbers or . _ - $" }, 400);
  const website = httpsOrEmpty(b.website), twitter = httpsOrEmpty(b.twitter), telegram = httpsOrEmpty(b.telegram);
  if (website === null || twitter === null || telegram === null) return jsonNoStore({ error: "Links must start with https://" }, 400);

  const img = typeof b.imageBase64 === "string" ? Buffer.from(b.imageBase64, "base64") : Buffer.alloc(0);
  if (img.length < 100 || img.length > MAX_IMAGE || !img.subarray(0, 8).equals(PNG)) return jsonNoStore({ error: "The picture must be a PNG under 700 KB." }, 400);

  ensureDirs();
  const id = crypto.randomBytes(8).toString("hex");
  const base = publicBase(req);
  const meta: Record<string, string | boolean> = { name, symbol, description, image: `${base}/api/coin/${id}/image`, showName: true };
  if (website) meta.website = website;
  if (twitter) meta.twitter = twitter;
  if (telegram) meta.telegram = telegram;
  fs.writeFileSync(path.join(IMG_DIR, id + ".png"), img);
  fs.writeFileSync(path.join(META_DIR, id + ".json"), JSON.stringify(meta));
  return jsonNoStore({ id, uri: `${base}/api/coin/${id}/metadata` });
}
