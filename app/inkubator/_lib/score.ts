/* The Crack Pass score: 100 points, plus up to 15 boost points. Pure functions, shared by the API, the page and tests.
   Each part explains itself, so an applicant can see exactly where their points came from. */

/** null means we couldn't read it yet, never zero. */
export type XStats = { created: number | null; followers: number | null; posts: number | null };
export type InkStats = { txs: number; /** oldest check (in days ago) at which the wallet already had activity */ since: 0 | 30 | 90 | 180 | 365 };
export type Holding = { key: string; name: string; max: number; usd: number | null; nfts: number; has: boolean };
export type BoostKey = "fomo" | "opensea" | "pump";
export const BOOSTS: { key: BoostKey; name: string; chain: "evm" | "solana" | "any" }[] = [
  { key: "fomo", name: "Fomo", chain: "any" },
  { key: "opensea", name: "OpenSea", chain: "evm" },
  { key: "pump", name: "Pump.fun", chain: "solana" },
];
export const BOOST_EACH = 5;
export const MAX = { x: 25, ethos: 20, ink: 20, hold: 25, post: 10 } as const;
export const MAX_BASE = 100;
export const MAX_BOOST = BOOSTS.length * BOOST_EACH;

const clamp = (v: number, a: number, b: number) => Math.max(a, Math.min(b, v));
const r1 = (v: number) => Math.round(v * 10) / 10;
/** 0 at `lo`, 1 at `hi`, on a log scale: the first few count most and whales don't run away with it. */
const logUp = (v: number, lo: number, hi: number) => clamp(Math.log10(Math.max(v, 1) / lo) / Math.log10(hi / lo), 0, 1);

/** Age 10 (full at 3 years), followers 10 (50 to 10,000), posts 5 (100 to 5,000). When only the post count is missing,
    the other two share its points, so nobody loses out because a lookup left it out. */
export function xScore(x: XStats | null, now = Date.now()) {
  if (!x) return 0;
  const years = x.created ? (now - x.created) / (365.25 * 86_400_000) : 0;
  const age = 10 * clamp(years / 3, 0, 1);
  if (x.followers == null) return r1(age);
  const seen = 10 * logUp(x.followers, 50, 10_000);
  return r1(x.posts == null ? ((age + seen) * MAX.x) / 20 : age + seen + 5 * logUp(x.posts, 100, 5_000));
}
/** Ethos scores run 0 to 2,800: 1,200 is neutral, 2,000 is exemplary. */
export function ethosScore(score: number | null) {
  return score == null ? 0 : r1(MAX.ethos * clamp((score - 1000) / 1000, 0, 1));
}
/** Transactions 12 (full at 300), history 8 (full at a year). */
export function inkScore(i: InkStats | null) {
  if (!i || i.txs < 1) return 0;
  const age = { 0: 0, 30: 2, 90: 4, 180: 6, 365: 8 }[i.since];
  return r1(clamp(1 + 11 * logUp(i.txs, 1, 300), 0, 12) + age);
}
/** An NFT, or $100 of the token, is the full amount. Any smaller amount worth $10 or more is half. */
export function holdingScore(h: Pick<Holding, "max" | "usd" | "nfts" | "has">) {
  if (h.nfts > 0) return h.max;
  if (!h.has) return 0;
  if (h.usd == null) return h.max / 2; // price unavailable: they do hold it, so give half
  return h.usd >= 100 ? h.max : h.usd >= 10 ? h.max / 2 : 0;
}
export const holdScore = (hs: Holding[]) => r1(hs.reduce((a, h) => a + holdingScore(h), 0));

export type Parts = { x: number; ethos: number; ink: number; hold: number; post: number; boost: number };
export type BoostState = "ok" | "empty" | "used" | "unchecked";
export function tally(a: { x: XStats | null; ethos: number | null; ink: InkStats | null; hold: Holding[]; posted: boolean; boosts: Partial<Record<BoostKey, BoostState>> }, now = Date.now()): { parts: Parts; total: number } {
  const parts: Parts = {
    x: xScore(a.x, now), ethos: ethosScore(a.ethos), ink: inkScore(a.ink), hold: holdScore(a.hold), post: a.posted ? MAX.post : 0,
    boost: BOOSTS.filter((b) => a.boosts[b.key] === "ok").length * BOOST_EACH,
  };
  return { parts, total: Math.round(Object.values(parts).reduce((s, v) => s + v, 0)) };
}

export const STAGES = [
  { min: 0, name: "Fresh egg" },
  { min: 25, name: "First crack" },
  { min: 45, name: "Cracking" },
  { min: 65, name: "Hatching" },
  { min: 85, name: "Hatched" },
];
export const stage = (score: number) => [...STAGES].reverse().find((s) => score >= s.min) ?? STAGES[0];
