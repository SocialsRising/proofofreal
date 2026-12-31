import "server-only";
/* The leaderboard: works out each applicant's points and keeps the sorted board up to date. */
import { inBonus } from "./config";
import { FIXED, FRIEND_SCORE, standing, type Board, type Claim, type Quest, type Review, type Standing } from "./quest";
import { K, boardScore, kv, kvMany, type App, type Cmd } from "./store";

const pairs = <T,>(flat: string[] | null) => { const m = new Map<string, T>(); for (let i = 0; i < (flat?.length ?? 0); i += 2) m.set(flat![i], JSON.parse(flat![i + 1]) as T); return m; };
const counts = (friend: App, h: string) => friend.ref?.toLowerCase() === h && friend.total >= FRIEND_SCORE;
/** Goes by when the friend's application came in, so points people already have never change. */
const double = (friend: App) => inBonus(friend.joined ?? friend.at);

/** Every quest, newest first, including ended ones. */
export async function quests(): Promise<Quest[]> {
  return [...pairs<Quest>(await kv<string[]>("HGETALL", K.quests)).values(), ...FIXED].sort((a, b) => b.at - a.at);
}
/** Recounts one applicant and moves them on the board. Null if they haven't applied. */
export async function place(handle: string): Promise<Standing | null> {
  const h = handle.toLowerCase();
  const [raw, mine, named] = (await kvMany([["HGET", K.apps, h], ["HGETALL", K.claims(h)], ["SMEMBERS", K.ref(h)]])) as [string | null, string[], string[]];
  if (!raw) { await kv("ZREM", K.board, h); return null; }
  const a = JSON.parse(raw) as App, friends = named.length ? (await kv<(string | null)[]>("HMGET", K.apps, ...named)).flatMap((f) => (f ? [JSON.parse(f) as App] : [])).filter((f) => counts(f, h)) : [];
  const s = standing(a.total, Object.fromEntries(pairs<Claim>(mine)), friends.length, friends.filter(double).length);
  await kv("ZADD", K.board, boardScore(s.total, Math.floor(a.at / 1000)), h);
  return s;
}
/** Everyone's points from scratch, for the team page and exports. Also repairs the board. */
export async function recount(): Promise<{ apps: Map<string, App>; at: Map<string, Standing> }> {
  const apps = pairs<App>(await kv<string[]>("HGETALL", K.apps)), names = [...apps.keys()], at = new Map<string, Standing>();
  if (!names.length) return { apps, at };
  const mine = (await kvMany(names.map((h): Cmd => ["HGETALL", K.claims(h)]))) as string[][];
  const friends = new Map<string, App[]>();
  for (const a of apps.values()) if (a.ref && a.total >= FRIEND_SCORE) friends.set(a.ref.toLowerCase(), [...(friends.get(a.ref.toLowerCase()) ?? []), a]);
  names.forEach((h, i) => { const f = friends.get(h) ?? []; at.set(h, standing(apps.get(h)!.total, Object.fromEntries(pairs<Claim>(mine[i])), f.length, f.filter(double).length)); });
  await kvMany(names.map((h): Cmd => ["ZADD", K.board, boardScore(at.get(h)!.total, Math.floor(apps.get(h)!.at / 1000)), h]));
  return { apps, at };
}
/** When a points rule changes, everyone gets recounted once, the first time the board is read. Give a new rule a new name. */
const RULES = "inkb:rules:friends40";
let settled = false;
async function recountOnce() {
  if (settled) return;
  if ((await kv<string | null>("SET", RULES, "1", "NX")) === "OK") try { await recount(); } catch (e) { await kv("DEL", RULES); throw e; }
  settled = true;
}
/** What anyone can see: open quests, and the top applicants by X name, picture and points. No wallets, no answers. */
export async function board(size = 50): Promise<Board> {
  await recountOnce();
  const [flat, of] = (await kvMany([["ZREVRANGE", K.board, 0, size - 1, "WITHSCORES"], ["ZCARD", K.board]])) as [string[], number];
  const names = flat.filter((_, i) => i % 2 === 0);
  const [list, raw] = await Promise.all([quests(), names.length ? kv<(string | null)[]>("HMGET", K.apps, ...names) : []]);
  const now = Date.now();
  return { of: Number(of), quests: list.filter((q) => q.ends > now), top: names.flatMap((_, i) => { const a = raw[i] ? (JSON.parse(raw[i]!) as App) : null; return a ? [{ h: a.h, avatar: a.avatar, pts: Math.floor(Number(flat[i * 2 + 1])) }] : []; }) };
}
export async function reviews(): Promise<Review[]> {
  return [...pairs<Review>(await kv<string[]>("HGETALL", K.reviews)).values()].sort((a, b) => a.at - b.at);
}
