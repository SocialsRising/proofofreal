import "server-only";
/* One Crack Pass application: build it from public data, save it, and shape what its owner gets to see. */
import { randomBytes } from "node:crypto";
import type { Address } from "viem";
import { X_TAG } from "./config";
import { holdings, ink, inkStats, usedWallet } from "./ink";
import { MESSAGE_MINUTES, walletMessage } from "./message";
import { BOOSTS, tally, type BoostKey, type BoostState } from "./score";
import { K, PENDING_TTL, boardScore, kv, kvMany, release, sha, take, type App } from "./store";
import { ethos, profile, type Profile } from "./x";

const ABC = "ABCDEFGHJKMNPQRSTUVWXYZ23456789";
export const newKey = () => randomBytes(24).toString("hex");
const newCode = () => `CRACK-${Array.from(randomBytes(6), (b) => ABC[b % ABC.length]).join("")}`;

/** The saved application for this browser's key: waiting for its post, already in, or neither. */
export async function load(key: string, handle: string): Promise<{ app: App; in: boolean } | null> {
  const [p, e] = (await kvMany([["GET", K.pending(key)], ["HGET", K.apps, handle.toLowerCase()]])) as (string | null)[];
  const entry = e ? (JSON.parse(e) as App) : null;
  if (entry && entry.kh === sha(key)) return { app: entry, in: true };
  const pend = p ? (JSON.parse(p) as App) : null;
  return pend && pend.h.toLowerCase() === handle.toLowerCase() ? { app: pend, in: false } : null;
}

export async function signedBy(handle: string, wallet: Address, sig: string, issued: string) {
  const t = Date.parse(issued);
  if (!Number.isFinite(t) || Math.abs(Date.now() - t) > MESSAGE_MINUTES * 60_000 || !/^0x[0-9a-fA-F]{130,8000}$/.test(sig)) return false;
  return ink.verifyMessage({ address: wallet, message: walletMessage(handle, wallet, issued), signature: sig as `0x${string}` }).catch(() => false);
}

const boostList = (a: Pick<App, "boosts">) => Object.fromEntries(BOOSTS.map((b) => [b.key, a.boosts[b.key]?.s])) as Partial<Record<BoostKey, BoostState>>;
export function rescore(a: App) {
  // A wallet only counts once it's signed for, so nobody can apply with a stranger's bags.
  const t = tally({ x: a.x, ethos: a.ethos, ink: a.signed ? a.ink : null, hold: a.signed ? a.hold : [], posted: !!a.post, boosts: boostList(a) });
  a.parts = t.parts; a.total = t.total;
  return a;
}

export type Input = { handle: string; wallet: string; signed: boolean; boosts: Partial<Record<BoostKey, string>>; idea: string; ref: string };
/** Looks everything up and returns the application, or the reason it can't. */
export async function build(i: Input, prev: App | null, key: string): Promise<{ app: App } | { error: string; status: number }> {
  const me = i.handle.toLowerCase(), w = i.wallet.toLowerCase() as Address | "";
  const seen = new Set<string>();
  const boosts = BOOSTS.flatMap((b) => (i.boosts[b.key] ? [[b.key, i.boosts[b.key]!] as const] : []));
  const [p, eth, stats, hold, checked] = await Promise.all([
    profile(i.handle),
    ethos(i.handle).catch(() => undefined),
    w ? inkStats(w).catch(() => null) : null,
    w ? holdings(w).catch(() => null) : [],
    Promise.all(boosts.map(async ([k, a]): Promise<[BoostKey, { w: string; s: BoostState }]> => {
      const id = a.startsWith("0x") ? a.toLowerCase() : a;
      if (seen.has(id)) return [k, { w: a, s: "used" }];
      seen.add(id);
      const [asBoost, asMain] = (await kvMany([["GET", K.boost(a)], ["GET", K.wallet(a)]])) as (string | null)[];
      if ((asBoost && asBoost !== me) || (asMain && asMain !== me)) return [k, { w: a, s: "used" }];
      return [k, { w: a, s: await usedWallet(a) }];
    })),
  ]);
  if (w && (!stats || !hold)) return { error: "Ink didn't answer in time. Try again in a minute.", status: 503 };
  const now = Date.now();
  return { app: rescore({
    h: p?.handle ?? eth?.handle ?? prev?.h ?? i.handle, name: p?.name || eth?.name || prev?.name || "", avatar: p?.avatar || eth?.avatar || prev?.avatar || "", code: prev?.code ?? newCode(), at: prev?.at ?? now, upd: now, kh: sha(key),
    // Newest reading first, then what we already had. Ethos knows when an account was made even if X lookups don't.
    x: { created: p?.x.created ?? prev?.x.created ?? eth?.created ?? null, followers: p?.x.followers ?? prev?.x.followers ?? null, posts: p?.x.posts ?? prev?.x.posts ?? null },
    ethos: eth === undefined ? prev?.ethos ?? null : eth?.score ?? null, w, signed: !!w && i.signed, ink: stats, hold: hold ?? [], boosts: Object.fromEntries(checked), idea: i.idea, ref: i.ref, post: prev?.post ?? "",
    parts: { x: 0, ethos: 0, ink: 0, hold: 0, post: 0, boost: 0 }, total: 0,
  }) };
}

/** Fills in what the profile lookup missed, using the author details that come with their own post. */
export function learn(a: App, who: Profile | null) {
  if (!who || who.handle.toLowerCase() !== a.h.toLowerCase()) return;
  a.h = who.handle; a.name ||= who.name; a.avatar ||= who.avatar;
  a.x = { created: who.x.created ?? a.x.created, followers: who.x.followers ?? a.x.followers, posts: who.x.posts ?? a.x.posts };
}

export const savePending = (key: string, a: App) => kv("SET", K.pending(key), JSON.stringify(a), "EX", PENDING_TTL);

/** Puts a verified application on the list. Each signed wallet and each boost wallet can only be on one application. */
export async function commit(a: App): Promise<{ first: boolean } | { error: string }> {
  const h = a.h.toLowerCase();
  if (a.signed && !(await take(K.wallet(a.w), h))) return { error: "That wallet already applied with another X account. Use a different wallet." };
  for (const b of BOOSTS) {
    const x = a.boosts[b.key];
    if (x?.s === "ok" && !(await take(K.boost(x.w), h))) x.s = "used";
  }
  rescore(a);
  const raw = await kv<string | null>("HGET", K.apps, h), old = raw ? (JSON.parse(raw) as App) : null;
  if (old) {
    a.at = old.at;
    if (old.signed && !(a.signed && old.w === a.w)) await release(K.wallet(old.w), h);
    const keep = new Set(BOOSTS.flatMap((b) => (a.boosts[b.key]?.s === "ok" ? [K.boost(a.boosts[b.key]!.w)] : [])));
    for (const b of BOOSTS) { const x = old.boosts[b.key]; if (x?.s === "ok" && !keep.has(K.boost(x.w))) await release(K.boost(x.w), h); }
  }
  if (old?.ref && old.ref.toLowerCase() !== a.ref?.toLowerCase()) await kv("SREM", K.ref(old.ref), h);
  await kvMany([["HSET", K.apps, h, JSON.stringify(a)], ["ZADD", K.board, boardScore(a.total, Math.floor(a.at / 1000)), h], ...(a.ref ? [["SADD", K.ref(a.ref), h]] : [])]);
  return { first: !old };
}
export async function withdraw(a: App) {
  const h = a.h.toLowerCase();
  await kvMany([["HDEL", K.apps, h], ["ZREM", K.board, h], ...(a.ref ? [["SREM", K.ref(a.ref), h]] : [])]);
  if (a.signed) await release(K.wallet(a.w), h);
  for (const b of BOOSTS) { const x = a.boosts[b.key]; if (x?.s === "ok") await release(K.boost(x.w), h); }
}

export type View = Pick<App, "h" | "name" | "avatar" | "code" | "x" | "ethos" | "signed" | "ink" | "hold" | "boosts" | "idea" | "post" | "parts" | "total"> & { wallet: string; in: boolean; /** points waiting for a signature */ waiting: number; rank: number | null; of: number | null; tag: string; ref: string; /** people with a locked spot who named this applicant */ invited: number };
/** What the applicant sees about their own application. Only ever sent to the browser that holds its key. */
export async function view(a: App, isIn: boolean): Promise<View> {
  const [r, n, inv] = isIn ? ((await kvMany([["ZREVRANK", K.board, a.h.toLowerCase()], ["ZCARD", K.board], ["SCARD", K.ref(a.h)]])) as (number | null)[]) : [null, null, 0];
  const all = a.w && !a.signed ? tally({ x: null, ethos: null, ink: a.ink, hold: a.hold, posted: false, boosts: {} }).total : 0;
  const { h, name, avatar, code, x, ethos: e, signed, ink: i, hold, boosts, idea, post, parts, total } = a;
  return { h, name, avatar, code, x, ethos: e, signed, ink: i, hold, boosts, idea, post, parts, total, wallet: a.w, in: isIn, waiting: all, rank: r == null ? null : Number(r) + 1, of: n == null ? null : Number(n), tag: X_TAG, ref: a.ref ?? "", invited: Number(inv ?? 0) };
}
