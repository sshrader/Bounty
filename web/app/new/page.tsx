"use client";

import Link from "next/link";
import { useWallet } from "@solana/wallet-adapter-react";
import WalletButton from "../wallet-button";

export default function NewBounty() {
  const { publicKey } = useWallet();
  return (
    <>
      <header>
        <Link href="/" className="logo">★ Bounty</Link>
        <nav>
          <Link href="/">The Board</Link>
          <WalletButton />
        </nav>
      </header>
      <main>
        <div className="poster form-poster" style={{ ["--tilt" as string]: "0deg" }}>
          <div className="wanted">WANTED</div>
          <div className="tag">★ POST YOUR OWN POSTER ★</div>
          <form
            onSubmit={(e) => {
              e.preventDefault();
              // TODO: call create_bounty via the generated Anchor client.
              alert("Not wired to the program yet.");
            }}
          >
            <label>The job<input name="title" required maxLength={80} /></label>
            <label>Details<textarea name="desc" rows={5} required /></label>
            <label>Reward (USDC)<input name="reward" type="number" min="1" step="1" required /></label>
            <label>Closes on<input name="deadline" type="date" required /></label>
            <button className="btn" disabled={!publicKey}>
              {publicKey ? "Lock the gold and post" : "Connect wallet first"}
            </button>
          </form>
        </div>
      </main>
    </>
  );
}
