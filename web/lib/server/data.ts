// Where coin metadata, images and the founder coin record are kept. Attach a Railway Volume at /data (or set DATA_DIR)
// so they survive redeploys: a launched coin points at its metadata address forever.
import fs from "node:fs";
import path from "node:path";

export const DATA_DIR = process.env.DATA_DIR?.trim() || (fs.existsSync("/data") ? "/data" : path.join(process.cwd(), ".data"));
export const PERSISTENT = !!process.env.DATA_DIR?.trim() || fs.existsSync("/data");
export const META_DIR = path.join(DATA_DIR, "meta");
export const IMG_DIR = path.join(DATA_DIR, "images");
export const FOUNDER_FILE = path.join(DATA_DIR, "founder.json");
export const ARCHIVE_FILE = path.join(DATA_DIR, "paid-archive.json");
export const HIDDEN_FILE = path.join(DATA_DIR, "hidden.json");

export function ensureDirs() {
  fs.mkdirSync(META_DIR, { recursive: true });
  fs.mkdirSync(IMG_DIR, { recursive: true });
}

export const ID_RE = /^[a-f0-9]{16}$/;

export function publicBase(req: Request): string {
  const set = process.env.PUBLIC_URL?.trim().replace(/\/+$/, "");
  if (set) return set;
  const host = req.headers.get("x-forwarded-host") ?? req.headers.get("host") ?? "localhost:3000";
  const proto = req.headers.get("x-forwarded-proto") ?? (host.startsWith("localhost") ? "http" : "https");
  return `${proto}://${host}`;
}

export interface Founder {
  mint: string;
  name: string;
  symbol: string;
  signature: string;
  cluster: "mainnet" | "devnet";
  at: number;
}
export function readFounder(): Founder | null {
  try {
    return JSON.parse(fs.readFileSync(FOUNDER_FILE, "utf8"));
  } catch {
    return null;
  }
}

export function readHidden(): string[] {
  try {
    const v = JSON.parse(fs.readFileSync(HIDDEN_FILE, "utf8"));
    return Array.isArray(v) ? v.filter((x) => typeof x === "string") : [];
  } catch {
    return [];
  }
}
