"use client";

import dynamic from "next/dynamic";

// Wallet button reads window state, so render it on the client only.
const WalletMultiButton = dynamic(
  async () => (await import("@solana/wallet-adapter-react-ui")).WalletMultiButton,
  { ssr: false }
);

export default function WalletButton() {
  return <WalletMultiButton />;
}
