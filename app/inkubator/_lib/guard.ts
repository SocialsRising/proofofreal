import "server-only";
import { createHash, timingSafeEqual } from "node:crypto";
import { NextResponse } from "next/server";
import { kvMany, sha } from "./store";

const NO_STORE = { "Cache-Control": "private, no-store" };
export const bad = (error: string, status = 400) => NextResponse.json({ error }, { status, headers: NO_STORE });
export const ok = (body: unknown) => NextResponse.json(body, { headers: NO_STORE });

/** Stops other websites from posting here with a visitor's browser. */
export function sameOrigin(req: Request) {
  const origin = req.headers.get("origin"), host = req.headers.get("x-forwarded-host") ?? req.headers.get("host");
  if (!origin || !host) return false;
  try { return new URL(origin).host === host; } catch { return false; }
}
/** Whether the request carries the team key: "Authorization: Bearer <INKUBATOR_SECRET, or CRON_SECRET>". */
export function isTeam(req: Request) {
  const want = process.env.INKUBATOR_SECRET || process.env.CRON_SECRET || "", got = (req.headers.get("authorization") ?? "").replace(/^Bearer\s+/i, "");
  if (!want || !got) return false;
  const h = (s: string) => createHash("sha256").update(s).digest();
  return timingSafeEqual(h(got), h(want));
}
/** The caller's address, hashed. An IPv6 /64 counts as one address. */
export function caller(req: Request) {
  const ip = ((req.headers.get("x-forwarded-for") ?? "").split(",")[0] || req.headers.get("x-real-ip") || "local").trim().toLowerCase();
  if (!ip.includes(":")) return sha(`inkb|${ip}`).slice(0, 24);
  const [head, tail = ""] = ip.split("::");
  const h = head ? head.split(":") : [], t = tail ? tail.split(":") : [];
  const groups = [...h, ...Array(Math.max(0, 8 - h.length - t.length)).fill("0"), ...t].slice(0, 4).map((g) => g.replace(/^0+(?=.)/, ""));
  return sha(`inkb|${groups.join(":")}`).slice(0, 24);
}
/** True once this address has made more than `max` of these requests in the current 10 minutes. */
export async function limited(req: Request, what: string, max: number) {
  const k = `inkb:rl:${what}:${caller(req)}:${Math.floor(Date.now() / 600_000)}`;
  const [n] = await kvMany([["INCR", k], ["EXPIRE", k, 660]]);
  return Number(n) > max;
}
/** Reads a small JSON body, or null if it's too big or not an object. */
export async function body(req: Request, max = 8_000): Promise<Record<string, unknown> | null> {
  if (Number(req.headers.get("content-length") ?? 0) > max) return null;
  try {
    const t = await req.text();
    if (t.length > max) return null;
    const j = JSON.parse(t);
    return j && typeof j === "object" && !Array.isArray(j) ? j : null;
  } catch { return null; }
}
export const str = (v: unknown) => (typeof v === "string" ? v.trim() : "");
export const isKey = (v: string) => /^[0-9a-f]{48}$/.test(v);
