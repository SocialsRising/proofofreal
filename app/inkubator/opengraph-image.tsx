/* The picture X and chat apps show when someone shares the page. */
import { ImageResponse } from "next/og";
import { cardSvg } from "./_lib/cracks";
import { fonts, svgUrl } from "./_lib/draw";

export const runtime = "nodejs";
export const alt = "Inkubator, the experimental onchain hub of Ink. Get your Ink Credit Score and apply for the free Inkubator Card mint.";
export const size = { width: 1200, height: 630 };
export const contentType = "image/png";

export default async function Image() {
  const f = (await fonts()).filter((x) => x.name === "Unbounded");
  return new ImageResponse(
    <div style={{ width: "100%", height: "100%", display: "flex", alignItems: "center", justifyContent: "space-between", background: "#000", color: "#f6f1ff", padding: "0 60px 0 64px", fontFamily: f.length ? "Unbounded" : undefined }}>
      <div style={{ display: "flex", flexDirection: "column", width: 520 }}>
        <div style={{ fontSize: 54, lineHeight: 1.14, letterSpacing: -2 }}>What&apos;s your Ink Credit Score?</div>
        <div style={{ fontSize: 28, lineHeight: 1.4, color: "#cbb4ff", marginTop: 32 }}>Scan yourself, get your card</div>
      </div>
      <img alt="" width={520} height={336} src={svgUrl(cardSvg("inkubator", 78))} style={{ transform: "rotate(-7deg)" }} />
    </div>,
    { ...size, fonts: f.length ? f : undefined },
  );
}
