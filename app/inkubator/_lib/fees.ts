/* The fee split. Hookit takes a fixed 1% base fee on every trade (0.6% to the creator, 0.1% to HKT holders, 0.3% to
   Hookit). On top of that a launch can add its own fee and choose where it goes. All numbers are basis points: 10 = 0.1%.
   Pure functions, shared by the page, the launch code and the tests. */

export type Split = { you: number; holders: number; crack: number; blue: number };
export type Dest = keyof Split;
export const DESTS: Dest[] = ["you", "holders", "crack", "blue"];

export const BASE = { you: 60, hkt: 10, hookit: 30 } as const;
export const BASE_TOTAL = 100;
/** Our own cap: 5% in total. Hookit itself allows up to 10%. */
export const MAX_TOTAL = 500;
export const MAX_EXTRA = MAX_TOTAL - BASE_TOTAL;
export const STEP = 10;

export const extra = (s: Split) => s.you + s.holders + s.crack + s.blue;
export const total = (s: Split) => BASE_TOTAL + extra(s);
/** "0.6%" from 60. */
export const pct = (bps: number) => `${(bps / 100).toFixed(2).replace(/\.?0+$/, "") || "0"}%`;

export type Open = { crack: boolean; blue: boolean };
const canUse = (d: Dest, open: Open) => (d === "crack" ? open.crack : d === "blue" ? open.blue : true);

/** The most this slider can go to without pushing the total past the cap. */
export function maxFor(s: Split, d: Dest, open: Open) {
  return canUse(d, open) ? MAX_EXTRA - (extra(s) - s[d]) : 0;
}
/** Moves one share, snapped to 0.1% and stopped at the cap. The other shares never change. */
export function setShare(s: Split, d: Dest, value: number, open: Open): Split {
  const v = Number.isFinite(value) ? Math.round(value / STEP) * STEP : 0;
  return { ...s, [d]: Math.max(0, Math.min(maxFor(s, d, open), v)) };
}
export function valid(s: Split, open: Open) {
  return DESTS.every((d) => Number.isInteger(s[d]) && s[d] >= 0 && s[d] % STEP === 0 && (s[d] === 0 || canUse(d, open))) && extra(s) <= MAX_EXTRA;
}

/** Shares of `parts` out of exactly 10,000, using largest remainders so the total never drifts. */
export function shares(parts: number[]): number[] {
  const sum = parts.reduce((a, b) => a + b, 0);
  if (!sum) return parts.map(() => 0);
  const raw = parts.map((p) => (p * 10_000) / sum);
  const out = raw.map(Math.floor);
  let left = 10_000 - out.reduce((a, b) => a + b, 0);
  const order = raw.map((r, i) => [r - Math.floor(r), i] as const).sort((a, b) => b[0] - a[0] || a[1] - b[1]);
  for (const [, i] of order) { if (left <= 0) break; out[i] += 1; left -= 1; }
  return out;
}

export type Row = { key: "you" | "holders" | "crack" | "blue" | "hkt" | "hookit"; bps: number };
/** Who gets what, in the order the page shows it. Always adds up to `total`. */
export function rows(s: Split): Row[] {
  return [
    { key: "you", bps: BASE.you + s.you },
    { key: "holders", bps: s.holders },
    { key: "crack", bps: s.crack },
    { key: "blue", bps: s.blue },
    { key: "hkt", bps: BASE.hkt },
    { key: "hookit", bps: BASE.hookit },
  ];
}

export const PRESETS: { key: string; name: string; note: string; split: Split }[] = [
  { key: "lite", name: "1% basic", note: "Hookit's base fee, nothing extra", split: { you: 0, holders: 0, crack: 0, blue: 0 } },
  { key: "share", name: "2% shared", note: "1% goes back to your holders", split: { you: 0, holders: 100, crack: 0, blue: 0 } },
  { key: "ink", name: "3% Inkubator", note: "Your holders, our fund and the Ink blue chips", split: { you: 0, holders: 100, crack: 60, blue: 40 } },
];
export const presetOpen = (p: Split, open: Open) => valid(p, open);
export const defaultSplit = (open: Open): Split => PRESETS.find((p) => p.key === (open.crack && open.blue ? "ink" : "share"))!.split;
