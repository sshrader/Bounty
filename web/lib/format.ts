import type { BN } from "@coral-xyz/anchor";
import { LAMPORTS_PER_SOL } from "@solana/web3.js";

export function toSol(lamports: BN | number): number {
  const n = typeof lamports === "number" ? lamports : lamports.toNumber();
  return n / LAMPORTS_PER_SOL;
}

export function toUi(lamports: BN | number): string {
  return toSol(lamports).toLocaleString(undefined, { maximumFractionDigits: 4 });
}

export function toLamports(sol: number): bigint {
  return BigInt(Math.round(sol * LAMPORTS_PER_SOL));
}

export function usd(sol: number, price: number | null): string | null {
  if (price === null) return null;
  return `≈ $${(sol * price).toLocaleString(undefined, { maximumFractionDigits: 2 })}`;
}

export function timeLeft(deadlineSec: number): string {
  const diff = deadlineSec - Math.floor(Date.now() / 1000);
  if (diff <= 0) return "Closed";
  const d = Math.floor(diff / 86400);
  if (d >= 1) return `Closes in ${d} day${d === 1 ? "" : "s"}`;
  const h = Math.floor(diff / 3600);
  if (h >= 1) return `Closes in ${h}h`;
  const m = Math.max(1, Math.floor(diff / 60));
  return `Closes in ${m} min`;
}

export const short = (s: string) => `${s.slice(0, 4)}…${s.slice(-4)}`;

// Anchor enums arrive as { open: {} } style objects.
export const statusOf = (status: object): "open" | "paid" | "cancelled" =>
  Object.keys(status)[0] as "open" | "paid" | "cancelled";

// Must match REVIEW_WINDOW_SECS in the deployed program (7 days normally, 60 in the devnet test build).
export const REVIEW_WINDOW_SECS = Number(process.env.NEXT_PUBLIC_REVIEW_WINDOW_SECS ?? 7 * 24 * 60 * 60);
