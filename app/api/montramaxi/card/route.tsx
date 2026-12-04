// Montra Maxi Test card (1200x630 PNG). With ?r=<signed result> it is that person's card (PFP, score, title);
// without it, the test's promo card. Used as the page's X/OG image and for "Download card".
import { ImageResponse } from "next/og";
import { TIERS, tierByKey, type Result } from "../../../montramaxi/_lib/maxi";
import { verify } from "../../../montramaxi/_lib/sign";

export const runtime = "nodejs";

const W = 1200, H = 630;
const fontCache = new Map<string, Promise<ArrayBuffer | null>>();
/** A Google font, subset to the text drawn (the CSS API serves TrueType to plain fetches). */
function font(family: string, text: string) {
  const k = `${family}|${text}`;
  if (!fontCache.has(k)) {
    if (fontCache.size > 200) fontCache.clear();
    fontCache.set(k, (async () => {
      const css = await fetch(`https://fonts.googleapis.com/css2?family=${family}&text=${encodeURIComponent(text)}`, { signal: AbortSignal.timeout(6000) }).then((r) => r.text());
      const url = css.match(/src: url\((.+?)\) format\('(opentype|truetype)'\)/)?.[1];
      return url ? fetch(url, { signal: AbortSignal.timeout(6000) }).then((r) => r.arrayBuffer()) : null;
    })().catch(() => null));
  }
  return fontCache.get(k)!;
}

const BG = "radial-gradient(900px 520px at 85% 0%, rgba(255,47,160,.38), transparent 70%), radial-gradient(700px 500px at 0% 100%, rgba(124,58,237,.45), transparent 70%), #0B0614";
const PARTS = ["", "", "X reach", "$MONTRA", "$EARLY", "Bags", "$MOAN"];

function Meter({ s }: { s: number }) {
  const tiers = [...TIERS].reverse();
  return (
    <div style={{ display: "flex", gap: 8, width: "100%" }}>
      {tiers.map((t) => {
        const on = s >= t.min;
        return <div key={t.key} style={{ display: "flex", flex: 1, height: 18, borderRadius: 9, background: on ? t.color : "rgba(255,255,255,.12)", boxShadow: on ? `0 0 18px ${t.color}` : "none" }} />;
      })}
    </div>
  );
}

function Personal({ r }: { r: Result }) {
  const t = tierByKey(r.t)!;
  const chips = r.p.map((db, i) => ({ label: PARTS[i], db })).filter((c) => c.label && c.db > 0);
  const pfp = r.a ? `https://pbs.twimg.com/profile_images/${r.a}` : null;
  return (
    <div style={{ display: "flex", width: W, height: H, background: BG, color: "#fff", padding: "44px 56px", flexDirection: "column", fontFamily: "Inter" }}>
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
        <div style={{ display: "flex", padding: "8px 18px", borderRadius: 999, background: "rgba(255,255,255,.1)", fontSize: 24, letterSpacing: 3, fontFamily: "Anton" }}>🔊 MONTRA MAXI TEST</div>
        <div style={{ display: "flex", fontSize: 22, color: "rgba(255,255,255,.7)" }}>proofofreal.app/montramaxi</div>
      </div>
      <div style={{ display: "flex", flex: 1, alignItems: "center", gap: 56 }}>
        <div style={{ display: "flex", flexDirection: "column", alignItems: "center", width: 340 }}>
          <div style={{ display: "flex", padding: 14, borderRadius: 999, border: `4px solid ${t.color}`, boxShadow: `0 0 60px ${t.color}` }}>
            <div style={{ display: "flex", padding: 10, borderRadius: 999, border: "3px solid rgba(255,255,255,.25)" }}>
              {pfp
                ? <img src={pfp} width={240} height={240} style={{ borderRadius: 999, objectFit: "cover" }} alt="" />
                : <div style={{ display: "flex", width: 240, height: 240, borderRadius: 999, background: "linear-gradient(135deg,#FF2FA0,#7C3AED)", alignItems: "center", justifyContent: "center", fontSize: 110 }}>😮‍💨</div>}
            </div>
          </div>
          <div style={{ display: "flex", marginTop: 22, fontSize: 34, fontWeight: 800, maxWidth: 340, overflow: "hidden" }}>{r.n}</div>
          <div style={{ display: "flex", fontSize: 26, color: "rgba(255,255,255,.7)" }}>@{r.h}</div>
        </div>
        <div style={{ display: "flex", flexDirection: "column", flex: 1 }}>
          <div style={{ display: "flex", fontSize: 26, letterSpacing: 4, color: "rgba(255,255,255,.7)", fontFamily: "Anton" }}>MOAN LEVEL</div>
          <div style={{ display: "flex", alignItems: "flex-end", lineHeight: 1 }}>
            <div style={{ display: "flex", fontFamily: "Anton", fontSize: 190, color: "#FFE14D", textShadow: "0 0 40px rgba(255,225,77,.55)" }}>{r.s}</div>
            <div style={{ display: "flex", fontFamily: "Anton", fontSize: 72, marginLeft: 12, marginBottom: 18, color: "#FFE14D" }}>dB</div>
          </div>
          <div style={{ display: "flex", fontFamily: "Anton", fontSize: 60, color: t.color, marginTop: 4 }}>{t.name.toUpperCase()} {t.emoji}</div>
          <div style={{ display: "flex", fontSize: 26, color: "rgba(255,255,255,.85)", marginTop: 6, marginBottom: 20 }}>{t.line}</div>
          <Meter s={r.s} />
          {/* One row always: with 4+ boosts the chips get smaller and drop "dB" so they don't run into the footer. */}
          <div style={{ display: "flex", gap: chips.length > 3 ? 8 : 10, marginTop: 18 }}>
            {chips.map((c) => <div key={c.label} style={{ display: "flex", padding: chips.length > 3 ? "5px 10px" : "6px 14px", borderRadius: 999, background: "rgba(255,255,255,.1)", fontSize: chips.length > 3 ? 18 : 22, fontWeight: 800, whiteSpace: "nowrap" }}>{c.label} +{c.db}{chips.length > 3 ? "" : " dB"}</div>)}
          </div>
        </div>
      </div>
      <div style={{ display: "flex", justifyContent: "space-between", fontSize: 24, color: "rgba(255,255,255,.75)" }}>
        <div style={{ display: "flex" }}>How loud do you MOAN for $MONTRA?</div>
        <div style={{ display: "flex", fontWeight: 800, color: "#FF5FCB" }}>$MOAN · @mememaxxers</div>
      </div>
    </div>
  );
}

function Promo() {
  return (
    <div style={{ display: "flex", width: W, height: H, background: BG, color: "#fff", padding: "56px 64px", flexDirection: "column", justifyContent: "space-between", fontFamily: "Inter" }}>
      <div style={{ display: "flex", padding: "8px 18px", borderRadius: 999, background: "rgba(255,255,255,.1)", fontSize: 26, letterSpacing: 3, fontFamily: "Anton", alignSelf: "flex-start" }}>🔊 MONTRA MAXI TEST</div>
      <div style={{ display: "flex", flexDirection: "column" }}>
        <div style={{ display: "flex", fontFamily: "Anton", fontSize: 120, lineHeight: 1.02 }}>HOW LOUD DO YOU</div>
        <div style={{ display: "flex", fontFamily: "Anton", fontSize: 120, lineHeight: 1.02 }}>
          <span style={{ color: "#FF2FA0" }}>MOAN</span><span style={{ marginLeft: 26 }}>FOR</span><span style={{ marginLeft: 26, color: "#FFE14D" }}>MONTRA?</span>
        </div>
        <div style={{ display: "flex", fontSize: 32, color: "rgba(255,255,255,.8)", marginTop: 16 }}>Your X + your bags → your moan level in dB, from ASMR Moaner to Moaner Addict.</div>
      </div>
      <div style={{ display: "flex", flexDirection: "column", gap: 18 }}>
        <Meter s={999} />
        <div style={{ display: "flex", justifyContent: "space-between", fontSize: 26, color: "rgba(255,255,255,.75)" }}>
          <div style={{ display: "flex" }}>proofofreal.app/montramaxi</div>
          <div style={{ display: "flex", fontWeight: 800, color: "#FF5FCB" }}>$MOAN · @mememaxxers</div>
        </div>
      </div>
    </div>
  );
}

export async function GET(req: Request) {
  const token = new URL(req.url).searchParams.get("r");
  const r = verify(token);
  const text = r
    ? `🔊MONTRA MAXI TEST MOAN LEVEL dB0123456789 ${tierByKey(r.t)!.name.toUpperCase()}`
    : "🔊MONTRA MAXI TEST HOW LOUD DO YOU MOAN FOR?";
  const body = r ? `${r.n} @${r.h} ${tierByKey(r.t)!.line} X reach$MONTRA$EARLYBags+0123456789 dB How loud do you MOAN for $MONTRA?$MOAN · @mememaxxers proofofreal.app/montramaxi`
    : "Your X + your bags → your moan level in dB, from ASMR Moaner to Moaner Addict. proofofreal.app/montramaxi $MOAN · @mememaxxers";
  const [anton, inter] = await Promise.all([font("Anton", text), font("Inter:wght@800", body)]);
  const fonts = [
    ...(anton ? [{ name: "Anton", data: anton, weight: 400 as const, style: "normal" as const }] : []),
    ...(inter ? [{ name: "Inter", data: inter, weight: 800 as const, style: "normal" as const }] : []),
  ];
  return new ImageResponse(r ? <Personal r={r} /> : <Promo />, {
    width: W, height: H, emoji: "twemoji", fonts: fonts.length ? fonts : undefined,
    headers: { "Cache-Control": r ? "public, max-age=31536000, immutable" : "public, max-age=3600, s-maxage=86400" },
  });
}
