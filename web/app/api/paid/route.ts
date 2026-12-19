// Public list of paid jobs (kept even after the poster takes the job down), minus any the admin hid.
import { readHidden } from "@/lib/server/data";
import { syncArchive } from "@/lib/server/paid";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(req: Request) {
  const all = new URL(req.url).searchParams.get("all") === "1";
  let jobs;
  try {
    jobs = await syncArchive();
  } catch {
    const { readArchive } = await import("@/lib/server/paid");
    jobs = readArchive();
  }
  const gone = new Set(readHidden());
  return Response.json({ paid: all ? jobs.map((j) => ({ ...j, hidden: gone.has(j.key) })) : jobs.filter((j) => !gone.has(j.key)) }, { headers: { "cache-control": "no-store" } });
}
