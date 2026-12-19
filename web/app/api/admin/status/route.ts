import { adminConfigured, isAdmin, jsonNoStore } from "@/lib/server/admin-auth";
import { PERSISTENT, readFounder } from "@/lib/server/data";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET() {
  const authed = await isAdmin();
  return jsonNoStore({ configured: adminConfigured(), authed, ...(authed ? { persistent: PERSISTENT, founder: readFounder() } : {}) });
}
