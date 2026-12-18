import type { BN } from "@coral-xyz/anchor";
import { REWARD_DECIMALS } from "./config";

export function toUi(amount: BN | number): string {
  const n = typeof amount === "number" ? amount : amount.toNumber();
  return (n / 10 ** REWARD_DECIMALS).toLocaleString(undefined, { maximumFractionDigits: 2 });
}

export function toRaw(ui: number): bigint {
  return BigInt(Math.round(ui * 10 ** REWARD_DECIMALS));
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
