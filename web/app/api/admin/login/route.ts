import { COOKIE, SESSION_SECONDS, adminConfigured, adminProblem, clientIp, jsonNoStore, locked, makeSession, noteFailure, sameOrigin, tokenOk } from "@/lib/server/admin-auth";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function POST(req: Request) {
  if (!sameOrigin(req)) return jsonNoStore({ error: "Cross-site request refused." }, 403);
  if (!adminConfigured()) return jsonNoStore({ error: adminProblem() }, 503);
  const ip = clientIp(req);
  if (locked(ip)) return jsonNoStore({ error: "Too many wrong tries. Wait an hour." }, 429);

  let given = "";
  try {
    const body = await req.json();
    given = typeof body?.token === "string" ? body.token.trim().slice(0, 500) : "";
  } catch {
    /* treated as a wrong token */
  }
  if (!tokenOk(given)) {
    noteFailure(ip);
    await new Promise((r) => setTimeout(r, 400)); // slows down guessing
    return jsonNoStore({ error: "Wrong token." }, 401);
  }
  const secure = process.env.NODE_ENV === "production" ? "; Secure" : "";
  return jsonNoStore({ ok: true }, 200, {
    "set-cookie": `${COOKIE}=${makeSession()}; Path=/; HttpOnly; SameSite=Strict; Max-Age=${SESSION_SECONDS}${secure}`,
  });
}
