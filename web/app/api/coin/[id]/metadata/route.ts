import fs from "node:fs";
import path from "node:path";
import { ID_RE, IMG_DIR, META_DIR } from "@/lib/server/data";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

// Public: wallets and pump.fun read this to show the coin.
export async function GET(_req: Request, ctx: { params: Promise<{ id: string }> }) {
  const { id } = await ctx.params;
  if (!ID_RE.test(id)) return new Response("Not found", { status: 404 });
  try {
    const body = fs.readFileSync(path.join(META_DIR, id + ".json"));
    return new Response(new Uint8Array(body), {
      headers: { "content-type": "application/json", "cache-control": "public, max-age=31536000, immutable", "access-control-allow-origin": "*" },
    });
  } catch {
    return new Response("Not found", { status: 404 });
  }
}
