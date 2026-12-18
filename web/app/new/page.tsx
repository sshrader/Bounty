"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { useWallet } from "@solana/wallet-adapter-react";
import Nav from "../nav";
import SetupBanner from "../setup-banner";
import { useProgram } from "@/lib/program";
import { createBounty } from "@/lib/actions";
import { MIN_REWARD_SOL } from "@/lib/config";
import { useSolPrice } from "@/lib/price";
import { usd } from "@/lib/format";

// datetime-local wants local time as YYYY-MM-DDTHH:mm. Require at least 5 minutes ahead.
function minDeadline() {
  const d = new Date(Date.now() + 5 * 60 * 1000);
  d.setMinutes(d.getMinutes() - d.getTimezoneOffset());
  return d.toISOString().slice(0, 16);
}

export default function NewBounty() {
  const { publicKey } = useWallet();
  const program = useProgram();
  const router = useRouter();
  const price = useSolPrice();
  const [reward, setReward] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function onSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (!program || !publicKey) return;
    const f = new FormData(e.currentTarget);
    setBusy(true);
    setError(null);
    try {
      const deadline = new Date(String(f.get("deadline")));
      const { bounty } = await createBounty(program, publicKey, {
        title: String(f.get("title")),
        details: String(f.get("details")),
        rewardSol: Number(f.get("reward")),
        deadline,
      });
      router.push(`/bounty/${bounty.toBase58()}`);
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
      setBusy(false);
    }
  }

  return (
    <>
      <Nav />
      <main>
        <SetupBanner />
        <div className="poster form-poster" style={{ ["--tilt" as string]: "0deg" }}>
          <div className="wanted">WANTED</div>
          <div className="tag">POST YOUR OWN POSTER</div>
          <form onSubmit={onSubmit}>
            <label>The job (max 80 characters)<input name="title" required maxLength={80} /></label>
            <label>Details (max 280 characters)<textarea name="details" rows={5} required maxLength={280} /></label>
            <label>Reward (SOL){usd(Number(reward) || 0, price) && Number(reward) > 0 ? ` ${usd(Number(reward), price)}` : ""}
              <input name="reward" type="number" min={MIN_REWARD_SOL} step="0.01" required value={reward} onChange={(e) => setReward(e.target.value)} />
            </label>
            <label>Closes at<input name="deadline" type="datetime-local" required min={minDeadline()} /></label>
            {error && <p style={{ color: "var(--red)", fontSize: 13, margin: 0 }}>{error}</p>}
            <button className="btn" disabled={!publicKey || !program || busy}>
              {busy ? "Posting…" : publicKey ? "Lock the gold and post" : "Connect wallet first"}
            </button>
          </form>
        </div>
      </main>
    </>
  );
}
