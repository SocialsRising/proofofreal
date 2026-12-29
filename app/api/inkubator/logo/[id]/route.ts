// Serves a coin logo. Hookit, wallets and explorers load it from here, so the address never changes.
import { LOGO_ID } from "../../../../inkubator/_lib/launch";
import { K, kv, storeOn } from "../../../../inkubator/_lib/store";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(_: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const none = (status: number) => new Response(null, { status, headers: { "Cache-Control": "no-store" } });
  if (!LOGO_ID.test(id) || !storeOn()) return none(404);
  try {
    const v = await kv<string | null>("GET", K.logo(id)), cut = v?.indexOf("|") ?? -1;
    if (!v || cut < 0) return none(404);
    return new Response(new Uint8Array(Buffer.from(v.slice(cut + 1), "base64")), { headers: { "Content-Type": v.slice(0, cut), "Cache-Control": "public, max-age=31536000, s-maxage=31536000, immutable", "Access-Control-Allow-Origin": "*", "Cross-Origin-Resource-Policy": "cross-origin" } });
  } catch { return none(503); }
}
