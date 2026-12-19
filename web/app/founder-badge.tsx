"use client";

import { useEffect, useState } from "react";
import { short } from "@/lib/format";

interface Founder {
  mint?: string;
  symbol?: string;
  cluster?: string;
}

export default function FounderBadge() {
  const [f, setF] = useState<Founder>({});
  const [copied, setCopied] = useState(false);
  useEffect(() => {
    fetch("/api/founder").then((r) => r.json()).then(setF).catch(() => {});
  }, []);
  if (!f.mint) return null;
  const link = f.cluster === "mainnet" ? `https://pump.fun/coin/${f.mint}` : `https://explorer.solana.com/address/${f.mint}?cluster=devnet`;
  return (
    <div className="founder-badge">
      FOUNDER COIN {f.symbol ? <b>${f.symbol}</b> : null} · CA <b>{short(f.mint)}</b>{" "}
      <button
        className="link"
        style={{ background: "none", border: 0, color: "inherit", cursor: "pointer", font: "inherit" }}
        onClick={() => navigator.clipboard.writeText(f.mint!).then(() => { setCopied(true); setTimeout(() => setCopied(false), 1500); })}
      >
        {copied ? "copied" : "copy"}
      </button>{" "}
      · <a className="link" href={link} target="_blank" rel="noopener noreferrer">{f.cluster === "mainnet" ? "pump.fun" : "explorer (devnet)"}</a>
    </div>
  );
}
