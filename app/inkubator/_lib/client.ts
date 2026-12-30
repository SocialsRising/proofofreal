/* Browser helpers: funnel beacon, API calls, logo shrinking and the default egg logo. */

import { cleanHandle } from "./launch";

const BEACON = "https://www.socialsengine.io/api/t";
const sent = new Set<string>();
/** Tells the daily funnel report a step happened, at most once per page load. Sends no personal data. */
export function beacon(step: "view" | "post_click" | "discord_click" | "crack_click" | "mint_click" | "article_click" | "card_view" | "launch_review" | "launch_sign") {
  if (sent.has(step) || typeof navigator === "undefined" || location.hostname !== "proofofreal.app") return;
  sent.add(step);
  try { navigator.sendBeacon(BEACON, JSON.stringify({ app: "inkubator", step })); } catch {}
}

const REF = "inkb-ref";
/** The X username from an invite link (?ref=name), remembered so it survives a reload or a wallet app. */
export function invitedBy(): string {
  try {
    const link = cleanHandle(new URLSearchParams(location.search).get("ref") ?? "");
    if (link) localStorage.setItem(REF, link);
    return link ?? cleanHandle(localStorage.getItem(REF) ?? "") ?? "";
  } catch { return ""; }
}

export async function api<T>(path: string, data?: unknown, method = "POST"): Promise<T> {
  let r: Response;
  try { r = await fetch(`/api/inkubator/${path}`, data === undefined ? { method: "GET" } : { method, headers: { "content-type": "application/json" }, body: JSON.stringify(data) }); }
  catch { throw new Error("No connection. Check your internet and try again."); }
  const j = (await r.json().catch(() => null)) as (T & { error?: string }) | null;
  if (!r.ok || !j) throw new Error(j?.error ?? "Something broke on our side. Try again in a minute.");
  return j;
}

const SIZE = 512;
const toBlob = (c: HTMLCanvasElement, type: string, q: number) => new Promise<Blob | null>((r) => c.toBlob(r, type, q));
async function pack(c: HTMLCanvasElement) {
  // Safari can't write WebP and falls back to PNG, which can be large, so try JPEG next.
  for (const [type, q] of [["image/webp", 0.88], ["image/jpeg", 0.88], ["image/jpeg", 0.7]] as const) {
    const b = await toBlob(c, type, q);
    if (b && b.type === type && b.size < 280_000) return b;
  }
  throw new Error("That image is too detailed to shrink. Try another one.");
}
function board() {
  const c = document.createElement("canvas"); c.width = c.height = SIZE;
  const g = c.getContext("2d");
  if (!g) throw new Error("Your browser can't edit images. Try another browser.");
  return { c, g };
}
/** Crops a picked image to a square and shrinks it to 512px. This also drops hidden data such as photo location. */
export async function shrink(file: File): Promise<Blob> {
  if (!/^image\/(png|jpeg|webp|gif)$/.test(file.type) || file.size > 15_000_000) throw new Error("Pick a PNG, JPEG, WebP or GIF under 15 MB.");
  const img = await createImageBitmap(file).catch(() => null);
  if (!img) throw new Error("That image won't open. Try another one.");
  const { c, g } = board(), s = Math.min(img.width, img.height);
  g.fillStyle = "#12081f"; g.fillRect(0, 0, SIZE, SIZE);
  g.imageSmoothingQuality = "high";
  g.drawImage(img, (img.width - s) / 2, (img.height - s) / 2, s, s, 0, 0, SIZE, SIZE);
  return pack(c);
}

const TINTS = [["#8f5bff", "#2a0f66"], ["#c86bff", "#4a126b"], ["#6f7bff", "#1b1a6b"], ["#ff7bd1", "#5d1257"], ["#5fb2ff", "#133a75"], ["#ffb938", "#7a3a0a"]];
export const EGG = "M160 12C245 12 300 140 300 236C300 330 238 388 160 388C82 388 20 330 20 236C20 140 75 12 160 12Z";
/** The logo a coin gets when nobody picks one: an egg with the ticker's first letter. Same ticker, same egg. */
export function drawEgg(c: HTMLCanvasElement, ticker: string) {
  const g = c.getContext("2d"); if (!g) return;
  let n = 7; for (const ch of ticker) n = (n * 31 + ch.charCodeAt(0)) >>> 0;
  const [hi, lo] = TINTS[n % TINTS.length], s = c.width / 512;
  g.setTransform(s, 0, 0, s, 0, 0);
  g.fillStyle = "#0b0316"; g.fillRect(0, 0, 512, 512);
  g.save(); g.translate(256, 256); g.rotate((((n >> 4) % 21) - 10) * Math.PI / 180); g.scale(1.12, 1.12); g.translate(-160, -204);
  const f = g.createRadialGradient(110, 110, 10, 160, 220, 260); f.addColorStop(0, hi); f.addColorStop(1, lo);
  g.fillStyle = f; g.fill(new Path2D(EGG));
  g.fillStyle = "rgba(255,255,255,.22)"; g.beginPath(); g.ellipse(100, 120, 20, 44, 0.45, 0, 7); g.fill();
  g.restore();
  const letter = ticker.slice(0, 1);
  if (letter) { g.fillStyle = "#fff"; g.font = "700 176px Unbounded, system-ui, sans-serif"; g.textAlign = "center"; g.textBaseline = "middle"; g.fillText(letter, 256, 284); }
}
export async function eggBlob(ticker: string) { const { c } = board(); drawEgg(c, ticker); return pack(c); }

export const compact = (n: number) => n.toLocaleString("en-US", { notation: n >= 10_000 ? "compact" : "standard", maximumFractionDigits: n >= 10_000 ? 1 : 0 });
export const usd = (n: number) => `$${compact(n)}`;
export const eth = (wei: bigint) => { const n = Number(wei) / 1e18; return `${n.toLocaleString("en-US", { maximumFractionDigits: n < 0.01 ? 5 : 3 })}\u00a0ETH`; };
/** A wallet error in plain words. */
export function plainError(e: unknown): string {
  const x = e as { shortMessage?: string; message?: string; name?: string; code?: number; cause?: { code?: number } };
  const m = `${x?.shortMessage ?? ""} ${x?.message ?? ""}`;
  if (x?.code === 4001 || x?.cause?.code === 4001 || /reject|denied|cancell?ed/i.test(m)) return "You cancelled it in your wallet. Nothing was sent.";
  if (/insufficient funds|exceeds the balance/i.test(m)) return "This wallet doesn't have enough ETH on Ink for that.";
  if (/chain|network/i.test(m) && /switch|unsupported|match|unrecognized/i.test(m)) return "Switch your wallet to the Ink network, then try again.";
  if (/timed? ?out|fetch|http request/i.test(m)) return "Ink didn't answer in time. Try again in a minute.";
  return x?.shortMessage?.slice(0, 160) || "That didn't work. Try again.";
}
