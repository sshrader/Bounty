// Public list of paid jobs the admin has hidden from the board.
import { readHidden } from "@/lib/server/data";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET() {
  return Response.json({ hidden: readHidden() }, { headers: { "cache-control": "no-store" } });
}
