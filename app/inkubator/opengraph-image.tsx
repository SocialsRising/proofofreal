/* The picture X and chat apps show when someone shares the page. */
import { ImageResponse } from "next/og";
import { CRACKS } from "./_lib/cracks";

export const runtime = "nodejs";
export const alt = "Inkubator, the experimental onchain hub of Ink. Get your Ink Credit Score and apply for the free Crack Card mint.";
export const size = { width: 1200, height: 630 };
export const contentType = "image/png";

const card = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="-4 -4 648 412" width="1040" height="672"><defs><linearGradient id="b" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#5a26c4"/><stop offset=".45" stop-color="#24104f"/><stop offset="1" stop-color="#0c0320"/></linearGradient><clipPath id="c"><rect width="640" height="404" rx="34"/></clipPath></defs><rect width="640" height="404" rx="34" fill="url(#b)" stroke="#8a55ff" stroke-width="4"/><rect x="44" y="96" width="78" height="58" rx="12" fill="#f6b026"/><g clip-path="url(#c)">${CRACKS.map(([, d]) => `<path d="${d}" fill="none" stroke="#f6b026" stroke-opacity=".28" stroke-width="16" stroke-linejoin="round" stroke-linecap="round"/><path d="${d}" fill="none" stroke="#ffd98a" stroke-width="5" stroke-linejoin="round" stroke-linecap="round"/>`).join("")}</g></svg>`;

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
    <div style={{ width: "100%", height: "100%", display: "flex", alignItems: "center", justifyContent: "space-between", background: "#000", color: "#f6f1ff", padding: "0 60px 0 64px", fontFamily: data ? "Unbounded" : undefined }}>
      <div style={{ display: "flex", flexDirection: "column", width: 520 }}>
        <div style={{ fontSize: 54, lineHeight: 1.14, letterSpacing: -2 }}>What&apos;s your Ink Credit Score?</div>
        <div style={{ fontSize: 28, lineHeight: 1.4, color: "#cbb4ff", marginTop: 32 }}>Apply for the free Crack Card</div>
      </div>
      <img alt="" width={520} height={336} src={`data:image/svg+xml;base64,${Buffer.from(card).toString("base64")}`} style={{ transform: "rotate(-7deg)" }} />
    </div>,
    { ...size, fonts: data ? [{ name: "Unbounded", data, weight: 700, style: "normal" }] : undefined },
  );
}
