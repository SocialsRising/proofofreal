"use client";
/* Team only: review posts, add quests and end them. */
import { useState } from "react";
import { VISION, isFixed, timeLeft, type Quest, type QuestKind, type Review } from "../_lib/quest";

type State = { quests: Quest[]; reviews: Review[] };
const NEW = { title: "", text: "", kind: "comment" as QuestKind, url: "", points: "10", hours: "24" };

function ReviewRow({ r, act }: { r: Review; act: (b: object) => Promise<void> }) {
  const [pts, setPts] = useState(""), give = (n: number) => act({ do: "review", h: r.h, q: r.q, url: r.url, pts: n });
  return <li className="quest">
    <div className="quest-top"><h3>@{r.h}</h3><span className="fine">{r.title}, score {r.score}</span></div>
    <p className="quote">{r.text}</p>
    <div className="step-row"><a className="btn text small" href={r.url} target="_blank" rel="noopener noreferrer">Open on X</a>{(r.q === VISION.id ? [0, 15, 40, 70, 100] : [0, ...new Set([0.4, 0.7, 1].map((k) => Math.max(1, Math.round(r.max * k))))]).map((n) => <button key={n} type="button" className="btn line small" onClick={() => void give(n)}>{n || "No points"}</button>)}</div>
    <form className="scan-row" onSubmit={(e) => { e.preventDefault(); void give(Number(pts)); }}><input value={pts} onChange={(e) => setPts(e.target.value.replace(/\D/g, ""))} placeholder={`Or type 0 to ${r.max}`} aria-label={`Points for @${r.h}`} inputMode="numeric" /><button className="btn main small" disabled={!pts}>Give points</button></form>
  </li>;
}
export function TeamQuests({ teamKey }: { teamKey: string }) {
  const [s, setS] = useState<State | null>(null), [n, setN] = useState(NEW), [msg, setMsg] = useState(""), [busy, setBusy] = useState(false);
  async function act(body: object, done = "") {
    setBusy(true); setMsg("");
    try {
      const r = await fetch("/api/inkubator/team", { method: "POST", headers: { "content-type": "application/json", Authorization: `Bearer ${teamKey.trim()}` }, body: JSON.stringify(body) }), j = await r.json();
      if (!r.ok) { if (r.status === 409) void act({ do: "state" }); throw new Error(j.error); }
      setS(j); setMsg(done); if (done) setN({ ...NEW, kind: n.kind });
    } catch (e) { setMsg((e as Error).message || "That didn't work. Try again."); }
    setBusy(false);
  }
  const live = s?.quests.filter((q) => q.ends > Date.now()) ?? [];
  return <>
    <div className="panel">
      <h2>Quests</h2>
      {!s ? <><p className="soft">Enter the team key above, then open quests to add new ones and give points.</p><button type="button" className="btn main" disabled={busy || !teamKey.trim()} onClick={() => void act({ do: "state" })}>{busy ? "Opening…" : "Open quests"}</button></> : <form className="stack" onSubmit={(e) => { e.preventDefault(); void act({ do: "add", ...n, points: Number(n.points), hours: Number(n.hours) }, "Quest added. It's on the page now."); }}>
        <div className="chips two">{([["comment", "Comment on a post", "Points are given right away"], ["post", "Make a post", "You read it and give points"]] as const).map(([k, a, b]) => <button key={k} type="button" aria-pressed={n.kind === k} onClick={() => setN({ ...n, kind: k })}><b>{a}</b><span>{b}</span></button>)}</div>
        <div><label htmlFor="q-title">Title</label><input id="q-title" value={n.title} onChange={(e) => setN({ ...n, title: e.target.value })} maxLength={80} placeholder={n.kind === "comment" ? "Like, repost and comment" : "Meme of the day"} /></div>
        <div><label htmlFor="q-text">What to do</label><textarea id="q-text" rows={2} value={n.text} onChange={(e) => setN({ ...n, text: e.target.value })} maxLength={240} /></div>
        <div><label htmlFor="q-url">{n.kind === "comment" ? "Link to the post" : <>Link to a post <i>optional</i></>}</label><input id="q-url" value={n.url} onChange={(e) => setN({ ...n, url: e.target.value })} placeholder="https://x.com/socialsrising/status/…" /></div>
        <div className="pair"><div><label htmlFor="q-pts">{n.kind === "comment" ? "Points" : "Most points"}</label><input id="q-pts" value={n.points} onChange={(e) => setN({ ...n, points: e.target.value.replace(/\D/g, "") })} inputMode="numeric" /></div><div><label htmlFor="q-end">Ends in</label><select id="q-end" value={n.hours} onChange={(e) => setN({ ...n, hours: e.target.value })}><option value="24">1 day</option><option value="48">2 days</option><option value="72">3 days</option><option value="168">1 week</option><option value="0">When applications close</option></select></div></div>
        <button className="btn main" disabled={busy || n.title.trim().length < 3 || !n.points}>Add quest</button>
      </form>}
      {msg && <p className="soft" role="status">{msg}</p>}
      {!!live.length && <ul className="split-list">{live.map((q) => <li key={q.id}><span>{q.title}<br /><span className="fine">{q.points} points. {timeLeft(q.ends)}</span></span>{!isFixed(q.id) && <button type="button" className="link" style={{ marginLeft: "auto" }} disabled={busy} onClick={() => { if (confirm(`End "${q.title}" now? Points already earned stay.`)) void act({ do: "end", id: q.id }); }}>End now</button>}</li>)}</ul>}
    </div>
    {s && <div className="panel"><div className="quest-top"><h2>Posts to review</h2><button type="button" className="link" disabled={busy} onClick={() => void act({ do: "state" })}>Refresh</button></div>{s.reviews.length ? <ul className="quests">{s.reviews.map((r) => <ReviewRow key={r.h + r.q + r.url} r={r} act={act} />)}</ul> : <p className="soft">Nothing waiting.</p>}</div>}
  </>;
}
