/* Montra Maxi Test: scoring rules, tiers and share copy. Pure and shared by the page, the score API and the card image. */

export const SITE = "https://proofofreal.app";
export const PATH = "/montramaxi";
export const MONTRA = "0x063f7cc5339f92a5fd7baf3d22233044fda1f327" as const;
export const EARLY = "0x2a67aee95a8e28307d720685cf3e8b0ab10284a5" as const;
export const MOAN = "0x658fd7faa4cfcfd73b01bd53f5533873553bdc66" as const;
/** Posts from before the test went live don't count for the board (Dec 4 2026 00:00 UTC). */
export const EVENT_START = 1796342400;
export const montraLink = (t: string) => `https://montramarkets.xyz/token/${t}`;

/** X followers and other bags: small / medium / large boosts in dB. */
export const DB = { small: 8, medium: 15, large: 25 } as const;
/** $MONTRA, $EARLY and $MOAN holders get much bigger boosts, so holders can flex their way to the top. */
export const HOLD = { small: 12, medium: 25, large: 50 } as const;
export const TRINITY_DB = 25; // holding all three
export const BASE_DB = 30; // everyone moans a little
export const VIBE_MAX = 5; // a fixed per-handle "vibe check", so scores aren't all identical
export const BAGS_CAP = 30; // the other top-15 bags add up to this much
/** The most a wallet can add: three large holder boosts, the trinity and full bags. */
export const WALLET_MAX = HOLD.large * 3 + TRINITY_DB + BAGS_CAP;

/** The $MOAN airdrop weight for $EARLY holders: a bigger $EARLY bag, a bigger share. Lowest first. Shown on the
    result and written into the team's CSV; the team decides the actual drop. */
export const EARLY_DROP = [
  { min: 1_000_000, x: 1.5 },
  { min: 5_000_000, x: 2 },
  { min: 10_000_000, x: 3 },
  { min: 20_000_000, x: 4 },
  { min: 30_000_000, x: 5 },
] as const;
/** The airdrop weight for an $EARLY balance: 1× below 1M. */
export const earlyDrop = (amount: number) => [...EARLY_DROP].reverse().find((s) => amount >= s.min)?.x ?? 1;

/** 0 none · 1 small · 2 medium · 3 large */
export type Level = 0 | 1 | 2 | 3;
export const levelDb = (l: Level) => [0, DB.small, DB.medium, DB.large][l];
export const holdDb = (l: Level) => [0, HOLD.small, HOLD.medium, HOLD.large][l];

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

export type Part = { key: "base" | "vibe" | "x" | "montra" | "early" | "bags" | "moan" | "trinity"; label: string; db: number };
export type Bag = { symbol: string; address: string; amount: number; db: number };

export function score(input: { handle: string; x: Level; montra: Level; early: Level; moan: Level; bags: Bag[]; followers: number | null; montraAmt: number; earlyAmt: number; moanAmt: number }) {
  const bagsDb = Math.min(BAGS_CAP, input.bags.reduce((s, b) => s + b.db, 0));
  const trinity = input.montra > 0 && input.early > 0 && input.moan > 0;
  // Order matters: the card reads p[] by position, so new parts only ever go on the end.
  const parts: Part[] = [
    { key: "base", label: "Everyone moans a little", db: BASE_DB },
    { key: "vibe", label: "Vibe check", db: vibe(input.handle) },
    { key: "x", label: input.followers != null ? `X reach, ${compact(input.followers)} followers` : "X reach", db: levelDb(input.x) },
    { key: "montra", label: `$MONTRA bag, ${compact(input.montraAmt)}`, db: holdDb(input.montra) },
    { key: "early", label: `$EARLY bag, ${compact(input.earlyAmt)}`, db: holdDb(input.early) },
    { key: "bags", label: input.bags.length ? `Other Montra bags: ${input.bags.map((b) => `$${b.symbol}`).slice(0, 4).join(" ")}${input.bags.length > 4 ? ` +${input.bags.length - 4}` : ""}` : "Other Montra bags", db: bagsDb },
    { key: "moan", label: `$MOAN bag, ${compact(input.moanAmt)}`, db: holdDb(input.moan) },
    { key: "trinity", label: "Holy trinity: $MONTRA + $EARLY + $MOAN", db: trinity ? TRINITY_DB : 0 },
  ];
  return { parts, total: parts.reduce((s, p) => s + p.db, 0) };
}

export type TierKey = "asmr" | "soft" | "fulltime" | "elite" | "addict";
export type Tier = { key: TierKey; min: number; name: string; emoji: string; line: string; like: string; color: string };
/** Highest first. Colors run quiet blue → loud red, like a level meter, and read on the light dial. */
export const TIERS: Tier[] = [
  { key: "addict", min: 110, name: "Moaner Addict", emoji: "🚨", line: "Louder than a jet engine. Seek help (do not sell).", like: "a jet engine", color: "#E11D2E" },
  { key: "elite", min: 90, name: "Elite Moaner", emoji: "👑", line: "The whole timeline hears you. Elysium felt that one.", like: "a rock concert", color: "#F0661A" },
  { key: "fulltime", min: 70, name: "Full Time Moaner", emoji: "💼", line: "MONTRA is your 9-to-5. You moan on schedule.", like: "a vacuum cleaner", color: "#D99A00" },
  { key: "soft", min: 50, name: "Soft Moaner", emoji: "😮‍💨", line: "A gentle, respectable moan. The bags are warming up.", like: "a quiet office", color: "#7A4DD8" },
  { key: "asmr", min: 0, name: "ASMR Moaner", emoji: "🎧", line: "You moan for MONTRA in a whisper. Even your wallet can't hear you.", like: "a library whisper", color: "#2F7FD0" },
];
/** The moan cats in public/montramaxi: one per tier, the mascot, and extras that only show up during the scan. */
export const EXTRA_PICS = ["cyber", "nerd", "anime", "blonde"] as const;
export type Pic = TierKey | "mascot" | (typeof EXTRA_PICS)[number];
export const picUrl = (p: Pic) => `${PATH}/${p}.jpg`;

export const tierFor = (db: number) => TIERS.find((t) => db >= t.min) ?? TIERS[TIERS.length - 1];
export const tierByKey = (k: string) => TIERS.find((t) => t.key === k);
export const nextTier = (db: number) => [...TIERS].reverse().find((t) => t.min > db) ?? null;

/** A guess at the share of people louder than `db`, used to steady "top X%" until enough people have been measured. */
const PRIOR: [number, number][] = [[30, 0.95], [40, 0.75], [50, 0.5], [60, 0.35], [70, 0.25], [90, 0.12], [110, 0.06], [130, 0.03], [150, 0.01]];
export function priorLouder(db: number) {
  if (db <= PRIOR[0][0]) return PRIOR[0][1];
  for (let i = 1; i < PRIOR.length; i++) {
    const [x1, y1] = PRIOR[i], [x0, y0] = PRIOR[i - 1];
    if (db <= x1) return y0 + ((db - x0) / (x1 - x0)) * (y1 - y0);
  }
  return 0.005;
}
/** "Top X%": the real share of people louder than you, blended with the guess above as if 30 more people had taken it. */
export function topPercent(db: number, louder: number, total: number) {
  const k = 30, share = (louder + k * priorLouder(db)) / (total + k);
  return Math.min(100, Math.max(1, Math.ceil(share * 100)));
}

/** The dial reads 0–160 dB; louder pins the needle in the red. */
export const DIAL_MAX = 160;

export function compact(n: number) {
  if (!Number.isFinite(n) || n <= 0) return "0";
  return new Intl.NumberFormat("en", { notation: "compact", maximumFractionDigits: 1 }).format(n);
}

/** The post: short lines, double spaced, the plain test link last (the user's call: no per-person link). The
    person's own card goes in as an attached image. */
export function shareText(r: { s: number; t: TierKey; q?: number }) {
  const t = tierByKey(r.t) ?? tierFor(r.s);
  return [
    `Just found out I $MOAN at ${r.s} dB for $MONTRA${r.q ? ` (top ${r.q}%)` : ""} 😩`,
    `The Montra Maxi Test says I'm ${/^[AEIOU]/.test(t.name) ? "an" : "a"} ${t.name} ${t.emoji}`,
    "Show me how loud you moan @mememaxxers 🥵",
    `${SITE}${PATH}`,
  ].join("\n\n");
}

/** A friend challenge post. */
export function challengeText(r: { s: number }, friend: string, url: string) {
  return `@${friend} I $MOAN at ${r.s} dB for $MONTRA. Bet you can't out-moan me 😤\n\n${url}`;
}

/** Normalizes @handle, x.com/handle or twitter.com/handle. */
export function cleanHandle(raw: string) {
  const s = raw.trim().replace(/^https?:\/\/(www\.|mobile\.)?(x|twitter)\.com\//i, "").replace(/^@/, "").split(/[/?#\s]/)[0];
  return /^[A-Za-z0-9_]{1,15}$/.test(s) ? s : null;
}

export const shortWallet = (w: string) => `${w.slice(0, 6)}…${w.slice(-4)}`;

/** What goes in a signed share link (no wallet address). */
export type Result = {
  v: 1;
  h: string; // handle
  n: string; // display name
  a: string; // avatar path under pbs.twimg.com/profile_images/, or ""
  s: number; // score in dB
  t: TierKey;
  p: number[]; // dB per part: base, vibe, x, montra, early, bags, moan, trinity (older links have fewer)
  q?: number; // "top q%" of everyone tested, when the store is connected
  ts: number;
};
