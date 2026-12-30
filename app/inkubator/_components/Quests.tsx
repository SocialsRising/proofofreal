"use client";
/* Quests and the public leaderboard. Handing in a quest needs an application that's already in. */
import { useCallback, useEffect, useState } from "react";
import type { View } from "../_lib/apply";
import { api, beacon } from "../_lib/client";
import { LINKS, PATH, SITE, X_TAG, applyClosed } from "../_lib/config";
import { FRIEND_MAX, FRIEND_POINTS, FRIEND_SCORE, VISION, timeLeft, type Board, type Quest, type Row } from "../_lib/quest";

type Props = { app: View | null; saved: { key: string; x: string } | null; onApp: (a: View) => void };

function Item({ q, app, saved, onApp, onDone }: Props & { q: Quest; onDone: () => void }) {
  const [url, setUrl] = useState(""), [busy, setBusy] = useState(false), [err, setErr] = useState("");
  const mine = app?.standing?.claims[q.id], ready = !!app?.in;
  const start = q.kind === "comment" ? q.url : `https://x.com/intent/post?text=${encodeURIComponent(`\n\n@${X_TAG}\n${SITE}${PATH}${q.id === VISION.id ? "/vision" : ""}${app ? `?ref=${app.h}` : ""}`)}`;
  async function send() {
    setBusy(true); setErr("");
    try { onApp((await api<{ app: View }>("quests", { ...saved, id: q.id, url })).app); setUrl(""); onDone(); } catch (e) { setErr((e as Error).message); }
    setBusy(false);
  }
  return (
    <li className={`quest ${mine?.s === "ok" ? "done" : ""}`}>
      <div className="quest-top"><h3>{q.title}</h3><b className="num pts">{mine?.s === "ok" ? `${mine.pts} earned` : `${q.kind === "post" ? "Up to " : ""}${q.points} points`}</b></div>
      {q.text && <p className="soft">{q.text}</p>}
      {mine?.s === "wait" && <p className="fine good">Your post is with our team. Points show up here after we read it.</p>}
      {mine?.s === "no" && <p className="fine warn">Your last post didn&apos;t earn points. You can send another one.</p>}
      {mine?.s !== "ok" && <div className="step-row">
        <a className="btn line small" href={start} target="_blank" rel="noopener noreferrer" onClick={() => { if (q.id === VISION.id) beacon("vision_share"); }}>{q.kind === "comment" ? "Open the post" : "Write my post"}</a>
        {q.kind === "post" && q.url && <a className="btn text small" href={q.url} target="_blank" rel="noopener noreferrer">See the post</a>}
        <span className="fine">{timeLeft(q.ends)}</span>
      </div>}
      {ready && mine?.s !== "ok" && <form className="scan-row" onSubmit={(e) => { e.preventDefault(); void send(); }}>
        <input value={url} onChange={(e) => setUrl(e.target.value)} placeholder={q.kind === "comment" ? "Link to your comment" : "Link to your post"} aria-label={`${q.kind === "comment" ? "Link to your comment" : "Link to your post"} for ${q.title}`} autoComplete="off" inputMode="url" />
        <button className="btn main small" disabled={!url.trim() || busy}>{busy ? "Checking…" : mine?.s === "wait" ? "Replace" : "Send"}</button>
      </form>}
      {err && <p className="err" role="alert">{err}</p>}
    </li>
  );
}

function Line({ r, n, me }: { r: Row; n: number; me: boolean }) {
  const [broken, setBroken] = useState(false); // people change their X picture
  return <li className={me ? "me" : ""}><span className="num">{n}</span>{r.avatar && !broken ? <img src={r.avatar} alt="" width={36} height={36} loading="lazy" referrerPolicy="no-referrer" onError={() => setBroken(true)} /> : <span className="blank" aria-hidden>{r.h[0].toUpperCase()}</span>}<a href={`https://x.com/${r.h}`} target="_blank" rel="noopener noreferrer">@{r.h}</a><b className="num">{r.pts}</b></li>;
}

export function Quests({ app, saved, onApp }: Props) {
  const [b, setB] = useState<Board | null>(null), [err, setErr] = useState(""), [all, setAll] = useState(false), [copied, setCopied] = useState(false), [closed, setClosed] = useState(false);
  const load = useCallback((fresh = false) => { api<Board>(`board${fresh ? `?t=${Date.now()}` : ""}`).then((r) => { setB(r); setErr(""); }, (e) => setErr((e as Error).message)); }, []);
  const total = app?.standing?.total;
  useEffect(() => { setClosed(applyClosed()); load(total != null); }, [load, total]);
  const link = app ? `${SITE}${PATH}?ref=${app.h}` : "", st = app?.standing, me = app?.in ? app.h.toLowerCase() : "";
  const top = b?.top.slice(0, all ? 50 : 10) ?? [], daily = b?.quests.filter((q) => q.id !== VISION.id) ?? [];
  const props = { app, saved, onApp, onDone: () => load(true) };
  return (
    <section id="quests">
      <div className="sec-head"><h2>Climb the leaderboard</h2><p className="soft">Your rank is your Ink Credit Score plus quest points. The higher you finish, the better your chance of a mint spot.</p></div>
      <div className="climb">
        <div>
          {!app?.in && !closed && <p className="notice">Quests count once your application is in. <a href="#apply">{app ? "Finish applying" : "Get your score"}</a></p>}
          <ul className="quests">
            {daily.map((q) => <Item key={q.id} q={q} {...props} />)}
            {b && !daily.length && <li className="quest soon"><h3>Daily quests</h3><p className="soft">New ones drop here every day with a new theme. <a href={LINKS.x} target="_blank" rel="noopener noreferrer">Follow @{X_TAG}</a> to catch them early.</p></li>}
            {b?.quests.filter((q) => q.id === VISION.id).map((q) => <Item key={q.id} q={q} {...props} />)}
            {!closed && <li className="quest">
              <div className="quest-top"><h3>Bring your friends</h3><b className="num pts">{FRIEND_POINTS} points each</b></div>
              <p className="soft">A friend counts when they apply with your link and score {FRIEND_SCORE} or more. Up to {FRIEND_MAX} friends.</p>
              {app && <div className="step-row"><button type="button" className="btn line small" onClick={() => { navigator.clipboard.writeText(link).then(() => { setCopied(true); setTimeout(() => setCopied(false), 2000); }, () => window.prompt("Copy your link", link)); }}>{copied ? "Copied" : "Copy my link"}</button>{st && <span className="fine">{app.invited} applied, {st.friendCount} {st.friendCount === 1 ? "counts" : "count"}</span>}</div>}
            </li>}
          </ul>
        </div>
        <div className="panel board">
          <div className="quest-top"><h3>Leaderboard</h3>{!!b?.of && <span className="fine">{b.of} applied</span>}</div>
          {err && !b ? <p className="soft">{err}</p> : !b ? <p className="soft">Loading…</p> : !top.length ? <p className="soft">Nobody&apos;s here yet. The first spot is yours to take.</p> : <ol>
            {top.map((r, i) => <Line key={r.h} r={r} n={i + 1} me={r.h.toLowerCase() === me} />)}
            {st && app.rank && !top.some((r) => r.h.toLowerCase() === me) && <Line r={{ h: app.h, avatar: app.avatar, pts: st.total }} n={app.rank} me />}
          </ol>}
          {(b?.top.length ?? 0) > 10 && <button type="button" className="link" onClick={() => setAll(!all)}>{all ? "Show the top 10" : `Show the top ${Math.min(50, b!.top.length)}`}</button>}
          {st && <p className="fine">Your {st.total} points: {st.score} score, {st.quests} quests, {st.friends} friends.</p>}
        </div>
      </div>
    </section>
  );
}
