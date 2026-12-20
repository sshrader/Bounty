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

// Optional address of another deployment that hosts the job board (for example the devnet test site).
// When this site has no program of its own, it links there instead.
const rawBoard = process.env.NEXT_PUBLIC_BOARD_URL?.trim().replace(/^["']|["']$/g, "").replace(/\/+$/, "") ?? "";
export const BOARD_URL = /^https?:\/\//.test(rawBoard) ? rawBoard : "";

// Rewards are paid in native SOL.
export const REWARD_SYMBOL = "SOL";
export const MIN_REWARD_SOL = 0.01; // matches MIN_REWARD_LAMPORTS in the program
export const CLUSTER_LABEL = RPC.includes("mainnet") ? "mainnet" : "devnet";
