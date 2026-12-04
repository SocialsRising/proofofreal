"use client";
/* Team-only: download every verified Montra Maxi entry (with wallets) as a CSV. The key is the site's
   MONTRAMAXI_SECRET (or CRON_SECRET); it's sent in a header, never put in the URL or saved. */
import { useState } from "react";

export function ListExport() {
  const [key, setKey] = useState("");
  const [msg, setMsg] = useState("");
  const [busy, setBusy] = useState(false);

  async function download(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true); setMsg("");
    try {
      const r = await fetch("/api/montramaxi/export", { method: "POST", headers: { Authorization: `Bearer ${key.trim()}` } });
      if (!r.ok) throw new Error((await r.text()) || `Error ${r.status}`);
      const blob = await r.blob();
      const name = r.headers.get("content-disposition")?.match(/filename="([^"]+)"/)?.[1] ?? "montra-maxi-entries.csv";
      const rows = (await blob.text()).trim().split("\n").length - 1;
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a"); a.href = url; a.download = name; a.click();
      setTimeout(() => URL.revokeObjectURL(url), 1000);
      setMsg(`Downloaded ${rows} ${rows === 1 ? "entry" : "entries"}.`);
    } catch (err) { setMsg((err as Error).message); }
    setBusy(false);
  }

  return (
    <main className="mx-main">
      <section className="mx-hero">
        <h1>Board entries</h1>
        <p className="mx-lead">Every verified post, loudest first, as a CSV.</p>
      </section>
      <section className="mx-device">
        <form className="mx-form" onSubmit={download}>
          <label>
            <span>Team key</span>
            <input type="password" value={key} onChange={(e) => setKey(e.target.value)} autoComplete="off" />
          </label>
          <button className="mx-go" type="submit" disabled={busy || !key.trim()}>{busy ? "Downloading…" : "Download CSV"}</button>
          {msg && <p className="mx-fine">{msg}</p>}
          <p className="mx-fine">Columns: handle, score, tier, wallet, the $MOAN, $MONTRA and $EARLY they held when tested, and the post link.</p>
        </form>
      </section>
    </main>
  );
}
