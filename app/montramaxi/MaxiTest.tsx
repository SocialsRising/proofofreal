"use client";
/* Montra Maxi Test: "How loud do you moan for $MONTRA?" Enter an X handle (and a wallet for bag boosts); the moan meter
   scans for ~5 seconds with running commentary, then the needle swings to your level in dB. You get a title, a card
   to post and a spot on the board right away; posting it (and pasting the link) claims the airdrop. */
import { useEffect, useMemo, useRef, useState } from "react";
import { DIAL, DIAL_LABELS, DIAL_TICKS, DIAL_ZONES, dialAngle, dialArc, dialPoint } from "./_lib/dial";
import {
  BAGS_CAP, BASE_DB, DB, DIAL_MAX, EARLY, EARLY_DROP, FOLLOWER_RANGES, HOLD, MOAN, MONTRA, TIERS, TRINITY_DB, VIBE_MAX, WALLET_MAX, earlyDrop,
  EXTRA_PICS, cleanHandle, compact, montraLink, nextTier, picUrl, shareText, shortWallet, tierByKey, tierFor, type Part, type Pic, type Result, type TierKey,
} from "./_lib/maxi";

type Score = {
  result: Result; r: string | null; parts: Part[]; wallet: boolean; board?: boolean; rank?: number | null; total?: number | null; posted?: boolean; followers: number | null; xFound: boolean; shareUrl: string;
  holdings: { montra: number; early: number; moan: number; bags: { symbol: string; address: string; amount: number; db: number }[] } | null;
};
type Board = { enabled: boolean; rows: { h: string; n: string; a: string; s: number; t: TierKey; post: string; w: string }[]; total: number; tests: number };
type Phase = "form" | "scanning" | "followers" | "result";

const isWallet = (s: string) => /^0x[0-9a-fA-F]{40}$/.test(s.trim());
const pfp = (a: string, size: "normal" | "400x400" = "normal") => `https://pbs.twimg.com/profile_images/${a.replace("_400x400.", `_${size}.`)}`;
const pick = <T,>(a: T[]) => a[Math.floor(Math.random() * a.length)];
const shuffle = <T,>(a: T[]) => a.map((v) => [Math.random(), v] as const).sort((x, y) => x[0] - y[0]).map((x) => x[1]);
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
const reduced = () => typeof window !== "undefined" && window.matchMedia("(prefers-reduced-motion: reduce)").matches;

/** A line on the meter's screen and the moan cat that goes with it. */
type Line = { t: string; p: Pic };

/** What the meter "does" while it scans: a fresh mix every run. */
function scanLines(h: string, w: string): Line[] {
  const x = shuffle<Line>([
    { t: `Reading @${h}'s replies at 3am`, p: "asmr" }, { t: `Counting how many times @${h} said gm`, p: "anime" },
    { t: `Checking @${h}'s likes tab. Yikes`, p: "elite" }, { t: `Asking @${h}'s mutuals for a character reference`, p: "nerd" },
    { t: `Scrolling @${h}'s timeline for moans`, p: "elite" }, { t: `Measuring @${h}'s ratio potential`, p: "addict" },
    { t: `Replaying @${h}'s Spaces at 2x`, p: "cyber" }, { t: `Looking for @${h}'s finsta`, p: "blonde" },
  ]);
  const sw = w ? shortWallet(w) : "";
  const y = shuffle<Line>(w ? [
    { t: `Opening ${sw}'s bags (consensually)`, p: "soft" }, { t: `Sniffing ${sw} for $MOAN`, p: "mascot" },
    { t: `Weighing ${sw}'s $MONTRA stack`, p: "soft" }, { t: `Checking if ${sw} ever paper-handed`, p: "elite" },
    { t: `Counting ${sw}'s $EARLY like a dragon counts gold`, p: "nerd" }, { t: `Holding ${sw} up to the light`, p: "cyber" },
  ] : [
    { t: "No wallet? Bold. Measuring raw vocal talent", p: "elite" }, { t: "Wallet-free moaning detected. Respect", p: "mascot" },
    { t: "Skipping the bags, going by vibes", p: "anime" },
  ]);
  return [x[0], y[0], x[1], y[1] ?? x[2], x[2]].filter(Boolean).map((l) => ({ ...l, t: `${l.t}…` }));
}

/** The meter's reactions to what it found. */
function reactions(d: Score): Line[] {
  const out: Line[] = [];
  const f = d.followers, h = d.holdings;
  if (f != null) out.push(f >= 20_000 ? { t: pick([`${compact(f)} followers?! The timeline hears every moan 😳`, `${compact(f)} followers. You moan, CT listens`]), p: "elite" }
    : f >= 1_000 ? { t: pick([`${compact(f)} followers. A respectable crowd`, `${compact(f)} followers. Your moans have an audience`]), p: "blonde" }
    : { t: pick([`${compact(f)} followers. An intimate moan. We like it`, `${compact(f)} followers. Small room, big acoustics`]), p: "asmr" });
  if (h) {
    out.push(h.moan >= 100_000 ? { t: pick([`${compact(h.moan)} $MOAN detected. Oh my 🥵`, `${compact(h.moan)} $MOAN. Now that's a moan`]), p: "mascot" }
      : { t: pick(["0 $MOAN. The silence is deafening 🤐", "No $MOAN in here. Suspicious 🤨"]), p: "asmr" });
    if (h.montra >= 1_000) out.push({ t: pick([`${compact(h.montra)} $MONTRA. Certified loud`, `${compact(h.montra)} $MONTRA. The bags are moaning too`]), p: "soft" });
    if (h.early >= 1_000_000) out.push({ t: pick([`${compact(h.early)} $EARLY. Early and loud`, `${compact(h.early)} $EARLY. You heard it here first`]), p: "nerd" });
    if (d.parts.some((p) => p.key === "trinity" && p.db)) out.push({ t: "Holy trinity unlocked: $MONTRA + $EARLY + $MOAN 🔔", p: "addict" });
  }
  return out.slice(0, 3);
}

/** A moan cat, slapped on like a sticker. Keyed by picture so each swap pops in. */
function Sticker({ p, className }: { p: Pic; className: string }) {
  const src = picUrl(p);
  return <img key={src} src={src} alt="" className={className} width={360} height={360} decoding="async" />;
}

/** The meter's level bar: lit up to the reading, each segment in its zone's color. */
const LEDS = 20;
function Leds({ value }: { value: number | null }) {
  const step = DIAL_MAX / LEDS;
  return (
    <div className="mx-leds" aria-hidden>
      {Array.from({ length: LEDS }, (_, i) => (
        <i key={i} className={value != null && value >= i * step + step / 2 ? "on" : ""} style={{ ["--c" as string]: tierFor(i * step + step / 2).color }} />
      ))}
    </div>
  );
}

/** Each part of the reading gets a color, so the stacked bar and the list read together. */
const PART_COLOR: Record<Part["key"], string> = {
  base: "#5C2A47", vibe: "#A97C94", x: "#2F7FD0", montra: "#7A4DD8", early: "#D99A00", bags: "#F0661A", moan: "#FF4F9A", trinity: "#E11D2E",
};

/** "1M", "30M": $EARLY step labels. */
const mil = (n: number) => `${n / 1_000_000}M`;

/** Bigger $EARLY bag, bigger $MOAN airdrop: five steps that rise like a level meter, with yours lit. */
function EarlyDrop({ early, wallet }: { early: number | null; wallet: boolean }) {
  const x = early == null ? null : earlyDrop(early);
  const next = early == null ? EARLY_DROP[0] : EARLY_DROP.find((s) => early < s.min) ?? null;
  const top = EARLY_DROP[EARLY_DROP.length - 1].x;
  return (
    <section className="mx-drop" aria-labelledby="mx-drop-h">
      <div className="mx-drop-copy">
        <h2 id="mx-drop-h">Bigger $EARLY bag, bigger $MOAN airdrop</h2>
        <p>Hold more $EARLY in the wallet you tested with and your share of any $MOAN airdrop goes up, step by step, to {top}× at 30M.</p>
        <p className="mx-drop-you" role="status">
          {!wallet || early == null ? "Test with your wallet to see which step you're on."
            : x === 1 ? <>You hold <b>{compact(early)} $EARLY</b>: the base share. Hold {mil(EARLY_DROP[0].min)} for <b>{EARLY_DROP[0].x}×</b>.</>
            : <>You hold <b>{compact(early)} $EARLY</b>: a <b>{x}×</b> share.{next ? <> Hold {mil(next.min)} for <b>{next.x}×</b>.</> : " That's the top step."}</>}
        </p>
        <a className="mx-btn primary" href={montraLink(EARLY)} target="_blank" rel="noopener noreferrer">Get $EARLY on Montra</a>
      </div>
      <ol className="mx-steps" aria-label="$EARLY airdrop steps">
        {EARLY_DROP.map((s, i) => {
          const on = x != null && x >= s.x, mine = x === s.x;
          return (
            <li key={s.min} className={`${on ? "on" : ""}${mine ? " mine" : ""}`} style={{ ["--h" as string]: `${28 + (i / (EARLY_DROP.length - 1)) * 72}%` }}>
              <span className="mx-step-bar"><b>{s.x}×</b>{mine && <em>You</em>}</span>
              <span className="mx-step-label">{mil(s.min)}</span>
            </li>
          );
        })}
      </ol>
      <p className="mx-fine mx-drop-fine">Shares are a guide for the team. Any airdrop is up to them and isn&apos;t promised.</p>
    </section>
  );
}

const LINKS = [
  { label: "X / Twitter", href: "https://x.com/socialsrising" },
  { label: "Discord", href: "https://discord.gg/krVPuyksQy" },
  { label: "Telegram", href: "https://t.me/+Wzr9-0gNQtM2YTEx" },
  { label: "$EARLY on Montra", href: montraLink(EARLY) },
];
const TICKER = ["MOAN 4 MONTRA", "How loud are you?", "$MOAN", "$MONTRA", "$EARLY", "Loudest moaners get noticed", "24 hours only"];

function Dial({ value, scanning, peak }: { value: number | null; scanning: boolean; peak: boolean }) {
  const deg = value == null ? (scanning ? -5 : -66) : dialAngle(value);
  return (
    <svg className="mx-dial" viewBox={`0 0 ${DIAL.w} ${DIAL.h}`} role="img" aria-label={value == null ? "Moan meter" : `Moan meter reading ${value} dB`}>
      <defs>
        <linearGradient id="mx-glass" x1="0" y1="0" x2="0.35" y2="1">
          <stop offset="0" stopColor="#fff" stopOpacity=".55" /><stop offset=".45" stopColor="#fff" stopOpacity="0" />
        </linearGradient>
        <radialGradient id="mx-vignette" cx=".5" cy=".95" r=".9">
          <stop offset=".6" stopColor="#2A0B1E" stopOpacity="0" /><stop offset="1" stopColor="#2A0B1E" stopOpacity=".16" />
        </radialGradient>
      </defs>
      <rect className="mx-dial-face" width={DIAL.w} height={DIAL.h} rx="22" />
      <rect width={DIAL.w} height={DIAL.h} rx="22" fill="url(#mx-vignette)" />
      {DIAL_ZONES.map((z) => <path key={z.key} d={dialArc(z.from, z.to, DIAL.r)} stroke={z.color} strokeWidth="12" fill="none" />)}
      {DIAL_TICKS.map((v) => {
        const major = v % 40 === 0, [x0, y0] = dialPoint(dialAngle(v), DIAL.r - (major ? 26 : 18)), [x1, y1] = dialPoint(dialAngle(v), DIAL.r - 8);
        return <line key={v} x1={x0} y1={y0} x2={x1} y2={y1} className={major ? "mx-tick major" : "mx-tick"} />;
      })}
      {DIAL_LABELS.map((v) => { const [x, y] = dialPoint(dialAngle(v), DIAL.r - 46); return <text key={v} x={x} y={y + 6} className="mx-dial-num">{v}</text>; })}
      <text x={DIAL.cx} y={DIAL.cy - 62} className="mx-dial-unit">dB</text>
      <circle cx={DIAL.w - 34} cy="34" r="8" className={peak ? "mx-peak on" : "mx-peak"} />
      <text x={DIAL.w - 50} y="39" className="mx-peak-label">peak</text>
      <g className="mx-needle" style={{ transform: `rotate(${deg}deg)` }}>
        <g className={scanning ? "mx-needle-jitter" : undefined}>
          <line x1={DIAL.cx} y1={DIAL.cy} x2={DIAL.cx} y2={DIAL.cy - DIAL.r + 6} />
        </g>
      </g>
      <circle cx={DIAL.cx} cy={DIAL.cy} r="11" className="mx-pivot" />
      <circle cx={DIAL.cx} cy={DIAL.cy} r="4" className="mx-pivot-cap" />
      <path d={`M22 0H${DIAL.w - 22}Q${DIAL.w} 0 ${DIAL.w} 22V80Q${DIAL.w * 0.55} 128 0 150V22Q0 0 22 0Z`} fill="url(#mx-glass)" pointerEvents="none" />
    </svg>
  );
}

export function MaxiTest({ shared }: { shared: { h: string; s: number; t: TierKey; n: string } | null }) {
  const [handle, setHandle] = useState("");
  const [wallet, setWallet] = useState("");
  const [phase, setPhase] = useState<Phase>("form");
  const [err, setErr] = useState("");
  const [res, setRes] = useState<Score | null>(null);
  const [status, setStatus] = useState("");
  const [scanPic, setScanPic] = useState<Pic>("mascot");
  const [readout, setReadout] = useState<number | null>(null);
  const [cardOk, setCardOk] = useState(false);
  const [copied, setCopied] = useState("");
  const [board, setBoard] = useState<Board | null>(null);
  const [postUrl, setPostUrl] = useState("");
  const [entering, setEntering] = useState(false);
  const [entry, setEntry] = useState<{ ok: boolean; text: string } | null>(null);
  const [posted, setPosted] = useState(false);
  const [claimed, setClaimed] = useState(false);
  const cardBlob = useRef<Blob | null>(null);
  const runId = useRef(0);
  const device = useRef<HTMLElement>(null);
  const boardList = useRef<HTMLOListElement>(null);
  useEffect(() => {
    const ol = boardList.current, me = ol?.querySelector<HTMLElement>("li[data-me]");
    if (ol && me && phase === "result") ol.scrollTop = Math.max(0, me.offsetTop - ol.clientHeight / 2 + me.clientHeight / 2);
  }, [board, phase]);

  const loadBoard = (fresh = false) => fetch(`/api/montramaxi/board${fresh ? `?t=${Date.now()}` : ""}`, { cache: "no-store" }).then((r) => r.json()).then((d: Board) => setBoard(d)).catch(() => null);
  useEffect(() => { loadBoard(); }, []);
  // Warm the cache so the cats swap instantly during the scan.
  useEffect(() => {
    const id = setTimeout(() => { for (const p of [...TIERS.map((t) => t.key), ...EXTRA_PICS] as const) new Image().src = picUrl(p); }, 1200);
    return () => clearTimeout(id);
  }, []);

  // While scanning, the readout flickers like a live meter.
  useEffect(() => {
    if (phase !== "scanning" || reduced()) return;
    const id = setInterval(() => setReadout(20 + Math.floor(Math.random() * 120)), 140);
    return () => clearInterval(id);
  }, [phase]);

  // On the result, the readout counts up while the needle swings.
  useEffect(() => {
    if (phase !== "result" || !res) return;
    const end = res.result.s;
    if (reduced()) { setReadout(end); return; }
    const t0 = performance.now();
    let raf = 0;
    const tick = (t: number) => { const k = Math.min(1, (t - t0) / 1300); setReadout(Math.round(end * (1 - Math.pow(1 - k, 3)))); if (k < 1) raf = requestAnimationFrame(tick); };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [phase, res]);

  async function run(fr?: number) {
    setErr("");
    const h = cleanHandle(handle);
    if (!h) return setErr("Enter your X handle, like @mememaxxers.");
    const w = wallet.trim();
    if (w && !isWallet(w)) return setErr("That wallet address doesn't look right. It should be 0x and 40 characters.");
    const id = ++runId.current;
    const live = () => runId.current === id;
    setPhase("scanning"); setRes(null); setCardOk(false); setCopied(""); setEntry(null); setPostUrl(""); setPosted(false); cardBlob.current = null;
    device.current?.scrollIntoView({ behavior: reduced() ? "auto" : "smooth", block: "start" });
    const t0 = performance.now();
    const lines = scanLines(h, w);
    const say = (l: Line) => { setStatus(l.t); setScanPic(l.p); };
    let i = 0;
    say(lines[0]);
    const timer = setInterval(() => { i = Math.min(i + 1, lines.length - 1); say(lines[i]); }, 950);
    let d: Score & { needFollowers?: boolean; error?: string };
    try {
      const r = await fetch("/api/montramaxi/score", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ x: h, w: w || undefined, fr }) });
      d = await r.json();
      if (!r.ok) throw new Error(d.error ?? "Something went wrong. Try again.");
    } catch (e) {
      clearInterval(timer);
      if (live()) { setErr((e as Error).message); setPhase("form"); setReadout(null); }
      return;
    }
    clearInterval(timer);
    if (!live()) return;
    if (d.needFollowers) { setPhase("followers"); setReadout(null); return; }
    // Let the last scan line land, then react to what the meter found, then hold until ~5 seconds.
    await sleep(Math.max(0, 900 - ((performance.now() - t0) % 950)));
    for (const line of reactions(d)) { if (!live()) return; say(line); await sleep(1050); }
    const left = 5200 - (performance.now() - t0);
    if (left > 0) { say({ t: pick(["Final reading…", "Calibrating the needle…", "Turning it up to 11…", "Checking for clipping…"]), p: pick<Pic>(["mascot", ...EXTRA_PICS]) }); await sleep(left); }
    if (!live()) return;
    setRes(d); setPhase("result"); setClaimed(!!d.posted);
    if (d.rank) loadBoard(true);
    setStatus("");
  }

  async function enter(e: React.FormEvent) {
    e.preventDefault();
    if (!res) return;
    setEntering(true); setEntry(null);
    try {
      const r = await fetch("/api/montramaxi/enter", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ x: res.result.h, url: postUrl.trim() }) });
      const d = await r.json();
      if (!r.ok) throw new Error(d.error ?? "Something went wrong. Try again.");
      setClaimed(true);
      setEntry({ ok: true, text: d.wallet ? `Claimed. You're in the $MOAN airdrop at #${d.rank} of ${d.total}.` : "Post verified, but there's no wallet on this reading. Test again with your wallet, then paste the link again." });
      loadBoard(true);
    } catch (err) { setEntry({ ok: false, text: (err as Error).message }); }
    setEntering(false);
  }

  const tier = res ? tierByKey(res.result.t) ?? tierFor(res.result.s) : null;
  const next = res ? nextTier(res.result.s) : null;
  const text = res ? shareText(res.result) : "";
  const card = res?.r ? `/api/montramaxi/card?r=${encodeURIComponent(res.r)}` : null;

  // Cheapest ways to get louder, from what the wallet holds now.
  const louder = useMemo(() => {
    if (!res) return [];
    const out: { text: string; db: number; href?: string }[] = [];
    const h = res.holdings;
    if (!res.wallet || !h) out.push({ text: "Add your wallet: $MONTRA, $EARLY and $MOAN holders get the biggest boosts", db: WALLET_MAX });
    else {
      if (h.moan < 10_000_000) out.push({ text: h.moan < 100_000 ? "Hold 100K $MOAN" : h.moan < 1_000_000 ? "Hold 1M $MOAN" : "Hold 10M $MOAN", db: h.moan < 100_000 ? HOLD.small : h.moan < 1_000_000 ? HOLD.medium - HOLD.small : HOLD.large - HOLD.medium, href: montraLink(MOAN) });
      if (h.montra < 10_000) out.push({ text: h.montra < 1_000 ? "Hold 1K $MONTRA" : "Hold 10K $MONTRA", db: h.montra < 1_000 ? HOLD.medium : HOLD.large - HOLD.medium, href: montraLink(MONTRA) });
      if (h.early < 10_000_000) out.push({ text: h.early < 1_000_000 ? "Hold 1M $EARLY" : "Hold 10M $EARLY", db: h.early < 1_000_000 ? HOLD.medium : HOLD.large - HOLD.medium, href: montraLink(EARLY) });
      if (!res.parts.some((p) => p.key === "trinity" && p.db)) out.push({ text: "Hold all three for the holy trinity", db: TRINITY_DB });
      const bagsDb = res.parts.find((p) => p.key === "bags")?.db ?? 0;
      if (bagsDb < BAGS_CAP) out.push({ text: "Hold 10K+ of a top-15 Montra token", db: Math.min(DB.small, BAGS_CAP - bagsDb), href: "https://montramarkets.xyz/" });
    }
    const xdb = res.parts.find((p) => p.key === "x")?.db ?? 0;
    if (xdb < DB.large) out.push({ text: xdb === 0 ? "Grow your X to 1K followers" : xdb === DB.small ? "Grow your X to 10K followers" : "Grow your X to 20K followers", db: xdb === 0 ? DB.small : xdb === DB.small ? DB.medium - DB.small : DB.large - DB.medium });
    return out.slice(0, 4);
  }, [res]);

  // Keep the card's bytes on hand, so "Post on X" can attach or save it without waiting.
  useEffect(() => {
    if (!cardOk || !card) return;
    fetch(card).then((r) => r.blob()).then((b) => { cardBlob.current = b; }).catch(() => null);
  }, [cardOk, card]);
  const save = (blob: Blob, name: string) => {
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a"); a.href = url; a.download = name; a.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  };

  /** The post links to the plain test page, so the person's own card rides along as an image: phones get the share
      sheet with the card attached (and the text copied, in case X drops it); desktops open X and save the card. */
  function post() {
    if (!res) return;
    const intent = `https://x.com/intent/post?text=${encodeURIComponent(text)}`;
    const blob = cardBlob.current, name = `montra-maxi-${res.result.h}.png`;
    const file = blob ? new File([blob], name, { type: "image/png" }) : null;
    const nav = navigator as Navigator & { canShare?: (d: ShareData) => boolean };
    if (file && /Mobi|Android/i.test(navigator.userAgent) && nav.canShare?.({ files: [file] })) {
      navigator.clipboard?.writeText(text).catch(() => null);
      nav.share({ files: [file], text }).catch(() => null);
    } else {
      window.open(intent, "_blank", "noopener,noreferrer");
      if (blob) save(blob, name);
    }
    setPosted(true);
  }

  async function download() {
    if (!card || !res) return;
    const blob: Blob = cardBlob.current ?? await fetch(card).then((r) => r.blob());
    const file = new File([blob], `montra-maxi-${res.result.h}.png`, { type: "image/png" });
    // Phones: the share sheet (post with the image attached). Desktop: save the file.
    const nav = navigator as Navigator & { canShare?: (d: ShareData) => boolean };
    if (nav.canShare?.({ files: [file] }) && /Mobi|Android/i.test(navigator.userAgent)) {
      try { await nav.share({ files: [file], text }); return; } catch { /* fall through to download */ }
    }
    save(blob, file.name);
  }
  const copy = (value: string, what: string) => navigator.clipboard?.writeText(value).then(() => { setCopied(what); setTimeout(() => setCopied(""), 1600); });
  const again = () => { runId.current++; setPhase("form"); setRes(null); setReadout(null); setHandle(""); setWallet(""); setStatus(""); device.current?.scrollIntoView({ behavior: "smooth", block: "start" }); };

  const scanning = phase === "scanning";
  const shown = phase === "result" && res ? res.result.s : null;
  const readText = readout == null ? "--" : String(readout);
  // The cat on screen: the scan's running commentary, then your tier. Before that, the mascot (or a friend's tier on their link).
  const cat: Pic = scanning ? scanPic : phase === "result" && tier ? tier.key : phase === "followers" ? "asmr" : shared && tierByKey(shared.t) ? shared.t : "mascot";

  // The leaderboard: under your share buttons once you have a reading (scrolled to your row), else below the meter.
  const boardEl = board?.enabled ? (
        <section className={`mx-board${phase === "result" ? " in-result" : ""}`} aria-labelledby="mx-board-h">
          <div className="mx-board-head">
            <h2 id="mx-board-h">Loudest moaners</h2>
            <p>{board.total.toLocaleString("en-US")} on the board. <span className="mx-claimed-key">✓</span> posted and in the airdrop.</p>
          </div>
          {board.rows.length ? (
            <ol ref={boardList}>
              {board.rows.map((b, i) => {
                const t = tierByKey(b.t);
                const me = res?.result.h.toLowerCase() === b.h.toLowerCase();
                return (
                  <li key={b.h} data-me={me || undefined} className={`${me ? "me" : ""}${i < 3 ? ` top top${i + 1}` : ""}`} style={{ ["--c" as string]: t?.color }}>
                    <span className="mx-rk">{i + 1}</span>
                    <a className="mx-who" href={`https://x.com/${b.h}`} target="_blank" rel="noopener noreferrer">
                      {b.a ? <img src={pfp(b.a)} alt="" width={44} height={44} loading="lazy" /> : <span className="mx-nopfp" aria-hidden>😮‍💨</span>}
                      <span><b>{b.n}{b.post ? <span className="mx-claimed-key" title="Posted: in the airdrop"> ✓</span> : null}</b><small>@{b.h}, {t?.name}</small></span>
                    </a>
                    {b.w ? <button type="button" className="mx-wallet" onClick={() => copy(b.w, b.w)} title={`Copy ${b.w}`}>{copied === b.w ? "Copied" : shortWallet(b.w)}</button> : <span className="mx-wallet none">No wallet</span>}
                    {b.post ? <a className="mx-score" href={b.post} target="_blank" rel="noopener noreferrer" title="See the post">{b.s}<small>dB</small></a> : <span className="mx-score">{b.s}<small>dB</small></span>}
                  </li>
                );
              })}
            </ol>
          ) : <p className="mx-empty">No one&apos;s on the board yet. Post your result and take the top spot.</p>}
        </section>
  ) : null;

  return (
    <>
    <div className="mx-ticker" aria-hidden>
      <div>{[0, 1].map((k) => <span key={k}>{TICKER.map((t) => <b key={t}>{t}</b>)}</span>)}</div>
    </div>
    <main className="mx-main">
      <header className="mx-top">
        <a className="mx-mark" href="/montramaxi">Montra Maxi Test</a>
        <a href="https://x.com/mememaxxers" target="_blank" rel="noopener noreferrer">@mememaxxers</a>
      </header>

      {shared && phase === "form" && (
        <p className="mx-shared"><b>@{shared.h}</b> moans at <b>{shared.s} dB</b> for $MONTRA ({tierByKey(shared.t)?.name} {tierByKey(shared.t)?.emoji}). Can you get louder?</p>
      )}

      <div className="mx-stage">
      <section className="mx-hero">
        <p className="mx-eyebrow"><i aria-hidden /> On air for 24 hours</p>
        {/* A crescendo: each line a notch louder (wider and heavier) than the last. */}
        <h1 className="mx-cresc"><span className="c1">How loud do you </span><span className="c2">moan for </span><span className="c3">$MONTRA?</span></h1>
        <p className="mx-lead">Drop your X and your wallet. The meter reads your followers and your $MONTRA, $EARLY and $MOAN bags, then tells the timeline how loud you are.</p>
        <Sticker p={cat} className="mx-pic mx-pic-hero" />
      </section>

      <section className={`mx-device is-${phase}`} ref={device} aria-label="Moan meter">
        <Sticker p={cat} className="mx-pic mx-pic-corner" />
        <Dial value={shown} scanning={scanning} peak={!!res && phase === "result" && res.result.s >= 110} />
        <div className="mx-plate" aria-hidden><span>Moan-o-meter</span><span>MX-1 · tuned for $MONTRA</span></div>
        <div className="mx-readout">
          <output className="mx-db" aria-live="off"><span>{readText}</span><small>dB</small></output>
          <p className="mx-status" aria-live="polite">
            {scanning ? status
              : phase === "result" && tier ? <><b>{tier.name} {tier.emoji}</b> {res?.result.q ? <span>Top {res.result.q}% of everyone measured</span> : null}</>
              : phase === "followers" ? "X is being shy right now 🙈"
              : board?.enabled && board.tests > 0 ? `${board.tests.toLocaleString("en-US")} moans measured so far` : "Ready when you are"}
          </p>
        </div>
        <Leds value={readout} />

        {phase === "form" && (
          <form className="mx-form" onSubmit={(e) => { e.preventDefault(); run(); }}>
            <label>
              <span>Your X handle</span>
              <input value={handle} onChange={(e) => setHandle(e.target.value)} placeholder="@yourhandle" autoComplete="off" autoCapitalize="none" spellCheck={false} maxLength={60} />
            </label>
            <label>
              <span>Your Elysium wallet <em>optional, up to +{WALLET_MAX} dB</em></span>
              <input className="mx-mono" value={wallet} onChange={(e) => setWallet(e.target.value)} placeholder="0x…" autoComplete="off" spellCheck={false} maxLength={42} />
            </label>
            <button className="mx-go" type="submit">Measure my moan</button>
            {err && <p className="mx-err" role="alert">{err}</p>}
            <p className="mx-fine">Read-only. Nothing to connect or sign, and your wallet never goes in your share link.</p>
          </form>
        )}

        {phase === "followers" && (
          <div className="mx-form">
            <p className="mx-q">How many followers does <b>@{cleanHandle(handle)}</b> have?</p>
            <div className="mx-chips">{FOLLOWER_RANGES.map((r, i) => <button key={r} type="button" className="mx-chip" onClick={() => run(i)}>{r}</button>)}</div>
            <button type="button" className="mx-linkbtn" onClick={() => setPhase("form")}>Back</button>
          </div>
        )}

        {phase === "result" && res && tier && (
          <div className="mx-verdict">
            <p>{tier.line} About as loud as {tier.like}.</p>
            {next && <p className="mx-next">{next.min - res.result.s} dB to {next.name} {next.emoji}</p>}
          </div>
        )}
      </section>
      </div>

      {phase === "result" && res && tier && (
        <section className="mx-result">
          <div className="mx-col">
          <div className="mx-cardimg">
            {card ? <img src={card} alt={`${tier.name}: ${res.result.s} dB`} width={1200} height={630} onLoad={() => setCardOk(true)} className={cardOk ? "ok" : ""} /> : null}
            {!cardOk && <span className="mx-cardph">Printing your card…</span>}
          </div>

          <div className="mx-share">
            <button type="button" className="mx-btn primary" onClick={post}>Post on X</button>
            <button type="button" className="mx-btn" onClick={download} disabled={!cardOk}>Download card</button>
            <button type="button" className="mx-btn" onClick={() => copy(text, "post")}>{copied === "post" ? "Copied" : "Copy post"}</button>
          </div>
          {posted && <p className="mx-hint" role="status">📎 Your card is saved. Drop it into the post so everyone sees your reading.</p>}
          {boardEl}
          </div>

          <div className="mx-col">

          {res.board ? (
            <form className="mx-panel mx-enter" onSubmit={enter}>
              {res.rank ? <p className="mx-rank"><b>#{res.rank}</b> <span>of {res.total?.toLocaleString("en-US")} on the board</span></p> : null}
              <h2>{claimed ? "Airdrop spot claimed ✅" : "Post it to claim your airdrop"}</h2>
              <p>{claimed
                ? "Your post is verified. Test again any time: your spot moves with your latest reading."
                : <>You&apos;re on the board, but only people who post their result are in the $MOAN airdrop. Post it, then paste the link to your post here.{res.wallet ? "" : " Test with your wallet too, or there's nowhere to send it."}</>}</p>
              <div className="mx-row">
                <input value={postUrl} onChange={(e) => setPostUrl(e.target.value)} placeholder="https://x.com/you/status/…" autoComplete="off" spellCheck={false} inputMode="url" aria-label="Link to your post" />
                <button className="mx-btn primary" type="submit" disabled={entering || !postUrl.trim()}>{entering ? "Checking…" : claimed ? "Update post" : "Claim"}</button>
              </div>
              {entry && <p className={entry.ok ? "mx-ok" : "mx-err"} role="status">{entry.text}</p>}
              <p className="mx-fine">The board shows your X, score and wallet.</p>
            </form>
          ) : (
            <div className="mx-panel">
              <h2>Psst, $MOAN airdrop? 👀</h2>
              <p>Word is the loudest moaners who post their result could catch one. Post it, tag your friends, keep your wallet loaded.</p>
            </div>
          )}
          </div>

          <div className="mx-split">
            <div className="mx-panel mx-printout">
              <h2>Your reading</h2>
              <div className="mx-stack" role="img" aria-label={`${res.result.s} dB, built from: ${res.parts.filter((p) => p.db).map((p) => `${p.label} ${p.db}`).join(", ")}`}>
                {res.parts.filter((p) => p.db).map((p) => <i key={p.key} style={{ flexGrow: p.db, background: PART_COLOR[p.key] }} />)}
              </div>
              <ul className="mx-parts">
                {res.parts.filter((p) => p.db || ["x", "montra", "early", "moan"].includes(p.key)).map((p) => (
                  <li key={p.key} className={p.db ? "" : "zero"} style={{ ["--c" as string]: PART_COLOR[p.key] }}><span>{p.label}</span><b>+{p.db}</b></li>
                ))}
                <li className="total"><span>Total</span><b>{res.result.s} dB</b></li>
              </ul>
              {!res.xFound && <p className="mx-fine">Followers self-reported because X didn&apos;t answer.</p>}
            </div>
            <div className="mx-panel">
              <h2>Get louder</h2>
              <ul className="mx-parts">
                {louder.map((l) => <li key={l.text}><span>{l.href ? <a href={l.href} target="_blank" rel="noopener noreferrer">{l.text}</a> : l.text}</span><b>+{l.db}</b></li>)}
              </ul>
              <button type="button" className="mx-btn" onClick={again}>Measure someone else</button>
            </div>
          </div>

          <EarlyDrop early={res.wallet && res.holdings ? res.holdings.early : null} wallet={res.wallet} />
        </section>
      )}

      {phase !== "result" && boardEl}

      <section className="mx-ladder" aria-labelledby="mx-ladder-h">
        <h2 id="mx-ladder-h">The moan ladder</h2>
        <ol>
          {[...TIERS].reverse().map((t, i, arr) => {
            const hi = i < arr.length - 1 ? arr[i + 1].min - 1 : null;
            return (
              <li key={t.key} className={res && phase === "result" && res.result.t === t.key ? "me" : ""} style={{ ["--c" as string]: t.color }}>
                <img src={picUrl(t.key)} alt="" width={360} height={360} loading="lazy" decoding="async" />
                <b>{t.emoji} {t.name}</b>
                <small>{hi != null ? `${t.min}–${hi} dB` : `${t.min}+ dB`}, like {t.like}</small>
              </li>
            );
          })}
        </ol>
        <details className="mx-how">
          <summary>How the meter scores you</summary>
          <ul>
            <li>Everyone starts at {BASE_DB} dB, plus a 0–{VIBE_MAX} dB vibe check.</li>
            <li>$MOAN: 100K+ <b>+{HOLD.small}</b>, 1M+ <b>+{HOLD.medium}</b>, 10M+ <b>+{HOLD.large}</b></li>
            <li>$MONTRA: 1K+ <b>+{HOLD.medium}</b>, 10K+ <b>+{HOLD.large}</b></li>
            <li>$EARLY: 1M+ <b>+{HOLD.medium}</b>, 10M+ <b>+{HOLD.large}</b></li>
            <li>Hold all three: <b>+{TRINITY_DB}</b> holy trinity bonus</li>
            <li>X followers: 1K+ <b>+{DB.small}</b>, 10K+ <b>+{DB.medium}</b>, 20K+ <b>+{DB.large}</b></li>
            <li>Other top-15 Montra tokens: 10K+ <b>+{DB.small}</b>, 100K+ <b>+{DB.medium}</b> each, up to <b>+{BAGS_CAP}</b></li>
          </ul>
        </details>
      </section>

      <footer className="mx-foot">
        <div className="mx-foot-top">
          <p className="mx-foot-mark">Moan 4 Montra</p>
          <nav aria-label="Community links">
            {LINKS.map((l) => <a key={l.label} href={l.href} target="_blank" rel="noopener noreferrer">{l.label} <span aria-hidden>↗</span></a>)}
          </nav>
        </div>
        <p>Made for fun by <a href="https://x.com/mememaxxers" target="_blank" rel="noopener noreferrer">@mememaxxers</a>. Not affiliated with Montra.</p>
        <p>Not financial advice. Any airdrop is up to the team and isn&apos;t promised.</p>
      </footer>
    </main>
    </>
  );
}
