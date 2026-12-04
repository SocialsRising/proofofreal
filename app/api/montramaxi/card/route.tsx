// Montra Maxi Test card (1200x630 PNG). With ?r=<signed result> it is that person's card: their PFP big on the left
// with sound waves coming off it and their title stuck under it, and the meter's screen on the right reading their dB.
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

/** Pink, a halftone dot screen, a glow behind the face and sound waves rippling out of it. */
function backdrop(color: string) {
  const cx = 250, cy = 290;
  const waves = [228, 282, 340, 402, 468].map((r, i) => `<circle cx="${cx}" cy="${cy}" r="${r}" fill="none" stroke="${C.ink}" stroke-opacity="${(0.16 - i * 0.025).toFixed(3)}" stroke-width="${5 - i * 0.6}"/>`).join("");
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}" viewBox="0 0 ${W} ${H}"><defs>`
    + `<pattern id="d" width="14" height="14" patternUnits="userSpaceOnUse"><circle cx="3" cy="3" r="1.7" fill="${C.ink}" fill-opacity=".09"/></pattern>`
    + `<radialGradient id="g" cx="${cx}" cy="${cy}" r="330" gradientUnits="userSpaceOnUse"><stop offset="0" stop-color="#FFE0EE"/><stop offset=".55" stop-color="#FFB3D4" stop-opacity=".55"/><stop offset="1" stop-color="${C.pink}" stop-opacity="0"/></radialGradient>`
    + `<linearGradient id="t" x1="0" y1="0" x2="1" y2="0"><stop offset="0" stop-color="${color}" stop-opacity="0"/><stop offset="1" stop-color="${color}" stop-opacity=".22"/></linearGradient>`
    + `</defs><rect width="${W}" height="${H}" fill="${C.pink}"/><rect width="${W}" height="${H}" fill="url(#d)"/><rect x="600" width="600" height="${H}" fill="url(#t)"/><rect width="${W}" height="${H}" fill="url(#g)"/>${waves}</svg>`;
  return `data:image/svg+xml;base64,${Buffer.from(svg).toString("base64")}`;
}

/** The meter's level bar: segments lit up to the reading, each in its zone's color. */
function Leds({ db }: { db: number }) {
  return (
    <div style={{ display: "flex", gap: 5, width: "100%" }}>
      {Array.from({ length: LEDS }, (_, i) => {
        const on = db >= i * LED_DB + LED_DB / 2;
        return <div key={i} style={{ display: "flex", flex: 1, height: 26, borderRadius: 5, background: on ? tierFor(i * LED_DB + LED_DB / 2).color : C.off, boxShadow: on ? `0 0 14px ${tierFor(i * LED_DB).color}` : "none" }} />;
      })}
    </div>
  );
}

/** The meter's screen: the reading in glowing amber, a side note, and the level bar. */
function Screen({ readout, note, db, size }: { readout: string; note: string | null; db: number; size: number }) {
  return (
    <div style={{ display: "flex", padding: 14, borderRadius: 32, background: C.ink, boxShadow: "0 22px 44px rgba(42,11,30,.45)" }}>
      <div style={{ display: "flex", flexDirection: "column", gap: 14, width: "100%", padding: "16px 22px 20px", borderRadius: 20, background: C.screen }}>
        <div style={{ display: "flex", alignItems: "flex-end", justifyContent: "space-between" }}>
          <div style={{ display: "flex", alignItems: "flex-end", gap: 10 }}>
            <div style={{ display: "flex", fontFamily: "Narrow", fontSize: size, lineHeight: 0.9, color: C.amber, textShadow: "0 0 28px rgba(255,178,26,.55)" }}>{readout}</div>
            <div style={{ display: "flex", fontFamily: "Narrow", fontSize: Math.round(size * 0.3), lineHeight: 1, color: C.amber, marginBottom: 4 }}>dB</div>
          </div>
          {note ? <div style={{ display: "flex", marginBottom: 8, padding: "8px 16px", borderRadius: 999, border: `3px solid ${C.amber}`, fontFamily: "Narrow", fontSize: 34, lineHeight: 1, color: C.amber }}>{note}</div> : null}
        </div>
        <Leds db={db} />
      </div>
    </div>
  );
}

function Tag() {
  return <div style={{ display: "flex", alignSelf: "flex-start", padding: "8px 16px", borderRadius: 999, background: C.ink, color: C.ivory, fontFamily: "Wide", fontSize: 20, letterSpacing: 2 }}>MONTRA MAXI TEST</div>;
}

function Foot() {
  return (
    <div style={{ display: "flex", position: "absolute", left: 600, right: 56, bottom: 30, justifyContent: "space-between", fontFamily: "Body", fontSize: 23, color: C.ink2 }}>
      <div style={{ display: "flex" }}>proofofreal.app/montramaxi</div>
      <div style={{ display: "flex" }}>@mememaxxers</div>
    </div>
  );
}

/** The big round face: an ivory sticker edge, a ring in the tier's color, a hard ink shadow. */
function Face({ src, color, fallback }: { src: string | null; color: string; fallback: string }) {
  return (
    <div style={{ display: "flex", position: "absolute", left: 62, top: 82, width: 376, height: 376, borderRadius: 999, background: C.ivory, alignItems: "center", justifyContent: "center", boxShadow: `14px 16px 0 ${C.ink}` }}>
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
    <div style={{ display: "flex", position: "absolute", left: 0, width: 500, top: 424, justifyContent: "center" }}>
      <div style={{ display: "flex", padding: "12px 26px 14px", borderRadius: 18, background: color, border: `5px solid ${C.ink}`, boxShadow: `7px 8px 0 ${C.ink}`, transform: "rotate(-4deg)", color: C.ivory, fontFamily: "Wide", fontSize: 34, lineHeight: 1, whiteSpace: "nowrap" }}>{text}</div>
    </div>
  );
}

function Personal({ r }: { r: Result }) {
  const t = tierByKey(r.t)!;
  const face = r.a ? `https://pbs.twimg.com/profile_images/${r.a}` : null;
  return (
    <div style={{ display: "flex", position: "relative", width: W, height: H, fontFamily: "Body" }}>
      <img src={backdrop(t.color)} width={W} height={H} style={{ position: "absolute", left: 0, top: 0 }} alt="" />
      <Face src={face} color={t.color} fallback="😮‍💨" />
      <Badge text={`${t.name} ${t.emoji}`} color={t.color} />
      <div style={{ display: "flex", position: "absolute", left: 560, right: 56, top: 54, flexDirection: "column" }}>
        <Tag />
        <div style={{ display: "flex", marginTop: 18, fontFamily: "Wide", fontSize: [...r.n].length <= 15 ? 54 : [...r.n].length <= 19 ? 44 : 36, lineHeight: 1.05, color: C.ink, whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" }}>{r.n}</div>
        <div style={{ display: "flex", marginTop: 4, fontSize: 28, color: C.ink2 }}>@{r.h}</div>
        <div style={{ display: "flex", marginTop: 24 }}><Screen readout={String(r.s)} note={r.q ? `TOP ${r.q}%` : null} db={r.s} size={170} /></div>
        <div style={{ display: "flex", marginTop: 16, fontSize: 26, color: C.ink }}>{`Moans about as loud as ${t.like}`}</div>
      </div>
      <Foot />
    </div>
  );
}

function Promo({ cat }: { cat: string | null }) {
  return (
    <div style={{ display: "flex", position: "relative", width: W, height: H, fontFamily: "Body" }}>
      <img src={backdrop("#E11D2E")} width={W} height={H} style={{ position: "absolute", left: 0, top: 0 }} alt="" />
      <Face src={cat} color="#E11D2E" fallback="😮‍💨" />
      <Badge text="MOAN 4 MONTRA" color="#E11D2E" />
      <div style={{ display: "flex", position: "absolute", left: 560, right: 56, top: 54, flexDirection: "column" }}>
        <Tag />
        <div style={{ display: "flex", marginTop: 18, fontFamily: "Wide", fontSize: 54, lineHeight: 1.02, color: C.ink }}>How loud do you moan for $MONTRA?</div>
        <div style={{ display: "flex", marginTop: 24 }}><Screen readout="??" note="YOUR X + BAGS" db={92} size={120} /></div>
      </div>
      <Foot />
    </div>
  );
}

export async function GET(req: Request) {
  const token = new URL(req.url).searchParams.get("r");
  const r = verify(token);
  const t = r ? tierByKey(r.t)! : null;
  const wide = `MONTRA MAXI TEST … ${r ? `${r.n} ${t!.name}` : "How loud do you moan for $MONTRA? MOAN 4 MONTRA"}`;
  const narrow = "0123456789?%dBTOPYURX+AGS ";
  const body = `proofofreal.app/montramaxi @mememaxxers ${r ? `@${r.h} Moans about as loud as ${t!.like}` : ""}`;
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
