"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";

export default function Login() {
  const router = useRouter();
  const [token, setToken] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError(null);
    try {
      const res = await fetch("/api/admin/login", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ token }) });
      if (res.ok) return router.refresh();
      setError((await res.json()).error ?? "Could not sign in.");
    } catch {
      setError("Could not reach the server.");
    }
    setBusy(false);
  }

  return (
    <div className="panel" style={{ maxWidth: 440, margin: "40px auto" }}>
      <h2 className="display" style={{ margin: "0 0 6px", fontSize: 30, fontWeight: 400 }}>Admin</h2>
      <p style={{ color: "var(--muted)", marginTop: 0 }}>Enter the admin token to continue.</p>
      <form onSubmit={submit} className="stack">
        <input type="password" autoComplete="off" value={token} onChange={(e) => setToken(e.target.value)} placeholder="ADMIN_TOKEN" required />
        {error && <p className="err">{error}</p>}
        <button className="btn red" disabled={busy || !token}>{busy ? "Checking…" : "Sign in"}</button>
      </form>
    </div>
  );
}
