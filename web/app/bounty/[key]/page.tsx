"use client";

import { use, useCallback, useEffect, useState } from "react";
import { PublicKey } from "@solana/web3.js";
import { useWallet } from "@solana/wallet-adapter-react";
import Nav from "../../nav";
import SetupBanner from "../../setup-banner";
import { useProgram } from "@/lib/program";
import {
  acceptSubmission,
  cancelBounty,
  closeBounty,
  fetchBounty,
  fetchSubmissions,
  refundBounty,
  submitWork,
} from "@/lib/actions";
import { useSolPrice } from "@/lib/price";
import { REVIEW_WINDOW_SECS, short, statusOf, timeLeft, toSol, toUi, usd } from "@/lib/format";
import type { BountyAccount, Keyed, SubmissionAccount } from "@/lib/types";

export default function BountyPage({ params }: { params: Promise<{ key: string }> }) {
  const { key } = use(params);
  const program = useProgram();
  const price = useSolPrice();
  const { publicKey } = useWallet();
  const [bounty, setBounty] = useState<BountyAccount | null>(null);
  const [subs, setSubs] = useState<Keyed<SubmissionAccount>[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  let bountyKey: PublicKey | null = null;
  try {
    bountyKey = new PublicKey(key);
  } catch {
    /* invalid address handled below */
  }

  const load = useCallback(async () => {
    if (!program || !bountyKey) return;
    try {
      setBounty(await fetchBounty(program, bountyKey));
      setSubs(await fetchSubmissions(program, bountyKey));
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [program, key]);

  useEffect(() => {
    load();
  }, [load]);

  async function run(fn: () => Promise<unknown>) {
    setBusy(true);
    setError(null);
    try {
      await fn();
      await load();
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    } finally {
      setBusy(false);
    }
  }

  const isCreator = !!(publicKey && bounty && bounty.creator.equals(publicKey));
  const status = bounty ? statusOf(bounty.status) : null;
  const open = status === "open";
  const alreadySubmitted = !!(publicKey && subs.some((s) => s.account.hunter.equals(publicKey)));
  const expired = !!bounty && bounty.deadline.toNumber() < Date.now() / 1000;
  const refundAt = bounty ? bounty.deadline.toNumber() + REVIEW_WINDOW_SECS : 0;
  const canRefund = Date.now() / 1000 > refundAt;

  return (
    <>
      <Nav />
      <main>
        <SetupBanner />
        {!bountyKey && <div className="note">That is not a valid job address.</div>}
        {error && <div className="note" style={{ color: "#ff9a8a" }}>{error}</div>}
        {bounty && bountyKey && (
          <div className={`poster form-poster${status === "paid" ? " done" : ""}`} style={{ ["--tilt" as string]: "0deg" }}>
            {status === "paid" && <div className="stamp">PAID</div>}
            <div className="wanted">{status === "paid" ? "COMPLETE" : status === "cancelled" ? "CALLED OFF" : "OPEN JOB"}</div>
            <div className="tag">POSTED BY {short(bounty.creator.toBase58())}</div>
            <div className="frame"><h3>{bounty.title}</h3></div>
            <p style={{ whiteSpace: "pre-wrap" }}>{bounty.details}</p>
            <div className="reward-label">PAYS</div>
            <div className="reward">{toUi(bounty.reward)} SOL</div>
            {usd(toSol(bounty.reward), price) && <div className="usd">{usd(toSol(bounty.reward), price)}</div>}
            <div className="meta">
              {status === "open" ? timeLeft(bounty.deadline.toNumber()) : status === "paid" && bounty.winner ? `Paid to ${short(bounty.winner.toBase58())}` : "Closed"}
            </div>

            {!open && isCreator && (
              <button className="btn" disabled={busy} onClick={() => run(async () => { await fetch("/api/paid", { cache: "no-store" }).catch(() => null); await closeBounty(program!, publicKey!, bountyKey!); window.location.href = "/"; })}>
                Take down job and reclaim rent
              </button>
            )}
            {open && isCreator && bounty.submissionCount === 0 && (
              <button className="btn" disabled={busy} onClick={() => run(() => cancelBounty(program!, publicKey!, bountyKey!))}>
                Call off and refund
              </button>
            )}

            {open && isCreator && bounty.submissionCount > 0 && (
              canRefund ? (
                <button className="btn" disabled={busy} onClick={() => run(() => refundBounty(program!, publicKey!, bountyKey!))}>
                  Reclaim reward
                </button>
              ) : (
                <p>
                  Pick a winner by {new Date(refundAt * 1000).toLocaleString()}. After that you can reclaim the reward.
                </p>
              )
            )}

            {open && !isCreator && !expired && !alreadySubmitted && (
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  const uri = String(new FormData(e.currentTarget).get("work"));
                  run(() => submitWork(program!, publicKey!, bountyKey!, uri));
                }}
              >
                <label>Link to your work (max 128 characters)<input name="work" required maxLength={128} placeholder="https://github.com/you/pull/1" /></label>
                <button className="btn" disabled={!publicKey || busy}>
                  {publicKey ? "Submit work" : "Connect wallet first"}
                </button>
              </form>
            )}
            {open && alreadySubmitted && <p>You have already submitted work for this job.</p>}
          </div>
        )}

        {bounty && subs.length > 0 && (
          <>
            <h2 className="sec">Submissions ({subs.length})</h2>
            {subs.map((s) => (
              <div className="how" key={s.publicKey.toBase58()} style={{ marginBottom: 12 }}>
                <div style={{ display: "flex", justifyContent: "space-between", gap: 12, alignItems: "center", flexWrap: "wrap" }}>
                  <span>
                    <b style={{ fontSize: 16 }}>{short(s.account.hunter.toBase58())}</b>
                    <p><a href={/^https?:\/\//.test(s.account.workUri) ? s.account.workUri : undefined} target="_blank" rel="noopener noreferrer" style={{ textDecoration: "underline" }}>{s.account.workUri}</a></p>
                  </span>
                  {open && isCreator && (
                    <button
                      className="btn gold"
                      disabled={busy}
                      onClick={() => run(() => acceptSubmission(program!, publicKey!, bountyKey!, s.publicKey, s.account.hunter))}
                    >
                      Accept and pay
                    </button>
                  )}
                </div>
              </div>
            ))}
          </>
        )}
      </main>
    </>
  );
}
