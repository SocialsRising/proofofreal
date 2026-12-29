"use client";
/* Owner only: every confirmed application as a CSV. The key goes in a header, never in the address or in storage. */
import { useState } from "react";

export function ListExport() {
  const [key, setKey] = useState(""), [msg, setMsg] = useState(""), [busy, setBusy] = useState(false);
  async function download(e: React.FormEvent) {
    e.preventDefault(); setBusy(true); setMsg("");
    try {
      const r = await fetch("/api/inkubator/export", { method: "POST", headers: { Authorization: `Bearer ${key.trim()}` } });
      if (!r.ok) throw new Error((await r.text()) || `Error ${r.status}`);
      const blob = await r.blob(), n = (await blob.text()).trim().split("\n").length - 1;
      const a = document.createElement("a"); a.href = URL.createObjectURL(blob);
      a.download = r.headers.get("content-disposition")?.match(/filename="([^"]+)"/)?.[1] ?? "crack-pass.csv";
      a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 1000);
      setMsg(`Downloaded ${n} ${n === 1 ? "application" : "applications"}.`);
    } catch (x) { setMsg((x as Error).message); }
    setBusy(false);
  }
  return (
    <form className="panel" onSubmit={download}>
      <h1 className="who-name">Crack Pass applications</h1>
      <p className="soft">Everyone with a locked spot, highest score first. The file has wallets in it, so keep it private.</p>
      <label htmlFor="key">Team key</label>
      <input id="key" type="password" value={key} onChange={(e) => setKey(e.target.value)} autoComplete="off" />
      <button className="btn main" disabled={busy || !key.trim()}>{busy ? "Downloading…" : "Download CSV"}</button>
      {msg && <p className="soft" role="status">{msg}</p>}
    </form>
  );
}
