// Coin logo upload from the launch form. The page shrinks images to 512px first, so real ones are small. A logo that
// never gets launched is deleted after 2 days.
import { createHash } from "node:crypto";
import { bad, limited, ok, sameOrigin } from "../../../inkubator/_lib/guard";
import { LAUNCH_OPEN } from "../../../inkubator/_lib/config";
import { K, LOGO_TTL, kv, storeOn } from "../../../inkubator/_lib/store";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
const MAX = 300_000;

/** Checks the bytes really are an image we allow. SVG is left out because it can carry scripts. */
function kind(b: Uint8Array) {
  const at = (o: number, ...xs: number[]) => xs.every((x, i) => b[o + i] === x);
  if (at(0, 0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a)) return "image/png";
  if (at(0, 0xff, 0xd8, 0xff)) return "image/jpeg";
  if (at(0, 0x52, 0x49, 0x46, 0x46) && at(8, 0x57, 0x45, 0x42, 0x50)) return "image/webp";
  return null;
}

export async function POST(req: Request) {
  if (!sameOrigin(req)) return bad("Upload from the launch form.", 403);
  if (!LAUNCH_OPEN) return bad("Coin launches aren't open yet.", 403);
  if (!storeOn()) return bad("Logo uploads aren't connected yet.", 503);
  if (Number(req.headers.get("content-length") ?? 0) > MAX) return bad("That image is too big.", 413);
  try {
    if (await limited(req, "logo", 15)) return bad("Too many uploads. Wait ten minutes and try again.", 429);
    const bytes = new Uint8Array(await req.arrayBuffer());
    if (bytes.length > MAX) return bad("That image is too big.", 413);
    const type = kind(bytes);
    if (!type) return bad("Use a PNG, JPEG or WebP image.");
    const id = createHash("sha256").update(bytes).digest("hex").slice(0, 32);
    const fresh = await kv<string | null>("SET", K.logo(id), `${type}|${Buffer.from(bytes).toString("base64")}`, "EX", LOGO_TTL, "NX");
    // Same picture uploaded before: give it another 2 days, unless a launched coin already keeps it for good.
    if (fresh !== "OK" && Number(await kv("TTL", K.logo(id))) > 0) await kv("EXPIRE", K.logo(id), LOGO_TTL);
    return ok({ id });
  } catch { return bad("The upload didn't go through. Try again.", 500); }
}
