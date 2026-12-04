/* The moan meter: an analog VU-style dial, 0–160 dB across 120°, zones in tier colors. Shared by the page (SVG
   elements) and the card image (an SVG string, since the card renderer draws images, not live SVG text). */
import { DIAL_MAX, TIERS } from "./maxi";

export const DIAL = { w: 400, h: 232, cx: 200, cy: 212, r: 168 } as const;

/** Needle angle in degrees from straight up: -60 at 0 dB, +60 at 160 dB, a little past when pinned. */
export const dialAngle = (db: number) => (db > DIAL_MAX ? 63 : -60 + (Math.max(0, db) / DIAL_MAX) * 120);

export function dialPoint(deg: number, r: number): [number, number] {
  const a = (deg * Math.PI) / 180;
  return [+(DIAL.cx + r * Math.sin(a)).toFixed(2), +(DIAL.cy - r * Math.cos(a)).toFixed(2)];
}

export function dialArc(from: number, to: number, r: number) {
  const [x0, y0] = dialPoint(dialAngle(from), r), [x1, y1] = dialPoint(dialAngle(to), r);
  return `M${x0} ${y0}A${r} ${r} 0 0 1 ${x1} ${y1}`;
}

/** Tier zones along the scale, quiet to loud. */
export const DIAL_ZONES = [...TIERS].reverse().map((t, i, a) => ({ key: t.key, from: t.min, to: a[i + 1]?.min ?? DIAL_MAX, color: t.color }));
export const DIAL_TICKS = Array.from({ length: DIAL_MAX / 10 + 1 }, (_, i) => i * 10);
export const DIAL_LABELS = [0, 40, 80, 120, 160];

/** The dial as a standalone SVG (no text: the card places the numbers itself). */
export function dialSvg(db: number, colors: { face: string; ink: string; needle: string; peakOff: string }, peak: boolean) {
  const zones = DIAL_ZONES.map((z) => `<path d="${dialArc(z.from, z.to, DIAL.r)}" stroke="${z.color}" stroke-width="12" fill="none"/>`).join("");
  const ticks = DIAL_TICKS.map((v) => {
    const major = v % 40 === 0, [x0, y0] = dialPoint(dialAngle(v), DIAL.r - (major ? 26 : 18)), [x1, y1] = dialPoint(dialAngle(v), DIAL.r - 8);
    return `<line x1="${x0}" y1="${y0}" x2="${x1}" y2="${y1}" stroke="${colors.ink}" stroke-width="${major ? 3 : 1.6}" stroke-linecap="round"/>`;
  }).join("");
  const [nx, ny] = dialPoint(dialAngle(db), DIAL.r - 6);
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${DIAL.w} ${DIAL.h}"><rect width="${DIAL.w}" height="${DIAL.h}" rx="22" fill="${colors.face}"/>${zones}${ticks}<line x1="${DIAL.cx}" y1="${DIAL.cy}" x2="${nx}" y2="${ny}" stroke="${colors.needle}" stroke-width="4" stroke-linecap="round"/><circle cx="${DIAL.cx}" cy="${DIAL.cy}" r="11" fill="${colors.ink}"/><circle cx="${DIAL.w - 34}" cy="34" r="8" fill="${peak ? colors.needle : colors.peakOff}" stroke="${colors.ink}" stroke-width="1.5"/></svg>`;
}
