"use client";
/* Quests and the public leaderboard. Handing in a quest needs an application that's already in. */
import { useCallback, useEffect, useState } from "react";
import type { View } from "../_lib/apply";
import { api, beacon } from "../_lib/client";
import { LINKS, PATH, SITE, X_TAG, applyClosed } from "../_lib/config";
import { bonusEnds, useBonus } from "./Bonus";
import { Rarity } from "./Rarity";
import { FRIEND_BONUS, FRIEND_MAX, FRIEND_POINTS, FRIEND_SCORE, VISION, VISION_GUIDE, inviteText, isFixed, timeLeft, type Board, type Quest, type Row } from "../_lib/quest";

type Props = { app: View | null; saved: { key: string; x: string } | null; onApp: (a: View) => void };

const Points = ({ n, top, end }: { n: string; top?: string; end: string }) => <p className="qc-pts num">{top && <span>{top} </span>}<b>{n}</b><span> {end}</span></p>;

function Item({ q, app, saved, onApp, onDone }: Props & { q: Quest; onDone: () => void }) {
  const [url, setUrl] = useState(""), [busy, setBusy] = useState(false), [err, setErr] = useState("");
  const mine = app?.standing?.claims[q.id], ready = !!app?.in, quote = q.kind === "quote", link = q.kind === "comment" ? "Link to your comment" : "Link to your post";
  const start = quote ? (app ? `https://x.com/intent/post?text=${encodeURIComponent(inviteText(app.h))}` : q.url) : q.kind === "comment" ? q.url : `https://x.com/intent/post?text=${encodeURIComponent(`\n\n@${X_TAG}\n${SITE}${PATH}${q.id === VISION.id ? "/vision" : ""}${app ? `?ref=${app.h}` : ""}`)}`;
  // Our own posts get X's like, reply and repost windows. The team's daily quests just open the post.
  const tweet = q.kind === "comment" && isFixed(q.id) ? q.url.split("/").pop() : null;
  const acts = tweet ? [["Like", `https://x.com/intent/like?tweet_id=${tweet}`], ["Reply", `https://x.com/intent/post?in_reply_to=${tweet}`], ["Repost", `https://x.com/intent/retweet?tweet_id=${tweet}`]] : null;
  async function send() {
    setBusy(true); setErr("");
    try { onApp((await api<{ app: View }>("quests", { ...saved, id: q.id, url })).app); setUrl(""); onDone(); } catch (e) { setErr((e as Error).message); }
    setBusy(false);
  }
  return (
    <li className={`qc ${q.id === VISION.id ? "star" : ""} ${mine?.s === "ok" ? "done" : ""}`}>
      <Points n={mine?.s === "ok" ? `+${mine.pts}` : String(q.points)} top={mine?.s === "ok" ? "" : q.kind === "post" ? "up to" : ""} end={mine?.s === "ok" ? "earned" : "points"} />
      <div className="qc-in">
      <h3>{q.title}</h3>
      {q.text && <p className="soft">{q.text}</p>}
      {q.id === VISION.id && mine?.s !== "ok" && <dl className="guide">{VISION_GUIDE.map(([k, v]) => <div key={k}><dt>{k}</dt><dd>{v}</dd></div>)}</dl>}
      {mine?.s === "wait" && <p className="fine good">Your post is with our team. Points show up here after we read it.</p>}
      {mine?.s === "no" && <p className="fine warn">Your last post didn&apos;t earn points. You can send another one.</p>}
      {mine?.s !== "ok" && <div className="step-row">
        {acts ? acts.map(([name, to]) => <a key={name} className="btn line small" href={to} target="_blank" rel="noopener noreferrer" aria-label={`${name} the post on X`}>{name}</a>) :
          <a className={`btn ${q.id === VISION.id ? "gold" : "line"} small`} href={start} target="_blank" rel="noopener noreferrer" onClick={() => { if (q.id === VISION.id) beacon("vision_share"); }}>{q.kind === "comment" || (quote && !app) ? "Open the post" : quote ? "Write my quote post" : "Write my post"}</a>}
        {q.kind === "post" && q.url && <a className="btn text small" href={q.url} target="_blank" rel="noopener noreferrer">See the post</a>}
        <span className="fine">{timeLeft(q.ends)}</span>
      </div>}
      {ready && mine?.s !== "ok" && <form className="scan-row" onSubmit={(e) => { e.preventDefault(); void send(); }}>
        <input value={url} onChange={(e) => setUrl(e.target.value)} placeholder={link} aria-label={`${link} for ${q.title}`} autoComplete="off" inputMode="url" />
        <button className="btn main small" disabled={!url.trim() || busy}>{busy ? "Checking…" : mine?.s === "wait" ? "Replace" : "Send"}</button>
      </form>}
      {err && <p className="err" role="alert">{err}</p>}
      </div>
    </li>
  );
}

function Pic({ r }: { r: Row }) {
  const [broken, setBroken] = useState(false); // people change their X picture
  return r.avatar && !broken ? <img src={r.avatar} alt="" width={64} height={64} loading="lazy" referrerPolicy="no-referrer" onError={() => setBroken(true)} /> : <span className="blank" aria-hidden>{r.h[0].toUpperCase()}</span>;
}
const Name = ({ h }: { h: string }) => <a href={`https://x.com/${h}`} target="_blank" rel="noopener noreferrer">@{h}</a>;
const Line = ({ r, n, me }: { r: Row; n: number; me: boolean }) => <li className={me ? "me" : ""}><span className="num">{n}</span><Pic r={r} /><Name h={r.h} /><b className="num">{r.pts}</b></li>;
/** The top three. Spots nobody has yet stay open. */
const Podium = ({ top, me }: { top: Row[]; me: string }) => <ol className="podium">{[0, 1, 2].map((i) => { const r = top[i]; return <li key={i} className={r ? (r.h.toLowerCase() === me ? "me" : "") : "open"}>
  {r ? <><Pic r={r} /><Name h={r.h} /></> : <><span className="blank" aria-hidden>?</span><span>Open</span></>}
  <div><b>{i + 1}</b>{r && <span className="num">{r.pts} points</span>}</div>
</li>; })}</ol>;

export function Quests({ app, saved, onApp }: Props) {
  const [b, setB] = useState<Board | null>(null), [err, setErr] = useState(""), [all, setAll] = useState(false), [copied, setCopied] = useState(false), [closed, setClosed] = useState(false);
  const load = useCallback((fresh = false) => { api<Board>(`board${fresh ? `?t=${Date.now()}` : ""}`).then((r) => { setB(r); setErr(""); }, (e) => setErr((e as Error).message)); }, []);
  const total = app?.standing?.total;
  useEffect(() => { setClosed(applyClosed()); load(total != null); }, [load, total]);
  const name = app ? `@${app.h}` : "", st = app?.standing, me = app?.in ? app.h.toLowerCase() : "";
  const top = b?.top.slice(0, all ? 50 : 10) ?? [], daily = b?.quests.filter((q) => !isFixed(q.id)) ?? [];
  const bonus = useBonus()?.phase, live = bonus === "live";
  const friends = !closed && <li className={`qc ${live ? "hot" : ""}`} id="friends">
    <Points n={String(live ? FRIEND_BONUS : FRIEND_POINTS)} top={live ? "2x bonus" : ""} end="per friend" />
    <div className="qc-in">
      <h3>{live ? "Bring strong friends for double points" : "Bring strong friends"}</h3>
      {live && <p><b>Each friend who applies before {bonusEnds()} is worth {FRIEND_BONUS} points instead of {FRIEND_POINTS}.</b></p>}
      {bonus === "soon" && <p className="soon"><b>Double points are coming.</b> For 48 hours, each friend who applies will be worth {FRIEND_BONUS} points. Watch <a href={LINKS.x} target="_blank" rel="noopener noreferrer">@{X_TAG}</a> for the start.</p>}
      <p>Ask them to type your X name{app && <>, <b className="name">@{app.h}</b>,</>} under &quot;Who referred you?&quot; when they apply.</p>
      <p className="soft">A friend counts when their Ink Credit Score is {FRIEND_SCORE} or more. Up to {FRIEND_MAX} friends{live && `, so up to ${FRIEND_MAX * FRIEND_BONUS} points`}.</p>
      {app && <div className="step-row"><button type="button" className="btn line small" onClick={() => { navigator.clipboard.writeText(name).then(() => { setCopied(true); setTimeout(() => setCopied(false), 2000); }, () => window.prompt("Copy your X name", name)); }}>{copied ? "Copied" : "Copy my X name"}</button>{st && <span className="fine">{app.invited} applied, {st.friendCount} {st.friendCount === 1 ? "counts" : "count"}{!!st.bonusCount && `, ${st.bonusCount} at double points`}</span>}</div>}
    </div>
  </li>;
  const props = { app, saved, onApp, onDone: () => load(true) };
  return (
    <section id="quests">
      <div className="sec-head"><h2>Climb the leaderboard</h2><p className="lead">Your rank is your Ink Credit Score plus the points you earn here.</p></div>
      <Rarity />
      <div className="climb">
        <div>
          {!app?.in && !closed && <p className="notice">Quests count once your application is in. <a href="#apply">{app ? "Finish applying" : "Get your score"}</a></p>}
          <ul className="quests">
            {b?.quests.filter((q) => q.id === VISION.id).map((q) => <Item key={q.id} q={q} {...props} />)}
            {live && friends}
            {b?.quests.filter((q) => isFixed(q.id) && q.id !== VISION.id).map((q) => <Item key={q.id} q={q} {...props} />)}
            {daily.map((q) => <Item key={q.id} q={q} {...props} />)}
            {b && !daily.length && <li className="qc"><Points n="?" end="points" /><div className="qc-in"><h3>Daily quests</h3><p className="soft">A new one drops here every day, each with its own theme. <a href={LINKS.x} target="_blank" rel="noopener noreferrer">Follow @{X_TAG}</a> to catch them early.</p></div></li>}
            {!live && friends}
          </ul>
        </div>
        <div className="panel board">
          <div className="quest-top"><h3>Leaderboard</h3>{!!b?.of && <span className="fine">{b.of} applied</span>}</div>
          {err && !b ? <p className="soft">{err}</p> : !b ? <p className="soft">Loading…</p> : <><Podium top={top} me={me} />{!top.length && <p className="soft">Nobody&apos;s here yet. First place is yours to take.</p>}<ol className="lines">
            {top.slice(3).map((r, i) => <Line key={r.h} r={r} n={i + 4} me={r.h.toLowerCase() === me} />)}
            {st && app.rank && !top.some((r) => r.h.toLowerCase() === me) && <Line r={{ h: app.h, avatar: app.avatar, pts: st.total }} n={app.rank} me />}
          </ol></>}
          {(b?.top.length ?? 0) > 10 && <button type="button" className="link" onClick={() => setAll(!all)}>{all ? "Show the top 10" : `Show the top ${Math.min(50, b!.top.length)}`}</button>}
          {st && <p className="fine">Your {st.total} points: {st.score} score, {st.quests} quests, {st.friends} friends.</p>}
        </div>
      </div>
    </section>
  );
}
