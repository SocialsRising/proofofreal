/* The picture X and chat apps show when someone shares the vision. */
import { ImageResponse } from "next/og";
import { cardSvg } from "../_lib/cracks";
import { fonts, svgUrl } from "../_lib/draw";

export const runtime = "nodejs";
export const alt = "The future is written in Ink. One ecosystem, endless experiments.";
export const size = { width: 1200, height: 630 };
export const contentType = "image/png";

export default async function Image() {
  const f = await fonts(), has = (n: string) => (f.some((x) => x.name === n) ? n : undefined);
  const glow = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1200 630" width="1200" height="630"><defs><radialGradient id="g" cx=".86" cy=".9" r=".8"><stop offset="0" stop-color="#7132f5" stop-opacity=".75"/><stop offset=".5" stop-color="#3a1590" stop-opacity=".3"/><stop offset="1" stop-color="#000" stop-opacity="0"/></radialGradient></defs><rect width="1200" height="630" fill="#000"/><rect width="1200" height="630" fill="url(#g)"/></svg>`;
  return new ImageResponse(
    <div style={{ width: "100%", height: "100%", display: "flex", position: "relative", overflow: "hidden", background: "#000", color: "#f6f1ff", fontFamily: has("Onest") }}>
      <img alt="" src={svgUrl(glow)} width={1200} height={630} style={{ position: "absolute", left: 0, top: 0 }} />
      <img alt="" width={620} height={401} src={svgUrl(cardSvg("inkonchain", 92))} style={{ position: "absolute", right: -70, bottom: -70, transform: "rotate(-9deg)" }} />
      <div style={{ position: "absolute", left: 64, top: 62, width: 1060, fontSize: 88, lineHeight: 1.08, letterSpacing: -4, fontFamily: has("Unbounded"), fontWeight: 700 }}>The future is written in Ink</div>
      <div style={{ position: "absolute", left: 68, bottom: 62, width: 480, display: "flex", flexDirection: "column", fontSize: 30, lineHeight: 1.4 }}><span style={{ color: "#cbb4ff" }}>One ecosystem, endless experiments.</span><span style={{ marginTop: 18 }}>proofofreal.app/inkubator</span></div>
    </div>,
    { ...size, fonts: f.length ? f : undefined },
  );
}
