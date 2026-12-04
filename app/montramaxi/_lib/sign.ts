import "server-only";
/* Signed share links for the Montra Maxi Test, so a posted card can't be edited into a fake score.
   Key: MONTRAMAXI_SECRET, else derived from CRON_SECRET (already set on Vercel); a fixed key only in local dev. */
import { createHmac, timingSafeEqual } from "node:crypto";
import { TIERS, type Result } from "./maxi";

function key() {
  const k = process.env.MONTRAMAXI_SECRET || process.env.CRON_SECRET || (process.env.NODE_ENV !== "production" ? "local-dev-only" : "");
  return k ? createHmac("sha256", k).update("montramaxi-v1").digest() : null;
}
const b64 = (b: Buffer) => b.toString("base64url");

export function sign(r: Result): string | null {
  const k = key();
  if (!k) return null;
  const body = b64(Buffer.from(JSON.stringify(r)));
  return `${body}.${b64(createHmac("sha256", k).update(body).digest().subarray(0, 16))}`;
}

export function verify(token: string | undefined | null): Result | null {
  const k = key();
  if (!k || !token || token.length > 1200) return null;
  const [body, sig] = token.split(".");
  if (!body || !sig) return null;
  const want = createHmac("sha256", k).update(body).digest().subarray(0, 16);
  let got: Buffer;
  try { got = Buffer.from(sig, "base64url"); } catch { return null; }
  if (got.length !== want.length || !timingSafeEqual(got, want)) return null;
  try {
    const r = JSON.parse(Buffer.from(body, "base64url").toString("utf8")) as Result;
    if (r.v !== 1 || !/^[A-Za-z0-9_]{1,15}$/.test(r.h) || typeof r.s !== "number" || !TIERS.some((t) => t.key === r.t)) return null;
    if (r.a && !/^\d+\/[A-Za-z0-9_-]+_400x400\.(jpg|jpeg|png)$/.test(r.a)) r.a = "";
    if (r.q != null && !(Number.isInteger(r.q) && r.q >= 1 && r.q <= 100)) delete r.q;
    return r;
  } catch { return null; }
}
