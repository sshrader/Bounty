"use client";

import { useMemo } from "react";
import { AnchorProvider, Program, type Idl } from "@coral-xyz/anchor";
import { useAnchorWallet, useConnection } from "@solana/wallet-adapter-react";
import { Keypair, PublicKey, Transaction, VersionedTransaction } from "@solana/web3.js";
import idl from "./idl.json";
import { PROGRAM_ID } from "./config";

// Read-only wallet so the board can load before anyone connects.
const readOnlyWallet = (() => {
  const kp = Keypair.generate();
  return {
    publicKey: kp.publicKey,
    signTransaction: async <T extends Transaction | VersionedTransaction>(tx: T) => tx,
    signAllTransactions: async <T extends Transaction | VersionedTransaction>(txs: T[]) => txs,
  };
})();

export function useProgram() {
  const { connection } = useConnection();
  const wallet = useAnchorWallet();

  return useMemo(() => {
    if (!PROGRAM_ID) return null;
    const provider = new AnchorProvider(connection, wallet ?? readOnlyWallet, {
      commitment: "confirmed",
    });
    return new Program({ ...(idl as Idl), address: PROGRAM_ID.toBase58() }, provider);
  }, [connection, wallet]);
}

export type BountyProgram = NonNullable<ReturnType<typeof useProgram>>;

export function bountyPda(creator: PublicKey, id: bigint) {
  const idBytes = Buffer.alloc(8);
  idBytes.writeBigUInt64LE(id);
  return PublicKey.findProgramAddressSync(
    [Buffer.from("bounty"), creator.toBuffer(), idBytes],
    PROGRAM_ID!
  )[0];
}

export const vaultPda = (bounty: PublicKey) =>
  PublicKey.findProgramAddressSync([Buffer.from("vault"), bounty.toBuffer()], PROGRAM_ID!)[0];

export const submissionPda = (bounty: PublicKey, hunter: PublicKey) =>
  PublicKey.findProgramAddressSync(
    [Buffer.from("submission"), bounty.toBuffer(), hunter.toBuffer()],
    PROGRAM_ID!
  )[0];
