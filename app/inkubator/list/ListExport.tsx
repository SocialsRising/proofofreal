"use client";
/* Owner only: applications and launched coins as CSV files. The key goes in a header, never in the address or in storage. */
import { useState } from "react";
import { LAUNCH_OPEN } from "../_lib/config";
import { TeamQuests } from "./TeamQuests";

export function ListExport() {
  const [key, setKey] = useState(""), [top, setTop] = useState(""), [msg, setMsg] = useState(""), [busy, setBusy] = useState(false);
  async function download(what: "" | "coins" | "allowlist") {
    setBusy(true); setMsg("");
    try {
      const r = await fetch(`/api/inkubator/export${what && `?what=${what}`}${what === "allowlist" && top ? `&top=${top}` : ""}`, { method: "POST", headers: { Authorization: `Bearer ${key.trim()}` } });
      if (!r.ok) throw new Error((await r.text()) || `Error ${r.status}`);
      const blob = await r.blob(), n = (await blob.text()).trim().split("\n").length - (what === "allowlist" ? 0 : 1);
      const a = document.createElement("a"); a.href = URL.createObjectURL(blob);
      a.download = r.headers.get("content-disposition")?.match(/filename="([^"]+)"/)?.[1] ?? "inkubator.csv";
      a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 1000);
      setMsg(`Downloaded ${n} ${what === "allowlist" ? "wallet" : what ? "coin" : "application"}${n === 1 ? "" : "s"}.`);
    } catch (x) { setMsg((x as Error).message); }
    setBusy(false);
  }
  return (<>
    <form className="panel" onSubmit={(e) => { e.preventDefault(); void download(""); }}>
      <h1 className="who-name">Team page</h1>
      <p className="soft">Applications has every answer, wallet and score, so keep it private. The OpenSea list is just wallets, best rank first, quest points included.</p>
      <label htmlFor="key">Team key</label>
      <input id="key" type="password" value={key} onChange={(e) => setKey(e.target.value)} autoComplete="off" />
      <div className="step-row"><button className="btn main" disabled={busy || !key.trim()}>Download applications</button>{LAUNCH_OPEN && <button type="button" className="btn line" disabled={busy || !key.trim()} onClick={() => void download("coins")}>Download coins</button>}</div>
      <label htmlFor="top">OpenSea list size</label>
      <div className="scan-row"><input id="top" value={top} onChange={(e) => setTop(e.target.value.replace(/\D/g, ""))} placeholder="Everyone" inputMode="numeric" /><button type="button" className="btn line" disabled={busy || !key.trim()} onClick={() => void download("allowlist")}>Download OpenSea list</button></div>
      {msg && <p className="soft" role="status">{msg}</p>}
    </form>
    <TeamQuests teamKey={key} />
  </>);
}
