/* Montra Maxi Test: scoring rules, tiers and share copy. Pure and shared by the page, the score API and the card image. */

export const SITE = "https://proofofreal.app";
export const PATH = "/montramaxi";
export const MONTRA = "0x063f7cc5339f92a5fd7baf3d22233044fda1f327" as const;
export const EARLY = "0x2a67aee95a8e28307d720685cf3e8b0ab10284a5" as const;
export const MOAN = "0x658fd7faa4cfcfd73b01bd53f5533873553bdc66" as const;
/** Posts from before the test went live don't count for the board (Dec 4 2026 00:00 UTC). */
export const EVENT_START = 1796342400;
export const montraLink = (t: string) => `https://montramarkets.xyz/token/${t}`;

/** Boost sizes in decibels. */
export const DB = { small: 8, medium: 15, large: 25 } as const;
export const BASE_DB = 30; // everyone moans a little
export const VIBE_MAX = 5; // a fixed per-handle "vibe check", so scores aren't all identical
export const BAGS_CAP = 30; // the other top-15 bags add up to this much

/** 0 none · 1 small · 2 medium · 3 large */
export type Level = 0 | 1 | 2 | 3;
export const levelDb = (l: Level) => [0, DB.small, DB.medium, DB.large][l];

export const xLevel = (followers: number): Level => (followers >= 20_000 ? 3 : followers >= 10_000 ? 2 : followers >= 1_000 ? 1 : 0);
export const montraLevel = (amount: number): Level => (amount >= 10_000 ? 3 : amount >= 1_000 ? 2 : 0);
export const earlyLevel = (amount: number): Level => (amount >= 10_000_000 ? 3 : amount >= 1_000_000 ? 2 : 0);
export const moanLevel = (amount: number): Level => (amount >= 10_000_000 ? 3 : amount >= 1_000_000 ? 2 : amount >= 100_000 ? 1 : 0);
export const bagLevel = (amount: number): Level => (amount >= 100_000 ? 2 : amount >= 10_000 ? 1 : 0);

/** The follower ranges, for the manual fallback when X can't be read. */
export const FOLLOWER_RANGES = ["Under 1K", "1K–10K", "10K–20K", "20K+"] as const;

export function vibe(handle: string) {
  let h = 2166136261;
  for (const c of handle.toLowerCase()) { h ^= c.charCodeAt(0); h = Math.imul(h, 16777619); }
  return (h >>> 0) % (VIBE_MAX + 1);
}

export type Part = { key: "base" | "vibe" | "x" | "montra" | "early" | "bags" | "moan"; label: string; db: number };
export type Bag = { symbol: string; address: string; amount: number; db: number };

export function score(input: { handle: string; x: Level; montra: Level; early: Level; moan: Level; bags: Bag[]; followers: number | null; montraAmt: number; earlyAmt: number; moanAmt: number }) {
  const bagsDb = Math.min(BAGS_CAP, input.bags.reduce((s, b) => s + b.db, 0));
  const parts: Part[] = [
    { key: "base", label: "Everyone moans a little", db: BASE_DB },
    { key: "vibe", label: "Vibe check", db: vibe(input.handle) },
    { key: "x", label: input.followers != null ? `X reach · ${compact(input.followers)} followers` : "X reach", db: levelDb(input.x) },
    { key: "montra", label: `$MONTRA bag · ${compact(input.montraAmt)}`, db: levelDb(input.montra) },
    { key: "early", label: `$EARLY bag · ${compact(input.earlyAmt)}`, db: levelDb(input.early) },
    { key: "bags", label: input.bags.length ? `Top Montra bags · ${input.bags.map((b) => `$${b.symbol}`).slice(0, 4).join(" ")}${input.bags.length > 4 ? ` +${input.bags.length - 4}` : ""}` : "Top Montra bags", db: bagsDb },
    // Last, so share links made before $MOAN counted still line up (the card reads p[] by position).
    { key: "moan", label: `$MOAN bag · ${compact(input.moanAmt)}`, db: levelDb(input.moan) },
  ];
  return { parts, total: parts.reduce((s, p) => s + p.db, 0) };
}

export type TierKey = "asmr" | "soft" | "fulltime" | "elite" | "addict";
export type Tier = { key: TierKey; min: number; name: string; emoji: string; line: string; like: string; color: string };
/** Highest first. */
export const TIERS: Tier[] = [
  { key: "addict", min: 110, name: "Moaner Addict", emoji: "🚨", line: "Louder than a jet engine. Seek help (do not sell).", like: "a jet engine", color: "#FF3B5C" },
  { key: "elite", min: 90, name: "Elite Moaner", emoji: "👑", line: "The whole timeline hears you. Elysium felt that one.", like: "a rock concert", color: "#FFB020" },
  { key: "fulltime", min: 70, name: "Full Time Moaner", emoji: "💼", line: "MONTRA is your 9-to-5. You moan on schedule.", like: "a vacuum cleaner", color: "#FF5FCB" },
  { key: "soft", min: 50, name: "Soft Moaner", emoji: "😮‍💨", line: "A gentle, respectable moan. The bags are warming up.", like: "a quiet office", color: "#A78BFA" },
  { key: "asmr", min: 0, name: "ASMR Moaner", emoji: "🎧", line: "You moan for MONTRA in a whisper. Even your wallet can't hear you.", like: "a library whisper", color: "#7DD3FC" },
];
export const tierFor = (db: number) => TIERS.find((t) => db >= t.min) ?? TIERS[TIERS.length - 1];
export const tierByKey = (k: string) => TIERS.find((t) => t.key === k);
export const nextTier = (db: number) => [...TIERS].reverse().find((t) => t.min > db) ?? null;

export function compact(n: number) {
  if (!Number.isFinite(n) || n <= 0) return "0";
  return new Intl.NumberFormat("en", { notation: "compact", maximumFractionDigits: 1 }).format(n);
}

/** The post: 4 short lines, double spaced, link last so X shows the person's card. */
export function shareText(r: { s: number; t: TierKey }, url: string) {
  const t = tierByKey(r.t) ?? tierFor(r.s);
  return [
    `🔊 I moan at ${r.s} dB for $MONTRA`,
    `The Montra Maxi Test says I'm ${/^[AEIOU]/.test(t.name) ? "an" : "a"} ${t.name} ${t.emoji}`,
    "$MOAN @mememaxxers how loud do YOU moan?",
    `Moan with me 👇\n${url}`,
  ].join("\n\n");
}

/** Normalizes @handle, x.com/handle or twitter.com/handle. */
export function cleanHandle(raw: string) {
  const s = raw.trim().replace(/^https?:\/\/(www\.|mobile\.)?(x|twitter)\.com\//i, "").replace(/^@/, "").split(/[/?#\s]/)[0];
  return /^[A-Za-z0-9_]{1,15}$/.test(s) ? s : null;
}

/** What goes in a signed share link (no wallet address). */
export type Result = {
  v: 1;
  h: string; // handle
  n: string; // display name
  a: string; // avatar path under pbs.twimg.com/profile_images/, or ""
  s: number; // score in dB
  t: TierKey;
  p: number[]; // dB per part: base, vibe, x, montra, early, bags, moan (older links have no moan)
  ts: number;
};
