"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import Nav from "./nav";
import SetupBanner from "./setup-banner";
import { useProgram } from "@/lib/program";
import { fetchBounties } from "@/lib/actions";
import { REWARD_SYMBOL } from "@/lib/config";
import { statusOf, timeLeft, toUi } from "@/lib/format";
import type { BountyAccount, Keyed } from "@/lib/types";

export default function Home() {
  const program = useProgram();
  const [items, setItems] = useState<Keyed<BountyAccount>[] | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!program) return;
    fetchBounties(program)
      .then((all) =>
        setItems(
          all
            .filter((b) => statusOf(b.account.status) === "open")
            .sort((a, b) => b.account.reward.cmp(a.account.reward))
        )
      )
      .catch((e) => setError(String(e?.message ?? e)));
  }, [program]);

  const escrow = (items ?? []).reduce((sum, b) => sum + b.account.reward.toNumber(), 0);

  return (
    <>
      <Nav />
      <main>
        <section className="hero">
          <div className="eyebrow">★ ★ ★ OPEN FOR HUNTERS ★ ★ ★</div>
          <h1>Wanted: <span>Skilled Hunters</span></h1>
          <p>Every reward is locked in on-chain escrow before the poster goes up. Deliver the goods, collect the gold. No ghosting, no chasing payment.</p>
          <Link href="/new" className="btn gold">Post a bounty</Link>
        </section>

        <div className="stats">
          <div><b>{toUi(escrow)}</b><small>{REWARD_SYMBOL} IN ESCROW</small></div>
          <div><b>{items?.length ?? "–"}</b><small>OPEN POSTERS</small></div>
        </div>
        <div className="rule" />
        <SetupBanner />
        {error && <div className="note">Could not load bounties: {error}</div>}
        {items && items.length === 0 && (
          <div className="note">No open posters yet. Be the first to post one.</div>
        )}

        <div className="grid">
          {(items ?? []).map(({ publicKey, account: b }) => (
            <article className="poster" key={publicKey.toBase58()}>
              <div className="wanted">WANTED</div>
              <div className="tag">★ {b.submissionCount} SUBMITTED ★</div>
              <div className="frame"><h3>{b.title}</h3></div>
              <div className="reward-label">REWARD</div>
              <div className="reward">{toUi(b.reward)} {REWARD_SYMBOL}</div>
              <div className="meta">{timeLeft(b.deadline.toNumber())}</div>
              <Link href={`/bounty/${publicKey.toBase58()}`} className="btn" style={{ display: "block", textAlign: "center" }}>
                View poster
              </Link>
            </article>
          ))}
        </div>

        <h2 className="sec">How the hunt works</h2>
        <div className="how">
          <div><b>1. Post</b><p>Name the job and the reward. The gold goes into escrow right away.</p></div>
          <div><b>2. Hunt</b><p>Hunters submit their work before the deadline.</p></div>
          <div><b>3. Collect</b><p>The poster picks a winner and the vault pays out instantly.</p></div>
        </div>
      </main>
    </>
  );
}
