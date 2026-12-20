"use client";

import { BOARD_URL, PROGRAM_ID } from "@/lib/config";
import Link from "next/link";
import { useEffect, useState } from "react";
import Nav from "./nav";
import SetupBanner from "./setup-banner";
import FounderBadge from "./founder-badge";
import { useProgram } from "@/lib/program";
import { fetchBounties } from "@/lib/actions";
import { useSolPrice } from "@/lib/price";
import { short, statusOf, timeLeft, toSol, toUi, usd } from "@/lib/format";
import type { BountyAccount, Keyed } from "@/lib/types";

interface PaidRow { key: string; title: string; reward: string; winner: string; submissions: number }

export default function Home() {
  const program = useProgram();
  const price = useSolPrice();
  const [items, setItems] = useState<Keyed<BountyAccount>[] | null>(null);
  const [paid, setPaid] = useState<(PaidRow & { live: boolean })[]>([]);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!program) return;
    fetchBounties(program)
      .then((all) => {
        setItems(
          all
            .filter((b) => statusOf(b.account.status) === "open")
            .sort((a, b) => b.account.reward.cmp(a.account.reward))
        );
        fetch("/api/paid", { cache: "no-store" })
          .then((r) => (r.ok ? r.json() : { paid: [] }))
          .catch(() => ({ paid: [] }))
          .then(({ paid: rows }: { paid: PaidRow[] }) => {
            const live = new Set(all.filter((b) => statusOf(b.account.status) === "paid").map((b) => b.publicKey.toBase58()));
            setPaid(
              rows
                .map((r) => ({ ...r, live: live.has(r.key) }))
                .sort((a, b) => Number(BigInt(b.reward) - BigInt(a.reward)))
            );
          });
      })
      .catch((e) => setError(String(e?.message ?? e)));
  }, [program]);

  if (!PROGRAM_ID && BOARD_URL) {
    return (
      <>
      <Nav />
      <main>
        <section className="hero">
          <div className="eyebrow">DO THE WORK</div>
          <h1>Get Paid: <span>On-Chain Jobs</span></h1>
          <p>Post a job, lock the pay in SOL escrow, and whoever delivers gets paid instantly. The job board is in devnet testing while we build toward mainnet.</p>
          <a href={BOARD_URL} target="_blank" rel="noopener noreferrer" className="btn gold">Open the job board (devnet test)</a>
        </section>
        <div className="rule" />
        <FounderBadge />
        <div className="note">The job board runs on Solana devnet with test SOL only. No real funds are used there.</div>
      </main>
      </>
    );
  }

  const escrow = (items ?? []).reduce((sum, b) => sum + b.account.reward.toNumber(), 0);

  return (
    <>
      <Nav />
      <main>
        <section className="hero">
          <div className="eyebrow">OPEN FOR WORK</div>
          <h1>Get Paid: <span>Do the Work</span></h1>
          <p>Every payment is locked in on-chain escrow before the job goes up. Deliver the work, get paid in SOL. No ghosting, no chasing invoices.</p>
          <Link href="/new" className="btn gold">Post a job</Link>
        </section>

        <div className="stats">
          <div><b>{toUi(escrow)}</b><small>SOL IN ESCROW</small></div>
          <div><b>{items?.length ?? "–"}</b><small>OPEN JOBS</small></div>
          <div><b>{toUi(paid.reduce((n, b) => n + Number(b.reward), 0))}</b><small>SOL PAID OUT</small></div>
        </div>
        <div className="rule" />
        <FounderBadge />
        <SetupBanner />
        {error && <div className="note">Could not load bounties: {error}</div>}
        {items && items.length === 0 && (
          <div className="note">No open jobs yet. Be the first to post one.</div>
        )}

        <div className="grid">
          {(items ?? []).map(({ publicKey, account: b }) => (
            <article className="poster" key={publicKey.toBase58()}>
              <div className="wanted">GET PAID</div>
              <div className="tag">{b.submissionCount} SUBMITTED</div>
              <div className="frame"><h3>{b.title}</h3></div>
              <div className="reward-label">PAYS</div>
              <div className="reward">{toUi(b.reward)} SOL</div>
              {usd(toSol(b.reward), price) && <div className="usd">{usd(toSol(b.reward), price)}</div>}
              <div className="meta">{timeLeft(b.deadline.toNumber())}</div>
              <Link href={`/bounty/${publicKey.toBase58()}`} className="btn" style={{ display: "block", textAlign: "center" }}>
                View job
              </Link>
            </article>
          ))}
        </div>

        {paid.length > 0 && (
          <>
            <h2 className="sec">Paid jobs</h2>
            <div className="grid">
              {paid.map((p) => (
                <article className="poster done" key={p.key}>
                  <div className="stamp">PAID</div>
                  <div className="wanted">GET PAID</div>
                  <div className="tag">{p.submissions} SUBMITTED</div>
                  <div className="frame"><h3>{p.title}</h3></div>
                  <div className="reward-label">PAID</div>
                  <div className="reward">{toUi(Number(p.reward))} SOL</div>
                  {usd(toSol(Number(p.reward)), price) && <div className="usd">{usd(toSol(Number(p.reward)), price)}</div>}
                  <div className="meta">{p.winner ? `Paid to ${short(p.winner)}` : "Paid"}</div>
                  {p.live && (
                    <Link href={`/bounty/${p.key}`} className="btn" style={{ display: "block", textAlign: "center" }}>
                      View job
                    </Link>
                  )}
                </article>
              ))}
            </div>
          </>
        )}

        <h2 className="sec">How it works</h2>
        <div className="how">
          <div><b>1. Post</b><p>Name the job and the pay. The SOL goes into escrow right away.</p></div>
          <div><b>2. Work</b><p>Workers submit their work before the deadline.</p></div>
          <div><b>3. Get paid</b><p>The poster picks a winner and the vault pays out instantly.</p></div>
        </div>
      </main>
    </>
  );
}
