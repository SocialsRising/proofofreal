import "server-only";
/* Draws the personal share image: one person's Crack Card with their X picture, score, title and cracks. */
import { ImageResponse } from "next/og";
import { CARD, cardSvg, finish } from "./cracks";
import { stage } from "./score";
import type { Shared } from "./store";

export const svgUrl = (svg: string) => `data:image/svg+xml;base64,${Buffer.from(svg).toString("base64")}`;
type Font = { name: string; data: ArrayBuffer; weight: 500 | 700; style: "normal" };
let saved: Font[] | null = null;
async function one(name: string, weight: Font["weight"]): Promise<Font | null> {
  try {
    const css = await fetch(`https://fonts.googleapis.com/css2?family=${name}:wght@${weight}`, { signal: AbortSignal.timeout(5000) }).then((r) => r.text());
    const url = css.match(/src: url\((https:\/\/fonts\.gstatic\.com\/[^)]+\.(?:ttf|otf|woff))\)/)?.[1];
    if (!url) return null;
    const r = await fetch(url, { signal: AbortSignal.timeout(5000) });
    return r.ok ? { name, data: await r.arrayBuffer(), weight, style: "normal" } : null;
  } catch { return null; }
}
/** The page's fonts from Google Fonts. Uses the built-in font for any that can't be reached. */
export async function fonts() {
  if (saved) return saved;
  const got = (await Promise.all([one("Unbounded", 700), one("Onest", 500)])).filter((f): f is Font => !!f);
  if (got.length === 2) saved = got;
  return got;
}

/** Their X picture. Only ever from X's own image host. */
async function picture(url: string) {
  if (!/^https:\/\/pbs\.twimg\.com\/profile_images\//.test(url)) return "";
  for (const u of [url.replace("_200x200.", "_400x400."), url]) {
    try {
      const r = await fetch(u, { signal: AbortSignal.timeout(4000) }), type = r.headers.get("content-type") ?? "";
      if (!r.ok || !/^image\/(jpeg|png)/.test(type)) continue;
      const b = Buffer.from(await r.arrayBuffer());
      if (b.length < 1_500_000) return `data:${type.split(";")[0]};base64,${b.toString("base64")}`;
    } catch {}
  }
  return "";
}

/** `k` scales everything: 1 for link previews, 2 for the image people save. */
export async function drawCard(s: Shared, k: 1 | 2) {
  const [f, face] = await Promise.all([fonts(), picture(s.avatar)]);
  const has = (n: string) => f.some((x) => x.name === n), body = has("Onest") ? "Onest" : undefined, head = has("Unbounded") ? "Unbounded" : undefined;
  const W = 772, z = (W / CARD.w) * k, p = CARD.pic, handle = `@${s.h}`;
  const glow = finish(s.score, s.color).glow;
  const night = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1200 630" width="1200" height="630"><defs><radialGradient id="g" cx=".5" cy=".46" r=".62"><stop offset="0" stop-color="${glow}" stop-opacity=".62"/><stop offset=".55" stop-color="${glow}" stop-opacity=".18"/><stop offset="1" stop-color="#000" stop-opacity="0"/></radialGradient></defs><rect width="1200" height="630" fill="#000"/><rect width="1200" height="630" fill="url(#g)"/></svg>`;
  return new ImageResponse(
    <div style={{ width: "100%", height: "100%", display: "flex", position: "relative", background: "#000", color: "#f6f1ff", fontFamily: body }}>
      <img alt="" src={svgUrl(night)} width={1200 * k} height={630 * k} style={{ position: "absolute", left: 0, top: 0 }} />
      <div style={{ position: "absolute", left: ((1200 - W) / 2) * k, top: 34 * k, width: CARD.w * z, height: CARD.h * z, display: "flex", transform: "rotate(-3deg)" }}>
        <img alt="" src={svgUrl(cardSvg(s.h, s.score, s.color))} width={648 * z} height={412 * z} style={{ position: "absolute", left: -4 * z, top: -4 * z }} />
        <div style={{ position: "absolute", left: 44 * z, top: 38 * z, fontSize: 30 * z, lineHeight: 1, letterSpacing: -0.6 * z, fontFamily: head, fontWeight: 700 }}>Crack Card</div>
        {s.since && <div style={{ position: "absolute", left: 128 * z, top: 101 * z, display: "flex", flexDirection: "column", fontSize: 16 * z, lineHeight: 1.3 }}><span>On X since</span><span style={{ fontFamily: head, fontWeight: 700 }}>{String(s.since)}</span></div>}
        <div style={{ position: "absolute", left: 40 * z, top: 172 * z, fontSize: 128 * z, lineHeight: 1, letterSpacing: -6 * z, fontFamily: head, fontWeight: 700 }}>{String(s.score)}</div>
        <div style={{ position: "absolute", left: 44 * z, top: 300 * z, fontSize: 22 * z, lineHeight: 1 }}>Ink Credit Score</div>
        <div style={{ position: "absolute", left: 44 * z, top: 346 * z, width: 340 * z, fontSize: (handle.length > 13 ? 22 : 26) * z, lineHeight: 1.1, fontWeight: 700, fontFamily: head, letterSpacing: -0.5 * z, whiteSpace: "nowrap" }}>{handle}</div>
        <div style={{ position: "absolute", right: 42 * z, top: 322 * z, display: "flex", flexDirection: "column", alignItems: "flex-end", textShadow: `0 0 ${8 * z}px #0c0320` }}>
          <div style={{ fontSize: 26 * z, lineHeight: 1.15, fontFamily: head, fontWeight: 700, letterSpacing: -0.5 * z }}>{stage(s.score).name}</div>
          <div style={{ fontSize: 19 * z, lineHeight: 1.4 }}>{s.title}</div>
        </div>
        <div style={{ position: "absolute", left: p.x * z, top: p.y * z, width: p.size * z, height: p.size * z, display: "flex", alignItems: "center", justifyContent: "center", borderRadius: 26 * z, overflow: "hidden", border: `${4 * z}px solid #ffd98a`, background: "#1e0f38", fontFamily: head, fontWeight: 700, fontSize: 84 * z }}>
          {face ? <img alt="" src={face} width={p.size * z} height={p.size * z} style={{ objectFit: "cover" }} /> : s.h.slice(0, 1).toUpperCase()}
        </div>
      </div>
      <div style={{ position: "absolute", left: 0, right: 0, bottom: 24 * k, display: "flex", justifyContent: "center", alignItems: "baseline", fontSize: 25 * k }}>
        <span style={{ fontFamily: head, fontWeight: 700, letterSpacing: -0.5 * k }}>What&apos;s yours?</span>
        <span style={{ marginLeft: 16 * k, color: "#cbb4ff" }}>proofofreal.app/inkubator</span>
      </div>
    </div>,
    { width: 1200 * k, height: 630 * k, fonts: f.length ? f : undefined },
  );
}
