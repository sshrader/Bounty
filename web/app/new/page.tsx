"use client";

import Link from "next/link";
import { useWallet } from "@solana/wallet-adapter-react";
import WalletButton from "../wallet-button";

export default function NewBounty() {
  const { publicKey } = useWallet();
  return (
    <>
      <header>
        <Link href="/" className="logo">Bounty</Link>
        <nav><WalletButton /></nav>
      </header>
      <main>
        <h1>Post a bounty</h1>
        <p className="sub">The reward is moved into escrow when you submit.</p>
        <form
          onSubmit={(e) => {
            e.preventDefault();
            // TODO: call create_bounty via the generated Anchor client.
            alert("Not wired to the program yet.");
          }}
        >
          <label>Title<input name="title" required maxLength={80} /></label>
          <label>Description<textarea name="desc" rows={5} required /></label>
          <label>Reward (USDC)<input name="reward" type="number" min="1" step="1" required /></label>
          <label>Deadline<input name="deadline" type="date" required /></label>
          <button className="btn" disabled={!publicKey}>
            {publicKey ? "Lock reward and post" : "Connect wallet first"}
          </button>
        </form>
      </main>
    </>
  );
}
