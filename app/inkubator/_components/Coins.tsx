"use client";
/* Coins launched from the Inkubator, and only those. Prices come from Hookit; a missing number shows as missing. */
import { useCallback, useEffect, useState } from "react";
import { api, usd } from "../_lib/client";
import { LINKS } from "../_lib/config";
import { pct, total } from "../_lib/fees";
import type { Coin } from "../_lib/store";
import { record, unlisted } from "./Launch";
import { Bar } from "./Split";

type Row = Coin & { marketCap: number | null; volume24h: number | null };
const ago = (s: number) => { const m = Math.max(0, Math.floor(Date.now() / 60_000 - s / 60)); return m < 1 ? "just now" : m < 60 ? `${m}m ago` : m < 1440 ? `${Math.floor(m / 60)}h ago` : `${Math.floor(m / 1440)}d ago`; };

export function Coins() {
  const [list, setList] = useState<Row[] | null>(null), [count, setCount] = useState(0), [err, setErr] = useState("");
  const load = useCallback((fresh = false) => { setErr(""); api<{ coins: Row[]; count: number }>(`launches${fresh ? `?t=${Date.now()}` : ""}`).then((r) => { setList(r.coins); setCount(r.count); }).catch((e) => setErr((e as Error).message)); }, []);
  useEffect(() => {
    load();
    unlisted().forEach((t) => void record(t)); // finish listing a launch if the page was closed too soon
    const again = () => load(true);
    window.addEventListener("inkb-launched", again);
    return () => window.removeEventListener("inkb-launched", again);
  }, [load]);

  return (
    <section id="coins">
      <div className="sec-head"><h2>Hatched here</h2><p className="soft">{count > 1 ? `${count} coins launched from the Inkubator, newest first.` : "Only coins launched from the Inkubator show up here."}</p></div>
      {err ? <div className="empty"><p>{err}</p><button type="button" className="btn line" onClick={() => load(true)}>Try again</button></div>
        : !list ? <p className="soft" role="status">Loading coins…</p>
        : !list.length ? <div className="empty"><p><b>Nothing has hatched yet.</b><span className="soft">The first coin launched here takes this spot.</span></p><a className="btn line" href="#launch">Launch the first one</a></div>
        : <ul className="coins">{list.map((c) => (
          <li key={c.token}>
            <a href={`${LINKS.hookit}/token/${c.token}`} target="_blank" rel="noopener noreferrer">
              <img src={`/api/inkubator/logo/${c.logo}`} alt="" width={64} height={64} loading="lazy" onError={(e) => { if (!e.currentTarget.src.endsWith("icon.svg")) e.currentTarget.src = "/inkubator/icon.svg"; }} />
              <span className="coin-name"><b>{c.name}</b><span className="soft">${c.symbol}, {ago(c.at)}</span></span>
              <span className="coin-nums"><span><small>Market cap</small><b className="num">{c.marketCap == null ? "Not available" : usd(c.marketCap)}</b></span><span><small>24h volume</small><b className="num">{c.volume24h == null ? "Not available" : usd(c.volume24h)}</b></span><span><small>Trading fee</small><b className="num">{pct(total(c.split))}</b></span></span>
              <Bar split={c.split} small />
            </a>
          </li>))}</ul>}
    </section>
  );
}
