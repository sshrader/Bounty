"use client";

import { useCallback, useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { useConnection, useWallet } from "@solana/wallet-adapter-react";
import { short, toUi } from "@/lib/format";

const MAINNET_GENESIS = "5eykt4UsFv8P8NJdTREpY1vzqKqZKvdpKuc147dw2N9d";

interface Founder {
  mint: string;
  name: string;
  symbol: string;
  signature: string;
  cluster: "mainnet" | "devnet";
}
interface StepRow {
  label: string;
  state: "run" | "ok" | "err" | "warn";
  detail?: string;
  href?: string;
}

async function post(url: string, body: unknown) {
  const res = await fetch(url, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(body) });
  const json = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(json.error ?? `Request failed (${res.status})`);
  return json;
}

// Any picture becomes a 512 by 512 PNG, cropped to fill the square.
async function toPng(file: File): Promise<string> {
  const url = URL.createObjectURL(file);
  try {
    const img = await new Promise<HTMLImageElement>((ok, bad) => {
      const i = new Image();
      i.onload = () => ok(i);
      i.onerror = () => bad(new Error("That file is not a picture the browser can read."));
      i.src = url;
    });
    for (const size of [512, 400, 300]) {
      const c = document.createElement("canvas");
      c.width = c.height = size;
      const side = Math.min(img.width, img.height);
      c.getContext("2d")!.drawImage(img, (img.width - side) / 2, (img.height - side) / 2, side, side, 0, 0, size, size);
      const b64 = c.toDataURL("image/png").split(",")[1];
      if (b64.length * 0.75 < 650 * 1024) return b64;
    }
    throw new Error("That picture is too detailed to shrink under 700 KB. Try a simpler one.");
  } finally {
    URL.revokeObjectURL(url);
  }
}

export default function Panel() {
  const router = useRouter();
  const { connection } = useConnection();
  const { publicKey, signTransaction } = useWallet();
  const [status, setStatus] = useState<{ persistent: boolean; founder: Founder | null } | null>(null);
  const [mainnet, setMainnet] = useState<boolean | null>(null);
  const [form, setForm] = useState({ name: "", symbol: "", description: "", website: "", twitter: "", telegram: "", buy: "0" });
  const [file, setFile] = useState<File | null>(null);
  const [confirm, setConfirm] = useState("");
  const [after, setAfter] = useState<"" | "gmgn" | "padre">("");
  const [steps, setSteps] = useState<StepRow[]>([]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [launched, setLaunched] = useState<{ mint: string; signature: string } | null>(null);
  const [attach, setAttach] = useState({ mint: "", signature: "" });
  const [paidJobs, setPaidJobs] = useState<{ key: string; title: string; reward: number; winner: string }[] | null>(null);
  const [hidden, setHidden] = useState<string[]>([]);
  const [claimable, setClaimable] = useState<{ sol: number; otherTokens: number } | null>(null);
  const [claimSteps, setClaimSteps] = useState<StepRow[]>([]);
  const [claimBusy, setClaimBusy] = useState(false);
  const [claimError, setClaimError] = useState<string | null>(null);

  const refresh = useCallback(async () => {
    const r = await fetch("/api/admin/status", { cache: "no-store" }).then((x) => x.json());
    if (!r.authed) return router.refresh();
    setStatus({ persistent: r.persistent, founder: r.founder });
  }, [router]);

  useEffect(() => {
    refresh();
  }, [refresh]);
  useEffect(() => {
    connection.getGenesisHash().then((g) => setMainnet(g === MAINNET_GENESIS)).catch(() => setMainnet(null));
  }, [connection]);

  const set = (k: keyof typeof form) => (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) => setForm({ ...form, [k]: e.target.value });
  const explorer = (sig: string) => `https://explorer.solana.com/tx/${sig}${mainnet ? "" : "?cluster=devnet"}`;

  const loadPaid = useCallback(async () => {
    try {
      const r = await fetch("/api/paid?all=1", { cache: "no-store" });
      const rows: { key: string; title: string; reward: string; winner: string; hidden: boolean }[] = r.ok ? (await r.json()).paid : [];
      setPaidJobs(rows.map((x) => ({ key: x.key, title: x.title, reward: Number(x.reward), winner: x.winner })));
      setHidden(rows.filter((x) => x.hidden).map((x) => x.key));
    } catch {
      setPaidJobs([]);
    }
  }, []);
  useEffect(() => { loadPaid(); }, [loadPaid]);

  const loadClaimable = useCallback(async () => {
    if (!publicKey) return setClaimable(null);
    try {
      const { checkClaimable } = await import("@/lib/pump/claim");
      setClaimable(await checkClaimable(connection, publicKey));
    } catch {
      setClaimable(null);
    }
  }, [connection, publicKey]);
  useEffect(() => { loadClaimable(); }, [loadClaimable]);

  async function claim() {
    if (!publicKey || !signTransaction) return;
    setClaimBusy(true);
    setClaimError(null);
    setClaimSteps([]);
    const step = (label: string) => {
      setClaimSteps((s) => [...s, { label, state: "run" }]);
      return (state: StepRow["state"], detail?: string, href?: string) =>
        setClaimSteps((s) => {
          const at = s.map((r) => r.label).lastIndexOf(label);
          return s.map((row, i) => (i === at ? { ...row, state, detail, href: state === "ok" && detail && label === "Send" ? explorer(detail) : href } : row));
        });
    };
    try {
      const { claimFees } = await import("@/lib/pump/claim");
      await claimFees({ conn: connection, user: publicKey, signTransaction, priority: mainnet ? 300000 : 0 }, step);
      await loadClaimable();
    } catch (err) {
      setClaimError(err instanceof Error ? err.message : String(err));
    }
    setClaimBusy(false);
  }

  async function toggleHide(key: string, hide: boolean) {
    setError(null);
    try {
      const r = await post("/api/admin/hide", { key, hidden: hide });
      setHidden(r.hidden ?? []);
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
    }
  }

  async function logout() {
    await post("/api/admin/logout", {});
    router.refresh();
  }

  async function launch(e: React.FormEvent) {
    e.preventDefault();
    if (!publicKey || !signTransaction || !file) return;
    setBusy(true);
    setError(null);
    setSteps([]);
    setLaunched(null);
    // Open the tab now, while the click still counts for the pop-up blocker. It is pointed at the coin once it exists.
    let tab: Window | null = null;
    if (after) {
      tab = window.open("about:blank", "_blank");
      try { if (tab) tab.document.body.innerText = "Waiting for your coin to launch…"; } catch {}
    }
    const step = (label: string) => {
      setSteps((s) => [...s, { label, state: "run" }]);
      return (state: StepRow["state"], detail?: string, href?: string) =>
        setSteps((s) => {
          const at = s.map((r) => r.label).lastIndexOf(label);
          return s.map((row, i) => (i === at ? { ...row, state, detail, href } : row));
        });
    };
    try {
      const done = step("Save coin details");
      const imageBase64 = await toPng(file);
      const saved = await post("/api/admin/coin", { ...form, imageBase64 });
      done("ok", saved.uri);

      const { launchCoin } = await import("@/lib/pump/launch");
      const res = await launchCoin(
        {
          conn: connection,
          cluster: mainnet ? "mainnet" : "devnet",
          user: publicKey,
          signTransaction,
          coin: { name: form.name.trim(), symbol: form.symbol.trim(), uri: saved.uri },
          buySol: Number(form.buy) || 0,
          priority: mainnet ? 300000 : 0,
          explorer,
        },
        step
      );
      setLaunched(res);
      if (tab && !tab.closed) {
        const url = !mainnet
          ? `https://explorer.solana.com/address/${res.mint}?cluster=devnet`
          : after === "padre"
            ? `https://trade.padre.gg/trade/solana/${res.mint}`
            : `https://gmgn.ai/sol/token/${res.mint}`;
        tab.location.href = url;
        tab = null;
      }
      const rec = step("Record on the site");
      try {
        await post("/api/admin/founder", { mint: res.mint, signature: res.signature, name: form.name.trim(), symbol: form.symbol.trim() });
        rec("ok", "The site now shows the coin address");
        await refresh();
      } catch (err) {
        rec("warn", (err instanceof Error ? err.message : String(err)) + " You can record it below.");
        setAttach({ mint: res.mint, signature: res.signature });
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
    }
    if (tab && !tab.closed) tab.close();
    setBusy(false);
  }

  async function record(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    try {
      await post("/api/admin/founder", { ...attach, name: form.name.trim(), symbol: form.symbol.trim() });
      setAttach({ mint: "", signature: "" });
      await refresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
    }
  }

  async function clearFounder() {
    if (!confirmClear()) return;
    await post("/api/admin/founder", { clear: true });
    await refresh();
  }
  const confirmClear = () => window.confirm("Remove the founder coin from the site? The coin itself is not affected.");

  const buy = Number(form.buy) || 0;
  const needsStorage = mainnet === true && status && !status.persistent;
  const confirmed = mainnet ? confirm.trim() === "LAUNCH" : true;
  const ready = !!publicKey && !!file && form.name.trim() && form.symbol.trim() && confirmed && !needsStorage && !busy && mainnet !== null;

  return (
    <div className="stack" style={{ gap: 22 }}>
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", flexWrap: "wrap", gap: 10 }}>
        <h1 className="display" style={{ margin: 0, fontSize: 44, fontWeight: 400 }}>Admin</h1>
        <button className="btn ghost" onClick={logout}>Sign out</button>
      </div>

      <div className="note">Network: {mainnet === null ? "checking…" : mainnet ? "MAINNET (real SOL)" : "devnet (test)"}</div>

      <section className="panel">
        <h2>Founder coin</h2>
        {status?.founder ? (
          <>
            <p><b>${status.founder.symbol}</b> ({status.founder.name}) on {status.founder.cluster}</p>
            <p className="mono addr">{status.founder.mint}</p>
            <p>
              <a href={status.founder.cluster === "mainnet" ? `https://pump.fun/coin/${status.founder.mint}` : `https://explorer.solana.com/address/${status.founder.mint}?cluster=devnet`} target="_blank" rel="noopener noreferrer" className="link">
                {status.founder.cluster === "mainnet" ? "View on pump.fun" : "View on Explorer"}
              </a>{" "}
              · <a href={explorer(status.founder.signature)} target="_blank" rel="noopener noreferrer" className="link">Launch transaction</a>
            </p>
            <button className="btn ghost" onClick={clearFounder}>Remove from the site</button>
          </>
        ) : (
          <p style={{ color: "var(--muted)" }}>No founder coin recorded yet. Launch one below, or record an existing one.</p>
        )}
      </section>

      <section className="panel">
        <h2>Launch on pump.fun</h2>
        {status && !status.persistent && (
          <p className={mainnet ? "err" : "warnline"}>
            No persistent storage. The coin&apos;s picture and details are kept on this server, so add a Railway Volume mounted at <span className="mono">/data</span> before a real launch, or they disappear on the next deploy and the coin shows blank.
          </p>
        )}
        <form onSubmit={launch} className="stack">
          <label>Name (up to 32 characters)<input value={form.name} onChange={set("name")} maxLength={32} required /></label>
          <label>Ticker (up to 10)<input value={form.symbol} onChange={set("symbol")} maxLength={10} required pattern="[A-Za-z0-9$._\-]{1,10}" /></label>
          <label>Description<textarea value={form.description} onChange={set("description")} rows={3} maxLength={500} /></label>
          <label>Picture (any image, cropped square)<input type="file" accept="image/*" onChange={(e) => setFile(e.target.files?.[0] ?? null)} required /></label>
          <label>Website (https)<input value={form.website} onChange={set("website")} placeholder="https://" /></label>
          <label>X / Twitter (https)<input value={form.twitter} onChange={set("twitter")} placeholder="https://x.com/..." /></label>
          <label>Telegram (https)<input value={form.telegram} onChange={set("telegram")} placeholder="https://t.me/..." /></label>
          <label>
            Your first buy in SOL (0 for none)
            <input type="number" min="0" step="0.01" value={form.buy} onChange={set("buy")} />
            <small>{buy > 0 ? "Created and bought in one transaction so nobody can buy before you. The first time, your wallet also sets up a lookup table (a few extra approvals, about 0.01 SOL)." : "No first buy. Anyone can buy right after the coin is created."}</small>
          </label>
          <label>
            After launch
            <select value={after} onChange={(e) => setAfter(e.target.value as "" | "gmgn" | "padre")}>
              <option value="">Stay on this page</option>
              <option value="gmgn">Open this coin on GMGN</option>
              <option value="padre">Open this coin on Padre</option>
            </select>
            <small>Opens a new tab once the coin exists. Allow pop-ups for this site.{mainnet === false ? " On devnet, trading sites do not list the coin, so the tab opens Solana Explorer instead." : ""}</small>
          </label>
          {mainnet && (
            <label>
              This spends real SOL and cannot be undone. Type LAUNCH to confirm
              <input value={confirm} onChange={(e) => setConfirm(e.target.value)} placeholder="LAUNCH" />
            </label>
          )}
          {error && <p className="err">{error}</p>}
          <button className="btn red" disabled={!ready}>{busy ? "Launching…" : !publicKey ? "Connect wallet (top right)" : "Launch coin"}</button>
        </form>

        {steps.length > 0 && (
          <ol className="steps">
            {steps.map((s, i) => (
              <li key={i} className={s.state}>
                <b>{s.label}</b>
                {s.detail && <span> — {s.detail}</span>}
                {s.href && <> <a className="link" href={s.href} target="_blank" rel="noopener noreferrer">view</a></>}
              </li>
            ))}
          </ol>
        )}
        {launched && (
          <p className="ok">
            Created. Coin address <span className="mono">{launched.mint}</span>
          </p>
        )}
      </section>

      <section className="panel">
        <h2>Creator fees</h2>
        <p style={{ color: "var(--muted)", marginTop: 0 }}>
          Fees from trading your coin collect in pump.fun for the wallet that launched it. Connect that wallet to see the amount and claim it. Claiming costs only network gas.
        </p>
        {!publicKey ? (
          <p>Connect the wallet you launched from.</p>
        ) : (
          <p>
            Waiting to claim: <b>{claimable ? `${claimable.sol.toFixed(4)} SOL` : "checking…"}</b>
            {claimable && claimable.otherTokens > 0 ? ` (plus ${claimable.otherTokens} other token type${claimable.otherTokens > 1 ? "s" : ""})` : ""}
          </p>
        )}
        <button type="button" className="btn red" disabled={!publicKey || claimBusy || mainnet === null} onClick={claim}>
          {claimBusy ? "Claiming…" : "Claim creator fees"}
        </button>
        {claimSteps.length > 0 && (
          <ol className="steps">
            {claimSteps.map((s, i) => (
              <li key={i} className={s.state}>
                <b>{s.label}</b>
                {s.detail && <span> — {s.detail.length > 60 ? s.detail.slice(0, 20) + "…" : s.detail}</span>}
                {s.href && <> <a className="link" href={s.href} target="_blank" rel="noopener noreferrer">view</a></>}
              </li>
            ))}
          </ol>
        )}
        {claimError && <div className="note">{claimError}</div>}
      </section>

      <section className="panel">
        <h2>Record an existing coin</h2>
        <p style={{ color: "var(--muted)", marginTop: 0 }}>For a coin launched elsewhere, or if the automatic record failed. The server checks the chain first. Uses the name and ticker from the form above.</p>
        <form onSubmit={record} className="stack">
          <label>Coin address<input value={attach.mint} onChange={(e) => setAttach({ ...attach, mint: e.target.value })} required /></label>
          <label>Launch transaction signature<input value={attach.signature} onChange={(e) => setAttach({ ...attach, signature: e.target.value })} required /></label>
          <button className="btn ghost" disabled={!form.name.trim() || !form.symbol.trim()}>Record</button>
        </form>
      </section>

      {paidJobs && paidJobs.length > 0 && (
        <section className="panel">
          <h2>Paid jobs on the board</h2>
          <p style={{ color: "var(--muted)", marginTop: 0 }}>Hide a paid job from the board, or show it again. Paid jobs stay on the board even if the poster takes the job down, until you hide them here. Hiding only affects this site.</p>
          <div className="stack">
            {paidJobs.map((j) => {
              const isHidden = hidden.includes(j.key);
              return (
                <div key={j.key} style={{ display: "flex", gap: 12, alignItems: "center", justifyContent: "space-between", opacity: isHidden ? 0.5 : 1 }}>
                  <span><b>{j.title}</b> <span className="mono">{toUi(j.reward)} SOL{j.winner ? ` to ${short(j.winner)}` : ""}</span></span>
                  <button type="button" className="btn ghost" onClick={() => toggleHide(j.key, !isHidden)}>{isHidden ? "Show" : "Hide"}</button>
                </div>
              );
            })}
          </div>
        </section>
      )}
    </div>
  );
}
