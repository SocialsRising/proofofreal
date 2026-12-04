// Montra Maxi Test card (1200x630 PNG). With ?r=<signed result> it is that person's card: their PFP big on the left
// with sound waves coming off it (more and bolder the louder the tier) and their title stuck under it, and the meter's
// screen on the right reading their dB, over an ink band with the link.
// Without it, the test's promo card (the mascot in the PFP spot). Used as the page's X/OG image and for "Download card".
import { readFile } from "node:fs/promises";
import { join } from "node:path";
import { ImageResponse } from "next/og";
import { SITE, picUrl, tierByKey, tierFor, type Pic, type Result } from "../../../montramaxi/_lib/maxi";
import { verify } from "../../../montramaxi/_lib/sign";

export const runtime = "nodejs";

const W = 1200, H = 630;
const C = { pink: "#FF7AB6", ink: "#2A0B1E", ink2: "#5C2A47", ivory: "#FFF4E4", amber: "#FFB21A", screen: "#140409", off: "#3A1A2B" };
const LEDS = 20, LED_DB = 8; // 20 segments × 8 dB = the dial's 0–160

const fontCache = new Map<string, Promise<ArrayBuffer | null>>();
/** An Archivo instance from Google Fonts, subset to the text drawn (the CSS API serves TrueType to plain fetches). */
function font(axes: string, text: string) {
  const k = `${axes}|${text}`;
  if (!fontCache.has(k)) {
    if (fontCache.size > 300) fontCache.clear();
    fontCache.set(k, (async () => {
      const css = await fetch(`https://fonts.googleapis.com/css2?family=Archivo:${axes}&text=${encodeURIComponent(text)}`, { signal: AbortSignal.timeout(6000) }).then((r) => r.text());
      const url = css.match(/src: url\((.+?)\) format\('(opentype|truetype)'\)/)?.[1];
      return url ? fetch(url, { signal: AbortSignal.timeout(6000) }).then((r) => r.arrayBuffer()) : null;
    })().catch(() => null));
  }
  return fontCache.get(k)!;
}

const picCache = new Map<Pic, Promise<string | null>>();
/** A moan cat as a data URL: from the deployment's files (traced in next.config), else from the live site. */
function pic(p: Pic) {
  if (!picCache.has(p)) {
    const read = readFile(join(process.cwd(), "public", picUrl(p)))
      .catch(() => fetch(`${SITE}${picUrl(p)}`, { signal: AbortSignal.timeout(6000) }).then((r) => (r.ok ? r.arrayBuffer() : Promise.reject(r.status))).then((b) => Buffer.from(b)))
      .then((b) => `data:image/jpeg;base64,${b.toString("base64")}`)
      .catch(() => { picCache.delete(p); return null; });
    picCache.set(p, read);
  }
  return picCache.get(p)!;
}

/** How many sound waves ripple off the face: the louder the tier, the more (and the bolder) the rings. */
const RINGS: Record<string, number> = { asmr: 2, soft: 3, fulltime: 4, elite: 5, addict: 6 };

/** Pink, a halftone dot screen, a glow behind the face and sound waves rippling out of it in the tier's color. */
function backdrop(color: string, rings: number) {
  const cx = 250, cy = 258;
  const waves = Array.from({ length: rings }, (_, i) => {
    const r = 214 + i * 52, o = Math.max(0.12, 0.62 - i * 0.09), sw = Math.max(2, 9 - i * 1.2);
    return `<circle cx="${cx}" cy="${cy}" r="${r}" fill="none" stroke="${color}" stroke-opacity="${o.toFixed(2)}" stroke-width="${sw.toFixed(1)}"/>`;
  }).join("");
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}" viewBox="0 0 ${W} ${H}"><defs>`
    + `<pattern id="d" width="14" height="14" patternUnits="userSpaceOnUse"><circle cx="3" cy="3" r="1.7" fill="${C.ink}" fill-opacity=".09"/></pattern>`
    + `<radialGradient id="g" cx="${cx}" cy="${cy}" r="330" gradientUnits="userSpaceOnUse"><stop offset="0" stop-color="#FFE0EE"/><stop offset=".55" stop-color="#FFB3D4" stop-opacity=".55"/><stop offset="1" stop-color="${C.pink}" stop-opacity="0"/></radialGradient>`
    + `</defs><rect width="${W}" height="${H}" fill="${C.pink}"/><rect width="${W}" height="${H}" fill="url(#d)"/><rect width="${W}" height="${H}" fill="url(#g)"/>${waves}</svg>`;
  return `data:image/svg+xml;base64,${Buffer.from(svg).toString("base64")}`;
}

/** The meter's level bar: segments lit up to the reading, each in its zone's color. */
function Leds({ db }: { db: number }) {
  return (
    <div style={{ display: "flex", gap: 5, width: "100%" }}>
      {Array.from({ length: LEDS }, (_, i) => {
        const on = db >= i * LED_DB + LED_DB / 2;
        return <div key={i} style={{ display: "flex", flex: 1, height: 24, borderRadius: 5, background: on ? tierFor(i * LED_DB + LED_DB / 2).color : C.off, boxShadow: on ? `0 0 14px ${tierFor(i * LED_DB).color}` : "none" }} />;
      })}
    </div>
  );
}

/** The meter's screen: the reading in glowing amber, a side note, and the level bar. */
function Screen({ readout, note, db, size }: { readout: string; note: string | null; db: number; size: number }) {
  return (
    <div style={{ display: "flex", width: "100%", padding: 12, borderRadius: 30, background: C.ink, boxShadow: "0 22px 44px rgba(42,11,30,.45)" }}>
      <div style={{ display: "flex", flexDirection: "column", gap: 12, width: "100%", padding: "14px 22px 18px", borderRadius: 20, background: C.screen }}>
        <div style={{ display: "flex", alignItems: "flex-end", justifyContent: "space-between" }}>
          <div style={{ display: "flex", alignItems: "flex-end", gap: 10 }}>
            <div style={{ display: "flex", fontFamily: "Narrow", fontSize: size, lineHeight: 0.86, color: C.amber, textShadow: "0 0 28px rgba(255,178,26,.55)" }}>{readout}</div>
            <div style={{ display: "flex", fontFamily: "Narrow", fontSize: Math.round(size * 0.28), lineHeight: 1, color: C.amber, marginBottom: 6 }}>dB</div>
          </div>
          {note ? <div style={{ display: "flex", marginBottom: 10, padding: "8px 16px", borderRadius: 999, border: `3px solid ${C.amber}`, fontFamily: "Narrow", fontSize: 32, lineHeight: 1, color: C.amber }}>{note}</div> : null}
        </div>
        <Leds db={db} />
      </div>
    </div>
  );
}

/** The ink band along the bottom: the test's name and where to take it. */
function Band() {
  return (
    <div style={{ display: "flex", position: "absolute", left: 0, right: 0, bottom: 0, height: 66, padding: "0 56px", alignItems: "center", justifyContent: "space-between", background: C.ink }}>
      <div style={{ display: "flex", fontFamily: "Wide", fontSize: 24, color: C.pink }}>MONTRA MAXI TEST</div>
      <div style={{ display: "flex", fontFamily: "Body", fontSize: 24, color: C.ivory }}>
        <span style={{ color: "#CFA9BC", marginRight: 8 }}>Test yours at</span>proofofreal.app/montramaxi
      </div>
    </div>
  );
}

/** The big round face: an ivory sticker edge, a ring in the tier's color, a hard ink shadow. */
function Face({ src, color, fallback }: { src: string | null; color: string; fallback: string }) {
  return (
    <div style={{ display: "flex", position: "absolute", left: 62, top: 70, width: 376, height: 376, borderRadius: 999, background: C.ivory, alignItems: "center", justifyContent: "center", boxShadow: `14px 16px 0 ${C.ink}` }}>
      <div style={{ display: "flex", width: 352, height: 352, borderRadius: 999, background: color, alignItems: "center", justifyContent: "center" }}>
        <div style={{ display: "flex", width: 330, height: 330, borderRadius: 999, overflow: "hidden", background: "#FFC9E1", alignItems: "center", justifyContent: "center", fontSize: 150 }}>
          {src ? <img src={src} width={330} height={330} style={{ objectFit: "cover" }} alt="" /> : fallback}
        </div>
      </div>
    </div>
  );
}

/** A sticker label slapped across the bottom of the face. */
function Badge({ text, color }: { text: string; color: string }) {
  return (
    <div style={{ display: "flex", position: "absolute", left: 0, width: 500, top: 408, justifyContent: "center" }}>
      <div style={{ display: "flex", padding: "12px 26px 14px", borderRadius: 18, background: color, border: `5px solid ${C.ink}`, boxShadow: `7px 8px 0 ${C.ink}`, transform: "rotate(-4deg)", color: C.ivory, fontFamily: "Wide", fontSize: 34, lineHeight: 1, whiteSpace: "nowrap" }}>{text}</div>
    </div>
  );
}

/** The display name, sized so it fits the column on one line (the expanded face runs up to about 0.88em a character, in caps). */
const nameSize = (n: string) => Math.max(30, Math.min(58, Math.floor(584 / ([...n].length * 0.88))));

function Personal({ r }: { r: Result }) {
  const t = tierByKey(r.t)!;
  const face = r.a ? `https://pbs.twimg.com/profile_images/${r.a}` : null;
  return (
    <div style={{ display: "flex", position: "relative", width: W, height: H, fontFamily: "Body" }}>
      <img src={backdrop(t.color, RINGS[t.key] ?? 3)} width={W} height={H} style={{ position: "absolute", left: 0, top: 0 }} alt="" />
      <Face src={face} color={t.color} fallback="😮‍💨" />
      <Badge text={`${t.name} ${t.emoji}`} color={t.color} />
      <div style={{ display: "flex", position: "absolute", left: 560, right: 56, top: 60, flexDirection: "column" }}>
        <div style={{ display: "flex", fontFamily: "Wide", fontSize: nameSize(r.n), lineHeight: 1.05, color: C.ink, whiteSpace: "nowrap", overflow: "hidden" }}>{r.n}</div>
        <div style={{ display: "flex", marginTop: 6, fontSize: 28, color: C.ink2 }}>{`@${r.h} moans for $MONTRA at`}</div>
        <div style={{ display: "flex", marginTop: 22 }}><Screen readout={String(r.s)} note={r.q ? `TOP ${r.q}%` : null} db={r.s} size={190} /></div>
        <div style={{ display: "flex", marginTop: 22, fontSize: 32, color: C.ink }}>{`As loud as ${t.like}`}</div>
      </div>
      <Band />
    </div>
  );
}

/** The question, turned up a notch a line: quiet and narrow, then loud and wide. */
function Promo({ cat }: { cat: string | null }) {
  return (
    <div style={{ display: "flex", position: "relative", width: W, height: H, fontFamily: "Body" }}>
      <img src={backdrop("#E11D2E", 5)} width={W} height={H} style={{ position: "absolute", left: 0, top: 0 }} alt="" />
      <Face src={cat} color="#E11D2E" fallback="😮‍💨" />
      <Badge text="MOAN 4 MONTRA" color="#E11D2E" />
      <div style={{ display: "flex", position: "absolute", left: 560, right: 56, top: 48, flexDirection: "column" }}>
        <div style={{ display: "flex", fontFamily: "Narrow", fontSize: 50, lineHeight: 1, color: C.ink2 }}>How loud do you</div>
        <div style={{ display: "flex", fontFamily: "Body", fontSize: 58, lineHeight: 1.05, color: C.ink }}>moan for</div>
        <div style={{ display: "flex", fontFamily: "Wide", fontSize: 76, lineHeight: 1.04, color: C.ink, letterSpacing: -1 }}>$MONTRA?</div>
        <div style={{ display: "flex", marginTop: 22 }}><Screen readout="??" note="YOUR X + BAGS" db={92} size={128} /></div>
      </div>
      <Band />
    </div>
  );
}

export async function GET(req: Request) {
  const token = new URL(req.url).searchParams.get("r");
  const r = verify(token);
  const t = r ? tierByKey(r.t)! : null;
  const wide = `MONTRA MAXI TEST ${r ? `${r.n} ${t!.name}` : "$MONTRA? MOAN 4"}`;
  const narrow = "0123456789?%dBTOPYURX+AGS How loud do you";
  const body = `Test yours at proofofreal.app/montramaxi ${r ? `@${r.h} moans for $MONTRA at As loud as ${t!.like}` : "moan for"}`;
  const [w, n, b, cat] = await Promise.all([
    font("wdth,wght@125,900", wide), font("wdth,wght@62.5,800", narrow), font("wght@600", body), r ? Promise.resolve(null) : pic("mascot"),
  ]);
  const fonts = [
    ...(w ? [{ name: "Wide", data: w, weight: 400 as const, style: "normal" as const }] : []),
    ...(n ? [{ name: "Narrow", data: n, weight: 400 as const, style: "normal" as const }] : []),
    ...(b ? [{ name: "Body", data: b, weight: 400 as const, style: "normal" as const }] : []),
  ];
  return new ImageResponse(r ? <Personal r={r} /> : <Promo cat={cat} />, {
    width: W, height: H, emoji: "twemoji", fonts: fonts.length ? fonts : undefined,
    // A personal card never changes. The promo card can retry its picture if it failed.
    headers: { "Cache-Control": r ? "public, max-age=31536000, immutable" : cat ? "public, max-age=3600, s-maxage=86400" : "public, max-age=300" },
  });
}
