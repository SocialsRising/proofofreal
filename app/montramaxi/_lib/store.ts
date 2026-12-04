import "server-only";
/* Montra Maxi board + airdrop list, kept in Upstash Redis over REST (the same KV_REST_API_* / UPSTASH_REDIS_REST_*
   env vars the Discord bot uses). With no store connected, every call returns null and the page hides the board.

   Keys:
     mx:tests          count of tests run
     mx:p:<handle>     the latest result + wallet + bag sizes, kept 3 days until the person posts (private)
     mx:e              hash handle → entry JSON (verified posters; the board shows their wallet)
     mx:lb             sorted set handle → dB (+ a tiny earlier-is-better tiebreak)
     mx:w:<wallet>     the handle that entered with this wallet (one wallet, one entry)
     mx:all            sorted set handle → latest dB of everyone tested (for "top X%")
     mx:s:<id>         short share link id → signed result, kept 30 days */
import type { Result } from "./maxi";

const URL_ = process.env.KV_REST_API_URL ?? process.env.UPSTASH_REDIS_REST_URL ?? "";
const TOKEN = process.env.KV_REST_API_TOKEN ?? process.env.UPSTASH_REDIS_REST_TOKEN ?? "";
export const storeOn = () => !!(URL_ && TOKEN);

type Cmd = (string | number)[];
export async function kv<T = unknown>(...cmd: Cmd): Promise<T | null> {
  if (!storeOn()) return null;
  const r = await fetch(URL_, { method: "POST", headers: { Authorization: `Bearer ${TOKEN}` }, body: JSON.stringify(cmd), signal: AbortSignal.timeout(5000), cache: "no-store" });
  if (!r.ok) throw new Error(`KV ${r.status}`);
  return ((await r.json()) as { result: T }).result;
}
export async function kvMany(cmds: Cmd[]): Promise<unknown[] | null> {
  if (!storeOn()) return null;
  const r = await fetch(`${URL_.replace(/\/$/, "")}/pipeline`, { method: "POST", headers: { Authorization: `Bearer ${TOKEN}` }, body: JSON.stringify(cmds), signal: AbortSignal.timeout(5000), cache: "no-store" });
  if (!r.ok) throw new Error(`KV ${r.status}`);
  return ((await r.json()) as { result: unknown }[]).map((x) => x.result);
}

export const K = {
  tests: "mx:tests",
  pending: (h: string) => `mx:p:${h.toLowerCase()}`,
  entries: "mx:e",
  board: "mx:lb",
  wallet: (w: string) => `mx:w:${w.toLowerCase()}`,
  all: "mx:all",
  short: (id: string) => `mx:s:${id}`,
};
export const PENDING_TTL = 3 * 86_400;
export const SHORT_TTL = 30 * 86_400;
export const SHORT_ID = /^[A-Za-z0-9]{7}$/;

/** Saved when someone takes the test, so their entry can't be edited between the test and the post. */
export type Pending = { r: Result; w: string; xs: boolean; montra: number; early: number; moan: number };
/** A verified poster. */
export type Entry = Pending & { post: string; at: number };

/** Earlier entries win ties: 113 entered first ranks above 113 entered later. */
export const boardScore = (s: number, at: number) => s + (2_000_000_000 - at) / 1e10;
