/* What makes each Crack Card its own: gold cracks grown from the X handle (same handle, same cracks), a finish that
   follows the score, and a title from whatever scored best. Pure functions on a 640 by 404 card, shared by the page and
   the share image. */
import { MAX, MAX_BOOST, STAGES, stage, type Parts } from "./score";

export const CARD = { w: 640, h: 404, /** the portrait, which the cracks spread out from */ pic: { x: 424, y: 48, size: 168 } };
const CX = CARD.pic.x + CARD.pic.size / 2, CY = CARD.pic.y + CARD.pic.size / 2;

function random(seed: string) {
  let a = 2166136261;
  for (const c of seed) a = Math.imul(a ^ c.charCodeAt(0), 16777619);
  return () => { a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}
export type Crack = { /** the score it starts at; fully open 22 points later */ at: number; d: string };
/** Cracks for one handle. They run to the card's edge but stay clear of the text. */
export function cracksFor(handle: string): Crack[] {
  const r = random(`crack ${handle.toLowerCase()}`), rays = 9, turn = r() * Math.PI * 2;
  const paths = Array.from({ length: rays }, (_, i) => {
    const dir = turn + ((i + (r() - 0.5) * 0.7) / rays) * Math.PI * 2;
    let x = CX + Math.cos(dir) * 66, y = CY + Math.sin(dir) * 66, side = r() < 0.5 ? 1 : -1, d = `M${Math.round(x)} ${Math.round(y)}`;
    for (let n = 0; n < 16; n++) {
      const a = dir + side * (0.35 + r() * 0.5), step = 24 + r() * 26;
      x += Math.cos(a) * step; y += Math.sin(a) * step; side = -side;
      if (x < 266 || (x < 336 && y < 84) || (x < 300 && y > 130) || (x > 385 && y > 288)) break;
      d += `L${Math.round(x)} ${Math.round(y)}`;
      if (x > CARD.w || y < 0 || y > CARD.h) break;
    }
    return { d, o: r() };
  });
  return paths.sort((a, b) => a.o - b.o).map(({ d }, i) => ({ at: 4 + i * 9, d }));
}
/** Long cracks running out from a point, for behind the page. Same seed, same cracks. */
export function fissure(seed: string, cx: number, cy: number, rays: number, start: number, reach: number) {
  const r = random(seed), turn = r() * Math.PI * 2;
  return Array.from({ length: rays }, (_, i) => {
    const dir = turn + ((i + (r() - 0.5) * 0.6) / rays) * Math.PI * 2;
    let x = cx + Math.cos(dir) * start, y = cy + Math.sin(dir) * start * 0.66, side = r() < 0.5 ? 1 : -1, d = `M${Math.round(x)} ${Math.round(y)}`;
    for (let gone = start; gone < reach;) { const a = dir + side * (0.3 + r() * 0.5), step = 34 + r() * 52; x += Math.cos(a) * step; y += Math.sin(a) * step; gone += step * 0.85; side = -side; d += `L${Math.round(x)} ${Math.round(y)}`; }
    return d;
  });
}
export const opened = (score: number, at: number) => Math.max(0, Math.min(1, (score - at) / 22));

/** Card colours, from a dull graphite to bright violet with a gold edge. One for each stage. */
export const FINISH = [
  { a: "#40345c", b: "#1d1530", c: "#0b0713", edge: "#66558c" },
  { a: "#43218f", b: "#1d0e42", c: "#0b031c", edge: "#6b45c4" },
  { a: "#5a26c4", b: "#24104f", c: "#0c0320", edge: "#8a55ff" },
  { a: "#8a45f5", b: "#3c169a", c: "#14062f", edge: "#b48aff" },
  { a: "#c08aff", b: "#6120d8", c: "#1c074a", edge: "#ffd98a" },
];
/** Colours people can pick for the card they share. `l` darkens bright hues so the white text stays readable. */
export const COLORS = [
  { key: "violet", name: "Violet", h: 260, s: 1, l: 1 },
  { key: "blue", name: "Blue", h: 218, s: 1, l: 0.86 },
  { key: "teal", name: "Teal", h: 186, s: 1, l: 0.47 },
  { key: "green", name: "Green", h: 150, s: 0.9, l: 0.46 },
  { key: "orange", name: "Orange", h: 22, s: 1, l: 0.62 },
  { key: "red", name: "Red", h: 352, s: 0.95, l: 0.76 },
  { key: "pink", name: "Pink", h: 322, s: 0.95, l: 0.74 },
  { key: "black", name: "Black", h: 260, s: 0.12, l: 0.27 },
] as const;
export type Color = (typeof COLORS)[number]["key"];
export const isColor = (c: unknown): c is Color => COLORS.some((x) => x.key === c);

function shift(hex: string, h: number, sx: number, lx: number) {
  const [r, g, b] = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255), hi = Math.max(r, g, b), lo = Math.min(r, g, b), l0 = (hi + lo) / 2;
  const s = (hi === lo ? 0 : (hi - lo) / (1 - Math.abs(2 * l0 - 1))) * sx, l = l0 * lx, a = s * Math.min(l, 1 - l);
  return `#${[0, 8, 4].map((n) => { const k = (n + h / 30) % 12; return Math.round((l - a * Math.max(-1, Math.min(k - 3, 9 - k, 1))) * 255).toString(16).padStart(2, "0"); }).join("")}`;
}
/** Higher scores shine more, in any colour. The gold edge stays with the top stage. */
export function finish(score: number, color: Color = "violet") {
  const f = FINISH[Math.max(1, STAGES.indexOf(stage(score)))], c = COLORS.find((x) => x.key === color)!;
  if (color === "violet") return { ...f, glow: "#7132f5" };
  const to = (hex: string, l: number = c.l) => shift(hex, c.h, c.s, l);
  return { a: to(f.a), b: to(f.b), c: to(f.c), edge: f === FINISH[4] ? f.edge : to(f.edge, Math.max(c.l, 0.85)), glow: to("#7132f5", Math.max(c.l, 0.7)) };
}

const TITLES: [keyof Parts, number, string][] = [["ink", MAX.ink, "Ink regular"], ["hold", MAX.hold, "Ink holder"], ["boost", MAX_BOOST, "Certified degen"], ["ethos", MAX.ethos, "Trusted by many"], ["x", MAX.x, "Timeline veteran"]];
/** A title from the applicant's best category. It never says which coins or how much. */
export function title(p: Parts) {
  const best = TITLES.map(([k, max, name]) => ({ name, v: (p[k] ?? 0) / max })).sort((a, b) => b.v - a.v)[0];
  return best.v >= 0.4 ? best.name : "New to Ink";
}

/** The first part of a crack, cut to length. Drawn as a plain line because dashes come out bumpy in the saved image. */
function cut(d: string, part: number) {
  const p = d.slice(1).split("L").map((q) => q.split(" ").map(Number)), len = p.slice(1).map((q, i) => Math.hypot(q[0] - p[i][0], q[1] - p[i][1]));
  let left = len.reduce((a, b) => a + b, 0) * part, out = `M${p[0].join(" ")}`;
  for (let i = 0; i < len.length && left > 0; i++) {
    const t = Math.min(1, left / (len[i] || 1)); left -= len[i];
    out += `L${(p[i][0] + (p[i + 1][0] - p[i][0]) * t).toFixed(1)} ${(p[i][1] + (p[i + 1][1] - p[i][1]) * t).toFixed(1)}`;
  }
  return out;
}

/** The card's artwork without its text, as an SVG. */
export function cardSvg(handle: string, score: number, color: Color = "violet") {
  const f = finish(score, color), lines = cracksFor(handle).map(({ at, d }) => ({ d, o: opened(score, at) })).filter((l) => l.o > 0);
  const line = (d: string, o: number, w: number, c: string, op = 1) => `<path d="${cut(d, o)}" fill="none" stroke="${c}" stroke-opacity="${op}" stroke-width="${w.toFixed(1)}" stroke-linejoin="round" stroke-linecap="round"/>`;
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="-4 -4 648 412" width="1296" height="824"><defs><linearGradient id="b" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="${f.a}"/><stop offset=".45" stop-color="${f.b}"/><stop offset="1" stop-color="${f.c}"/></linearGradient><clipPath id="c"><rect width="640" height="404" rx="34"/></clipPath></defs><rect width="640" height="404" rx="34" fill="url(#b)"/><g clip-path="url(#c)">${lines.map((l) => line(l.d, l.o, 18, "#f6b026", 0.2) + line(l.d, l.o, 2 + l.o * 3.5, "#ffd98a")).join("")}</g><rect width="640" height="404" rx="34" fill="none" stroke="${f.edge}" stroke-width="4"/><rect x="44" y="96" width="70" height="52" rx="11" fill="#f6b026"/><path d="M44 122H114M79 96V148" stroke="#0c0320" stroke-opacity=".6" stroke-width="4"/></svg>`;
}
