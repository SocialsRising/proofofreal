import "server-only";
/* One Crack Card application: build it from public data, save it, and shape what its owner gets to see. */
import { randomBytes } from "node:crypto";
import type { Address } from "viem";
import { place } from "./board";
import { X_TAG } from "./config";
import { holdings, ink, inkStats, isName, isSolana, trades } from "./ink";
import { MESSAGE_MINUTES, walletMessage } from "./message";
import type { Standing } from "./quest";
import { BOOSTS, tally, type Boost, type BoostKey, type Past } from "./score";
import { K, PENDING_TTL, kv, kvMany, release, sha, take, type App, type Cmd } from "./store";
import { ethos, pastPost, profile, type Profile } from "./x";

const ABC = "ABCDEFGHJKMNPQRSTUVWXYZ23456789";
export const newKey = () => randomBytes(24).toString("hex");
const newCode = () => `INK-${Array.from(randomBytes(6), (b) => ABC[b % ABC.length]).join("")}`;

/** The saved application for this browser's key: waiting for its post, already in, or neither. */
export async function load(key: string, handle: string): Promise<{ app: App; in: boolean } | null> {
  const [p, e] = (await kvMany([["GET", K.pending(key)], ["HGET", K.apps, handle.toLowerCase()]])) as (string | null)[];
  const entry = e ? (JSON.parse(e) as App) : null;
  if (entry && entry.kh === sha(key)) return { app: rescore(entry), in: true };
  const pend = p ? (JSON.parse(p) as App) : null;
  return pend && pend.h.toLowerCase() === handle.toLowerCase() ? { app: pend, in: false } : null;
}

export async function signedBy(handle: string, wallet: Address, sig: string, issued: string) {
  const t = Date.parse(issued);
  if (!Number.isFinite(t) || Math.abs(Date.now() - t) > MESSAGE_MINUTES * 60_000 || !/^0x[0-9a-fA-F]{130,8000}$/.test(sig)) return false;
  return ink.verifyMessage({ address: wallet, message: walletMessage(handle, wallet, issued), signature: sig as `0x${string}` }).catch(() => false);
}

export function rescore(a: App) {
  // The main wallet counts right away, signed or not. The card is minted to it, so naming a stranger's wallet only helps the
  // stranger. A wallet can be on one application, and signing for it beats having typed it in (see `claim`).
  const t = tally({ x: a.x, ethos: a.ethos, ink: a.ink, hold: a.hold, posted: !!a.post, boosts: a.boosts, past: a.past });
  a.parts = t.parts; a.total = t.total;
  return a;
}

export type Input = { handle: string; wallet: string; signed: boolean; boosts: Partial<Record<BoostKey, string>>; past: string[]; ref: string } & Pick<App, "joke" | "story" | "notes" | "idea">;
/** Looks everything up and returns the application, or the reason it can't. */
export async function build(i: Input, prev: App | null, key: string): Promise<{ app: App } | { error: string; status: number }> {
  const me = i.handle.toLowerCase(), w = i.wallet.toLowerCase() as Address | "";
  const seen = new Set<string>();
  const boosts = BOOSTS.flatMap((b) => (i.boosts[b.key] ? [[b.key, i.boosts[b.key]!] as const] : []));
  const at = prev?.at ?? Date.now(), known = new Map((prev?.past ?? []).filter((x) => x.s === "ok").map((x) => [x.id, x]));
  const [p, eth, stats, hold, checked, past] = await Promise.all([
    profile(i.handle),
    ethos(i.handle).catch(() => undefined),
    w ? inkStats(w).catch(() => null) : null,
    w ? holdings(w).catch(() => null) : [],
    Promise.all(boosts.map(async ([k, a]): Promise<[BoostKey, Boost]> => {
      const id = a.startsWith("0x") ? a.toLowerCase() : a;
      if (k === "fomo" && !isSolana(a) && isName(a)) return [k, { w: a.replace(/^@/, ""), s: "saved" }];
      if (seen.has(id)) return [k, { w: a, s: "used" }];
      seen.add(id);
      const [asBoost, asMain] = (await kvMany([["GET", K.boost(a)], ["GET", K.wallet(a)]])) as (string | null)[];
      if ((asBoost && asBoost !== me) || (asMain && asMain !== me)) return [k, { w: a, s: "used" }];
      return [k, { w: a, ...(await trades(k, a)) }];
    })),
    Promise.all(i.past.map((id): Past | Promise<Past> => known.get(id) ?? pastPost(id, i.handle, at))),
  ]);
  if (w && (!stats || !hold)) return { error: "Ink didn't answer in time. Try again in a minute.", status: 503 };
  const now = Date.now();
  return { app: rescore({
    h: p?.handle ?? eth?.handle ?? prev?.h ?? i.handle, name: p?.name || eth?.name || prev?.name || "", avatar: p?.avatar || eth?.avatar || prev?.avatar || "", code: prev?.code ?? newCode(), at, upd: now, kh: sha(key),
    // Newest reading first, then what we already had. Ethos knows when an account was made even if X lookups don't.
    x: { created: p?.x.created ?? prev?.x.created ?? eth?.created ?? null, followers: p?.x.followers ?? prev?.x.followers ?? null, posts: p?.x.posts ?? prev?.x.posts ?? null },
    ethos: eth === undefined ? prev?.ethos ?? null : eth?.score ?? null, w, signed: !!w && i.signed, ink: stats, hold: hold ?? [], boosts: Object.fromEntries(checked), past, idea: i.idea, joke: i.joke, story: i.story, notes: i.notes, ref: i.ref, post: prev?.post ?? "",
    parts: { x: 0, ethos: 0, ink: 0, hold: 0, post: 0, boost: 0, past: 0 }, total: 0,
  }) };
}

/** Fills in what the profile lookup missed, using the author details that come with their own post. */
export function learn(a: App, who: Profile | null) {
  if (!who || who.handle.toLowerCase() !== a.h.toLowerCase()) return;
  a.h = who.handle; a.name ||= who.name; a.avatar ||= who.avatar;
  a.x = { created: who.x.created ?? a.x.created, followers: who.x.followers ?? a.x.followers, posts: who.x.posts ?? a.x.posts };
}

type Scan = { w: string; c: string; at: number };
/** Saves a scan that's waiting for its post. `who` is the caller's hashed address. */
export const savePending = (key: string, a: App, who: string) => kvMany([
  ["SET", K.pending(key), JSON.stringify(a), "EX", PENDING_TTL],
  ["HSET", K.scans(a.h), a.kh, JSON.stringify({ w: a.w, c: who, at: Date.now() } satisfies Scan)], ["EXPIRE", K.scans(a.h), PENDING_TTL],
]);
/** True if someone else scanned or applied with this X account. A public post alone can't tell the two apart, so whoever
    is real has to post the private code. The same signed wallet, or the same connection, counts as the same person. */
export async function contested(a: App, who: string) {
  const [flat, e] = (await kvMany([["HGETALL", K.scans(a.h)], ["HGET", K.apps, a.h.toLowerCase()]])) as [string[] | null, string | null];
  const others = new Map<string, Scan>();
  for (let i = 0; i < (flat?.length ?? 0); i += 2) { const s = JSON.parse(flat![i + 1]) as Scan; if (Date.now() - s.at < PENDING_TTL * 1000) others.set(flat![i], s); }
  const entry = e ? (JSON.parse(e) as App) : null;
  if (entry) others.set(entry.kh, { w: entry.w, c: others.get(entry.kh)?.c ?? "", at: entry.at });
  others.delete(a.kh);
  return [...others.values()].some((o) => !(a.signed && o.w === a.w) && o.c !== who);
}

/** Recounts these applicants, once each. A friend's score can change what their referrer earns. */
const placeAll = (names: (string | undefined)[]) => Promise.all([...new Set(names.flatMap((n) => (n ? [n.toLowerCase()] : [])))].map(place));

/** Takes the main wallet for this applicant. If someone who never signed for it has it, a signature takes it over: they lose
    the wallet and its points, and are returned so their place on the board can be recounted. */
async function claim(a: App, h: string): Promise<{ from?: string } | { error: string }> {
  const k = K.wallet(a.w);
  if (await take(k, h)) return {};
  if (!a.signed) return { error: "Another application already uses that wallet. If it's yours, verify it. If not, use a different one." };
  const from = await kv<string | null>("GET", k), raw = from ? await kv<string | null>("HGET", K.apps, from) : null, o = raw ? (JSON.parse(raw) as App) : null;
  if (o && o.w === a.w) {
    if (o.signed) return { error: "That wallet already applied with another X account. Use a different wallet." };
    await kv("HSET", K.apps, from!, JSON.stringify(rescore({ ...o, w: "", ink: null, hold: [] })));
  }
  await kv("SET", k, h);
  return { from: o ? from! : undefined };
}

/** Puts a verified application on the list. Each main wallet and each boost wallet can only be on one application. */
export async function commit(a: App): Promise<{ first: boolean } | { error: string }> {
  const h = a.h.toLowerCase();
  const got = await claim(a, h);
  if ("error" in got) return got;
  for (const b of BOOSTS) {
    const x = a.boosts[b.key];
    if (x?.s === "ok" && !(await take(K.boost(x.w), h))) x.s = "used";
  }
  rescore(a);
  const raw = await kv<string | null>("HGET", K.apps, h), old = raw ? (JSON.parse(raw) as App) : null;
  if (old) {
    a.at = old.at;
    if (old.w && old.w !== a.w) await release(K.wallet(old.w), h);
    const keep = new Set(BOOSTS.flatMap((b) => (a.boosts[b.key]?.s === "ok" ? [K.boost(a.boosts[b.key]!.w)] : [])));
    for (const b of BOOSTS) { const x = old.boosts[b.key]; if (x?.s === "ok" && !keep.has(K.boost(x.w))) await release(K.boost(x.w), h); }
  }
  if (old?.ref && old.ref.toLowerCase() !== a.ref?.toLowerCase()) await kv("SREM", K.ref(old.ref), h);
  await kvMany([["HSET", K.apps, h, JSON.stringify(a)], ...(a.ref ? [["SADD", K.ref(a.ref), h]] : [])]);
  await placeAll([h, a.ref, old?.ref, got.from]);
  return { first: !old };
}
export async function withdraw(a: App) {
  const h = a.h.toLowerCase(), mine = (await kv<string[]>("HGETALL", K.claims(h))).filter((_, i) => i % 2 === 0);
  await kvMany([["DEL", K.claims(h)], ...mine.map((q): Cmd => ["HDEL", K.reviews, `${h}|${q}`]), ["HDEL", K.apps, h], ["ZREM", K.board, h], ["HDEL", K.scans(h), a.kh], ["DEL", K.card(h)], ...(a.ref ? [["SREM", K.ref(a.ref), h]] : [])]);
  if (a.w) await release(K.wallet(a.w), h);
  for (const b of BOOSTS) { const x = a.boosts[b.key]; if (x?.s === "ok") await release(K.boost(x.w), h); }
  await placeAll([a.ref]);
}

export type View = Pick<App, "h" | "name" | "avatar" | "x" | "ethos" | "signed" | "ink" | "hold" | "boosts" | "idea" | "post" | "parts" | "total"> & Required<Pick<App, "past" | "joke" | "story" | "notes">> & { /** "" unless someone else claims this X account too */ code: string; wallet: string; in: boolean; /** another application already uses this wallet */ taken: boolean; /** leaderboard points, once the application is in */ standing: Standing | null; rank: number | null; of: number | null; tag: string; ref: string; /** people with a locked spot who named this applicant */ invited: number };
/** What the applicant sees about their own application. Only ever sent to the browser that holds its key. */
export async function view(a: App, isIn: boolean, who: string): Promise<View> {
  const st = isIn ? await place(a.h) : null;
  const [r, n, inv] = isIn ? ((await kvMany([["ZREVRANK", K.board, a.h.toLowerCase()], ["ZCARD", K.board], ["SCARD", K.ref(a.h)]])) as (number | null)[]) : [null, null, 0];
  const code = !isIn && (await contested(a, who)) ? a.code : "";
  const owner = !isIn && a.w ? await kv<string | null>("GET", K.wallet(a.w)) : null;
  const { h, name, avatar, x, ethos: e, signed, ink: i, hold, boosts, idea, post, parts, total } = a;
  return { h, name, avatar, code, x, ethos: e, signed, ink: i, hold, boosts, idea, post, parts, total, wallet: a.w, in: isIn, taken: !!owner && owner !== a.h.toLowerCase(), standing: st, rank: r == null ? null : Number(r) + 1, of: n == null ? null : Number(n), tag: X_TAG, past: a.past ?? [], joke: a.joke ?? "", story: a.story ?? "", notes: a.notes ?? "", ref: a.ref ?? "", invited: Number(inv ?? 0) };
}
