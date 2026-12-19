// Admin login. The token lives only in the ADMIN_TOKEN environment variable on the server (never NEXT_PUBLIC_).
// A correct token earns a signed, expiring, httpOnly cookie; the token itself is never stored in the browser.
import crypto from "node:crypto";
import { cookies } from "next/headers";

export const COOKIE = "admin_session";
export const SESSION_SECONDS = 8 * 60 * 60;
const MIN_TOKEN_LENGTH = 16;

const token = () => String(process.env.ADMIN_TOKEN ?? "").trim();
export const adminConfigured = () => token().length >= MIN_TOKEN_LENGTH;
export const adminProblem = () =>
  !token() ? "ADMIN_TOKEN is not set on the server." : token().length < MIN_TOKEN_LENGTH ? `ADMIN_TOKEN must be at least ${MIN_TOKEN_LENGTH} characters.` : null;

const sha = (s: string) => crypto.createHash("sha256").update(s).digest();
const key = () => sha("bounty-admin-session:" + token()); // changing ADMIN_TOKEN signs everyone out

export function tokenOk(given: string): boolean {
  if (!adminConfigured()) return false;
  return crypto.timingSafeEqual(sha(given), sha(token()));
}

export function makeSession(): string {
  const exp = String(Date.now() + SESSION_SECONDS * 1000);
  const mac = crypto.createHmac("sha256", key()).update(exp).digest("hex");
  return `${exp}.${mac}`;
}

export function sessionOk(value: string | undefined): boolean {
  if (!value || !adminConfigured()) return false;
  const [exp, mac] = value.split(".");
  if (!exp || !mac || !/^\d+$/.test(exp) || !/^[a-f0-9]{64}$/.test(mac)) return false;
  const want = crypto.createHmac("sha256", key()).update(exp).digest();
  if (!crypto.timingSafeEqual(want, Buffer.from(mac, "hex"))) return false;
  return Number(exp) > Date.now();
}

export async function isAdmin(): Promise<boolean> {
  const jar = await cookies();
  return sessionOk(jar.get(COOKIE)?.value);
}

// ---- wrong-guess limits (kept in memory; fine for a single Railway instance) ----
const WINDOW_MS = 60 * 60 * 1000;
const PER_IP = 10;
const GLOBAL = 100;
const fails = new Map<string, number[]>();
const recent = (id: string) => {
  const now = Date.now();
  const list = (fails.get(id) ?? []).filter((t) => now - t < WINDOW_MS);
  fails.set(id, list);
  return list;
};
export const locked = (ip: string) => recent(ip).length >= PER_IP || recent("*").length >= GLOBAL;
export function noteFailure(ip: string) {
  recent(ip).push(Date.now());
  recent("*").push(Date.now());
}

export function clientIp(req: Request): string {
  const h = req.headers;
  return h.get("x-real-ip") || h.get("x-forwarded-for")?.split(",")[0].trim() || "unknown";
}

// Blocks cross-site form posts. The cookie is also SameSite=Strict.
export function sameOrigin(req: Request): boolean {
  const origin = req.headers.get("origin");
  if (!origin) return true; // non-browser callers and same-origin GETs send none
  try {
    return new URL(origin).host === (req.headers.get("x-forwarded-host") ?? req.headers.get("host"));
  } catch {
    return false;
  }
}

export const jsonNoStore = (body: unknown, status = 200, extra: Record<string, string> = {}) =>
  new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json", "cache-control": "no-store", ...extra } });

// Common gate for admin API routes. Returns a Response to send back, or null when the caller is allowed.
export async function requireAdmin(req: Request): Promise<Response | null> {
  if (!sameOrigin(req)) return jsonNoStore({ error: "Cross-site request refused." }, 403);
  if (!(await isAdmin())) return jsonNoStore({ error: "Not signed in." }, 401);
  return null;
}
