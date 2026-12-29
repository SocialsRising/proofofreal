"use client";
/* Owner only: applications and launched coins as CSV files. The key goes in a header, never in the address or in storage. */
import { useState } from "react";

export function ListExport() {
  const [key, setKey] = useState(""), [msg, setMsg] = useState(""), [busy, setBusy] = useState(false);
  async function download(what: "" | "coins") {
    setBusy(true); setMsg("");
    try {
      const r = await fetch(`/api/inkubator/export${what && `?what=${what}`}`, { method: "POST", headers: { Authorization: `Bearer ${key.trim()}` } });
      if (!r.ok) throw new Error((await r.text()) || `Error ${r.status}`);
      const blob = await r.blob(), n = (await blob.text()).trim().split("\n").length - 1;
      const a = document.createElement("a"); a.href = URL.createObjectURL(blob);
      a.download = r.headers.get("content-disposition")?.match(/filename="([^"]+)"/)?.[1] ?? "inkubator.csv";
      a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 1000);
      setMsg(`Downloaded ${n} ${what ? "coin" : "application"}${n === 1 ? "" : "s"}.`);
    } catch (x) { setMsg((x as Error).message); }
    setBusy(false);
  }
  return (
    <form className="panel" onSubmit={(e) => { e.preventDefault(); void download(""); }}>
      <h1 className="who-name">Applications and coins</h1>
      <p className="soft">Both files show who referred each person or coin. The applications file has wallets in it, so keep it private.</p>
      <label htmlFor="key">Team key</label>
      <input id="key" type="password" value={key} onChange={(e) => setKey(e.target.value)} autoComplete="off" />
      <div className="step-row"><button className="btn main" disabled={busy || !key.trim()}>Download applications</button><button type="button" className="btn line" disabled={busy || !key.trim()} onClick={() => void download("coins")}>Download coins</button></div>
      {msg && <p className="soft" role="status">{msg}</p>}
    </form>
  );
}
