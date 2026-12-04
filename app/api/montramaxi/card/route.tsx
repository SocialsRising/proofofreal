// Montra Maxi Test card (1200x630 PNG). With ?r=<signed result> it is that person's card (PFP, name, title, "top X%"
// and the moan meter reading their score); without it, the test's promo card. Used as the page's X/OG image and for
// "Download card".
import { readFile } from "node:fs/promises";
import { join } from "node:path";
import { ImageResponse } from "next/og";
import { DIAL, DIAL_LABELS, dialAngle, dialPoint, dialSvg } from "../../../montramaxi/_lib/dial";
import { SITE, picUrl, tierByKey, type Pic, type Result } from "../../../montramaxi/_lib/maxi";
import { verify } from "../../../montramaxi/_lib/sign";

export const runtime = "nodejs";

const W = 1200, H = 630;
const C = { pink: "#FF7AB6", ink: "#2A0B1E", ink2: "#5C2A47", ivory: "#FFF4E4", amber: "#FFB21A", red: "#E11D2E", shell: "#FFC9E1", screen: "#140409" };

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

/** The meter: the dial (as an image) with its numbers placed on top, the amber readout under it, and a moan cat stuck on its corner. */
function Meter({ db, width, readout, cat }: { db: number; width: number; readout: string; cat: string | null }) {
  const s = width / DIAL.w, h = Math.round(DIAL.h * s);
  const svg = dialSvg(db, { face: C.ivory, ink: C.ink, needle: C.red, peakOff: "#E9D6C9" }, db >= 110);
  const src = `data:image/svg+xml;base64,${Buffer.from(svg).toString("base64")}`;
  return (
    <div style={{ display: "flex", position: "relative", flexDirection: "column", alignItems: "center", gap: 12, padding: 20, borderRadius: 36, background: C.ink }}>
      <div style={{ display: "flex", position: "relative", width, height: h }}>
        <img src={src} width={width} height={h} alt="" />
        {DIAL_LABELS.map((v) => {
          const [x, y] = dialPoint(dialAngle(v), DIAL.r - 46);
          return <div key={v} style={{ display: "flex", position: "absolute", left: x * s - 30, top: y * s - 16, width: 60, justifyContent: "center", fontFamily: "Narrow", fontSize: 24, color: C.ink }}>{v}</div>;
        })}
        <div style={{ display: "flex", position: "absolute", left: (DIAL.w - 50) * s - 70, top: 34 * s - 13, width: 70, justifyContent: "flex-end", fontFamily: "Body", fontSize: 19, color: C.ink2 }}>peak</div>
        <div style={{ display: "flex", position: "absolute", left: DIAL.cx * s - 30, top: (DIAL.cy - 62) * s - 22, width: 60, justifyContent: "center", fontFamily: "Body", fontSize: 26, color: C.ink2 }}>dB</div>
      </div>
      <div style={{ display: "flex", alignItems: "baseline", gap: 6, padding: "4px 22px 2px", borderRadius: 16, background: C.screen, color: C.amber, fontFamily: "Narrow" }}>
        <div style={{ display: "flex", fontSize: 92, lineHeight: 1 }}>{readout}</div>
        <div style={{ display: "flex", fontSize: 32 }}>dB</div>
      </div>
      {/* Last, so it paints over the dial. */}
      {cat ? <img src={cat} width={168} height={168} alt="" style={{ position: "absolute", left: -44, top: -38, borderRadius: 20, border: `7px solid ${C.ivory}`, boxShadow: `7px 8px 0 ${C.ink}`, transform: "rotate(-9deg)", objectFit: "cover" }} /> : null}
    </div>
  );
}

function Top() {
  return (
    <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
      <div style={{ display: "flex", fontFamily: "Wide", fontSize: 30, color: C.ink }}>Montra Maxi Test</div>
      <div style={{ display: "flex", fontFamily: "Body", fontSize: 24, color: C.ink2 }}>proofofreal.app/montramaxi</div>
    </div>
  );
}

function Personal({ r, cat }: { r: Result; cat: string | null }) {
  const t = tierByKey(r.t)!;
  const pfp = r.a ? `https://pbs.twimg.com/profile_images/${r.a}` : null;
  return (
    <div style={{ display: "flex", flexDirection: "column", width: W, height: H, padding: 48, gap: 22, background: C.pink, fontFamily: "Body" }}>
      <Top />
      <div style={{ display: "flex", flex: 1, alignItems: "center", gap: 40 }}>
        <div style={{ display: "flex", flexDirection: "column", flex: 1, minWidth: 0 }}>
          <div style={{ display: "flex", width: 214, height: 214, borderRadius: 999, border: `8px solid ${C.ink}`, background: C.shell, overflow: "hidden", alignItems: "center", justifyContent: "center", fontSize: 100 }}>
            {pfp ? <img src={pfp} width={198} height={198} style={{ objectFit: "cover" }} alt="" /> : "😮‍💨"}
          </div>
          <div style={{ display: "flex", marginTop: 18, fontFamily: "Wide", fontSize: 34, color: C.ink, maxWidth: 520, overflow: "hidden", whiteSpace: "nowrap" }}>{r.n}</div>
          <div style={{ display: "flex", fontSize: 24, color: C.ink2 }}>@{r.h}</div>
          <div style={{ display: "flex", marginTop: 22, fontFamily: "Wide", fontSize: 36, lineHeight: 1.1, color: C.ink, whiteSpace: "nowrap" }}>{t.name} {t.emoji}</div>
          <div style={{ display: "flex", marginTop: 8, fontSize: 26, color: C.ink }}>{r.q ? `Top ${r.q}% of everyone measured` : `About as loud as ${t.like}`}</div>
        </div>
        <Meter db={r.s} width={540} readout={String(r.s)} cat={cat} />
      </div>
    </div>
  );
}

function Promo({ cat }: { cat: string | null }) {
  return (
    <div style={{ display: "flex", flexDirection: "column", width: W, height: H, padding: 48, gap: 22, background: C.pink, fontFamily: "Body" }}>
      <Top />
      <div style={{ display: "flex", flex: 1, alignItems: "center", gap: 40 }}>
        <div style={{ display: "flex", flexDirection: "column", flex: 1 }}>
          <div style={{ display: "flex", fontFamily: "Wide", fontSize: 68, lineHeight: 1, color: C.ink, paddingRight: 12 }}>How loud do you moan for $MONTRA?</div>
          <div style={{ display: "flex", marginTop: 22, fontSize: 28, color: C.ink2 }}>Your X and your bags, measured in decibels.</div>
        </div>
        <Meter db={999} width={500} readout="??" cat={cat} />
      </div>
    </div>
  );
}

export async function GET(req: Request) {
  const token = new URL(req.url).searchParams.get("r");
  const r = verify(token);
  const t = r ? tierByKey(r.t)! : null;
  const wide = r ? `Montra Maxi Test ${r.n} ${t!.name}` : "Montra Maxi Test How loud do you moan for $MONTRA?";
  const narrow = "0123456789?dB";
  const body = `proofofreal.app/montramaxi peak dB ${r ? `@${r.h} Top % of everyone measured About as loud as ${t!.like}` : "Your X and your bags, measured in decibels."}`;
  const [w, n, b, cat] = await Promise.all([font("wdth,wght@125,900", wide), font("wdth,wght@62.5,800", narrow), font("wght@600", body), pic(t ? t.key : "mascot")]);
  const fonts = [
    ...(w ? [{ name: "Wide", data: w, weight: 400 as const, style: "normal" as const }] : []),
    ...(n ? [{ name: "Narrow", data: n, weight: 400 as const, style: "normal" as const }] : []),
    ...(b ? [{ name: "Body", data: b, weight: 400 as const, style: "normal" as const }] : []),
  ];
  return new ImageResponse(r ? <Personal r={r} cat={cat} /> : <Promo cat={cat} />, {
    width: W, height: H, emoji: "twemoji", fonts: fonts.length ? fonts : undefined,
    // A personal card never changes, unless the cat failed to load: then let it retry soon.
    headers: { "Cache-Control": r && cat ? "public, max-age=31536000, immutable" : r ? "public, max-age=300" : "public, max-age=3600, s-maxage=86400" },
  });
}
