/* The picture X and chat apps show when someone shares the page. */
import { ImageResponse } from "next/og";
import { EGG } from "./_lib/client";

export const runtime = "nodejs";
export const alt = "Inkubator, the experimental onchain hub of Ink. Crack Pass applications are open.";
export const size = { width: 1200, height: 630 };
export const contentType = "image/png";

const CRACKS = ["M160 120L146 150L170 172L150 204L166 226", "M166 226L196 238L206 268L236 276L246 304", "M150 204L118 214L108 244L78 250L64 282", "M170 172L204 160L218 130L248 142"];
const egg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 320 400" width="432" height="540"><defs><radialGradient id="b" cx=".34" cy=".26" r=".9"><stop offset="0" stop-color="#6a35db"/><stop offset=".45" stop-color="#32137a"/><stop offset="1" stop-color="#0c0320"/></radialGradient></defs><path d="${EGG}" fill="url(#b)" stroke="#8a55ff" stroke-width="4"/>${CRACKS.map((d) => `<path d="${d}" fill="none" stroke="#f6b026" stroke-opacity=".28" stroke-width="16" stroke-linejoin="round" stroke-linecap="round"/><path d="${d}" fill="none" stroke="#ffd98a" stroke-width="5" stroke-linejoin="round" stroke-linecap="round"/>`).join("")}</svg>`;

/** The page's headline font, from Google Fonts. Falls back to the built-in font if it can't be reached. */
async function font() {
  try {
    const css = await fetch("https://fonts.googleapis.com/css2?family=Unbounded:wght@700", { signal: AbortSignal.timeout(5000) }).then((r) => r.text());
    const url = css.match(/src: url\((https:\/\/fonts\.gstatic\.com\/[^)]+\.(?:ttf|otf|woff))\)/)?.[1];
    return url ? await fetch(url, { signal: AbortSignal.timeout(5000) }).then((r) => r.arrayBuffer()) : null;
  } catch { return null; }
}

export default async function Image() {
  const data = await font();
  return new ImageResponse(
    <div style={{ width: "100%", height: "100%", display: "flex", alignItems: "center", justifyContent: "space-between", background: "#000", color: "#f6f1ff", padding: "0 56px 0 72px", fontFamily: data ? "Unbounded" : undefined }}>
      <div style={{ display: "flex", flexDirection: "column", width: 640 }}>
        <div style={{ fontSize: 54, lineHeight: 1.14, letterSpacing: -2 }}>The experimental onchain hub of Ink</div>
        <div style={{ fontSize: 28, lineHeight: 1.4, color: "#cbb4ff", marginTop: 32 }}>Crack Pass applications are open</div>
      </div>
      <img alt="" width={432} height={540} src={`data:image/svg+xml;base64,${Buffer.from(egg).toString("base64")}`} />
    </div>,
    { ...size, fonts: data ? [{ name: "Unbounded", data, weight: 700, style: "normal" }] : undefined },
  );
}
