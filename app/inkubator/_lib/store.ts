import "server-only";
/* Crack Card applications and Inkubator launches, kept in the shared Upstash store. Every key starts with "inkb:".

   inkb:p:<key hash>     an application waiting for its post, kept 5 days
   inkb:app              hash handle → application (private: only the owner export reads it)
   inkb:lb               sorted set handle → leaderboard points, earlier applications win ties
   inkb:quests           hash quest id → quest added by the team
   inkb:qc:<handle>      hash quest id → what this applicant handed in and earned
   inkb:qr               hash handle|quest id → post waiting for the team's review
   inkb:w:<wallet>       the handle that applied with this main wallet (one wallet, one application)
   inkb:bw:<wallet>      the handle that claimed this boost wallet
   inkb:ref:<handle>     set of applicants with a locked spot who named this handle as their referrer
   inkb:was:<hash>       when a withdrawn application first came in, kept 14 days, so leaving and coming back isn't a new one
   inkb:hs:<handle>      hash of recent scans of this handle, kept 5 days: spots two people claiming one account
   inkb:card:<handle>    the public card someone chose to share: handle, picture, score and title. Kept 30 days
   inkb:pid:<post id>    the handle that used this post
   inkb:logo:<id>        a coin logo, kept 2 days until its launch is recorded, then for good
   inkb:coins            sorted set token → launch time
   inkb:coin             hash token → launch record
   inkb:rl:<...>         rate limits, 10 minutes */
import { createHash } from "node:crypto";
import type { Boost, BoostKey, Holding, InkStats, Parts, XStats } from "./score";
import type { Color } from "./cracks";
import type { Split } from "./fees";

const URL_ = process.env.KV_REST_API_URL ?? process.env.UPSTASH_REDIS_REST_URL ?? "";
const TOKEN = process.env.KV_REST_API_TOKEN ?? process.env.UPSTASH_REDIS_REST_TOKEN ?? "";
export const storeOn = () => !!(URL_ && TOKEN);

export type Cmd = (string | number)[];
async function call(path: string, body: unknown) {
  const r = await fetch(`${URL_.replace(/\/$/, "")}${path}`, { method: "POST", headers: { Authorization: `Bearer ${TOKEN}` }, body: JSON.stringify(body), signal: AbortSignal.timeout(8000), cache: "no-store" });
  if (!r.ok) throw new Error(`Store ${r.status}`);
  return r.json();
}
export async function kv<T = unknown>(...cmd: Cmd): Promise<T> {
  const out = (await call("", cmd)) as { result: T; error?: string };
  if (out.error) throw new Error("Store command failed");
  return out.result;
}
export async function kvMany(cmds: Cmd[]): Promise<unknown[]> {
  const out = (await call("/pipeline", cmds)) as { result: unknown; error?: string }[];
  if (out.some((x) => x.error)) throw new Error("Store command failed");
  return out.map((x) => x.result);
}

export const sha = (s: string) => createHash("sha256").update(s).digest("hex");
export const K = {
  pending: (key: string) => `inkb:p:${sha(key).slice(0, 40)}`,
  apps: "inkb:app",
  board: "inkb:lb",
  quests: "inkb:quests",
  reviews: "inkb:qr",
  claims: (h: string) => `inkb:qc:${h.toLowerCase()}`,
  wallet: (w: string) => `inkb:w:${w.toLowerCase()}`,
  boost: (w: string) => `inkb:bw:${/^0x/i.test(w) ? w.toLowerCase() : w}`,
  ref: (h: string) => `inkb:ref:${h.toLowerCase()}`,
  was: (h: string) => `inkb:was:${sha(h.toLowerCase()).slice(0, 40)}`,
  scans: (h: string) => `inkb:hs:${h.toLowerCase()}`,
  card: (h: string) => `inkb:card:${h.toLowerCase()}`,
  post: (id: string) => `inkb:pid:${id}`,
  logo: (id: string) => `inkb:logo:${id}`,
  coins: "inkb:coins",
  coin: "inkb:coin",
};
export const PENDING_TTL = 5 * 86_400;
export const WAS_TTL = 14 * 86_400;
export const SHARED_TTL = 30 * 86_400;
export const LOGO_TTL = 2 * 86_400;

/** Everything we keep about one applicant. */
export type App = {
  h: string; name: string; avatar: string; code: string; at: number; upd: number; /** when the application came in. Missing on ones from before December 31, 2026 */ joined?: number;
  /** sha256 of the key kept in the applicant's browser, which lets them update their application */
  kh: string;
  x: XStats; ethos: number | null;
  w: string; signed: boolean; ink: InkStats | null; hold: Holding[];
  boosts: Partial<Record<BoostKey, Boost>>;
  post: string;
  /** X username of whoever referred them, "" if none. Missing on applications from before we asked. */
  ref?: string;
  parts: Parts; total: number;
};
/** What a shared card shows, and nothing else. */
export type Shared = { h: string; avatar: string; score: number; title: string; /** year they joined X */ since: number | null; /** missing on cards shared before colours */ color?: Color };
export type Coin = { token: string; name: string; symbol: string; logo: string; creator: string; at: number; split: Split; other: number; /** X username the creator said referred them */ ref?: string };

/** Earlier applications rank above later ones with the same score. */
export const boardScore = (score: number, at: number) => score + (4_000_000_000 - at) / 1e11;

/** Frees a lock only if this handle holds it. */
export async function release(key: string, h: string) {
  if ((await kv<string | null>("GET", key)) === h) await kv("DEL", key);
}
/** Takes a lock for this handle. True if it's ours, false if someone else has it. */
export async function take(key: string, h: string) {
  if ((await kv<string | null>("SET", key, h, "NX")) === "OK") return true;
  return (await kv<string | null>("GET", key)) === h;
}

/** Adds one step to the daily funnel report (the same counters socialsengine.io keeps). Never throws. */
export async function count(step: string) {
  try {
    const k = `fn:inkubator:${new Date(Date.now() - 6 * 3_600_000).toISOString().slice(0, 10)}`;
    await kvMany([["HINCRBY", k, step, 1], ["EXPIRE", k, 120 * 86_400]]);
  } catch {}
}
