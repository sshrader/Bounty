import { PublicKey } from "@solana/web3.js";

// Env values pasted into a dashboard often carry quotes or spaces. Clean them up,
// and never crash the build over a bad value.
function parseKey(raw: string | undefined): PublicKey | null {
  const v = raw?.trim().replace(/^["']|["']$/g, "");
  if (!v) return null;
  try {
    return new PublicKey(v);
  } catch {
    return null;
  }
}

export const RPC =
  process.env.NEXT_PUBLIC_SOLANA_RPC?.trim().replace(/^["']|["']$/g, "") ||
  "https://api.devnet.solana.com";

export const PROGRAM_ID_RAW = process.env.NEXT_PUBLIC_PROGRAM_ID?.trim() ?? "";
export const PROGRAM_ID = parseKey(PROGRAM_ID_RAW);
export const PROGRAM_ID_INVALID = PROGRAM_ID_RAW !== "" && PROGRAM_ID === null;

// Devnet USDC by default. For mainnet use EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v.
export const REWARD_MINT =
  parseKey(process.env.NEXT_PUBLIC_REWARD_MINT) ??
  new PublicKey("4zMMC9srt5Ri5X14GAgXhaHii3GnPAEERYPJgZJDncDU");
export const REWARD_DECIMALS = Number(process.env.NEXT_PUBLIC_REWARD_DECIMALS ?? 6);
export const REWARD_SYMBOL = process.env.NEXT_PUBLIC_REWARD_SYMBOL?.trim() || "USDC";
export const CLUSTER_LABEL = RPC.includes("mainnet") ? "mainnet" : "devnet";
