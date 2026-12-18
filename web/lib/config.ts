import { PublicKey } from "@solana/web3.js";

export const RPC = process.env.NEXT_PUBLIC_SOLANA_RPC ?? "https://api.devnet.solana.com";

const programId = process.env.NEXT_PUBLIC_PROGRAM_ID;
export const PROGRAM_ID = programId ? new PublicKey(programId) : null;

// Devnet USDC by default. For mainnet use EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v.
export const REWARD_MINT = new PublicKey(
  process.env.NEXT_PUBLIC_REWARD_MINT ?? "4zMMC9srt5Ri5X14GAgXhaHii3GnPAEERYPJgZJDncDU"
);
export const REWARD_DECIMALS = Number(process.env.NEXT_PUBLIC_REWARD_DECIMALS ?? 6);
export const REWARD_SYMBOL = process.env.NEXT_PUBLIC_REWARD_SYMBOL ?? "USDC";
export const CLUSTER_LABEL = RPC.includes("mainnet") ? "mainnet" : "devnet";
