import { readFounder } from "@/lib/server/data";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

// Public: the founder coin, if one has been recorded (or TOKEN_CA is set).
export async function GET() {
  const f = readFounder();
  const body = f
    ? { mint: f.mint, name: f.name, symbol: f.symbol, cluster: f.cluster }
    : process.env.TOKEN_CA?.trim()
      ? { mint: process.env.TOKEN_CA.trim(), name: "", symbol: "", cluster: "mainnet" }
      : {};
  return new Response(JSON.stringify(body), { headers: { "content-type": "application/json", "cache-control": "public, max-age=60" } });
}
