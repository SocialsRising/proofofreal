// Crack Card application: scans the X handle, wallets and older Ink posts, scores them and saves the application until the
// person posts (5 days). Nothing here is public: only the browser holding the key gets the result back.
import { cleanText } from "../../../inkubator/_lib/launch";
import { applyClosed } from "../../../inkubator/_lib/config";
import { BOOSTS, PAST_MAX, type BoostKey } from "../../../inkubator/_lib/score";
import { build, commit, load, newKey, savePending, signedBy, view, withdraw } from "../../../inkubator/_lib/apply";
import { fits, isEvm } from "../../../inkubator/_lib/ink";
import { bad, body, caller, isKey, limited, ok, sameOrigin, str } from "../../../inkubator/_lib/guard";
import { count, storeOn } from "../../../inkubator/_lib/store";
import { cleanHandle, postId } from "../../../inkubator/_lib/x";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 30;

export async function POST(req: Request) {
  if (!sameOrigin(req)) return bad("Apply from the Inkubator page.", 403);
  if (!storeOn()) return bad("Applications aren't open yet.", 503);
  if (applyClosed()) return bad("Applications are closed. If you locked a spot, it's saved.", 403);
  const b = await body(req);
  if (!b) return bad("That didn't come through. Reload the page and try again.");
  const handle = cleanHandle(str(b.x));
  if (!handle) return bad("Enter your X handle, like @inkonchain.");
  const wallet = str(b.wallet);
  if (!wallet) return bad("Add your main wallet. It starts with 0x.");
  if (!isEvm(wallet)) return bad("That wallet address doesn't look right. It starts with 0x and has 42 characters.");
  const given = (b.boosts && typeof b.boosts === "object" ? b.boosts : {}) as Record<string, unknown>;
  const boosts: Partial<Record<BoostKey, string>> = {};
  for (const x of BOOSTS) {
    const a = str(given[x.key]);
    if (!a) continue;
    boosts[x.key] = a;
  }
  const links = str(b.past).split(/[\s,]+/).filter(Boolean), ids = links.map(postId);
  if (ids.includes(null)) return bad("One of your post links doesn't look right. They look like x.com/you/status/123.");
  const past = [...new Set(ids as string[])];
  if (past.length > PAST_MAX) return bad(`Add up to ${PAST_MAX} post links.`);
  const say = (k: string) => cleanText(str(b[k]), 280);
  const named = str(b.ref), ref = named ? cleanHandle(named) : "";
  if (ref === null) return bad("That referrer doesn't look like an X username. Fix it or leave it empty.");
  if (ref.toLowerCase() === handle.toLowerCase()) return bad("You can't refer yourself. Name someone else or leave it empty.");
  try {
    if (await limited(req, "apply", 20)) return bad("Too many tries. Wait ten minutes and try again.", 429);
    let key = str(b.key);
    const prev = isKey(key) ? await load(key, handle) : null;
    if (!prev) key = newKey();
    // Early applications could use a Solana wallet for Pump.fun or a Fomo name. Those stay as they are.
    const odd = BOOSTS.find((x) => boosts[x.key] && !fits(x.key, boosts[x.key]!) && boosts[x.key] !== prev?.app.boosts[x.key]?.w);
    if (odd) return bad(`That ${odd.name} wallet doesn't look right. ${odd.key === "fomo" ? "Use a wallet address, 0x or Solana." : "It starts with 0x and has 42 characters."}`);
    // A wallet stays signed for while it doesn't change. A new one needs its own signature.
    let signed = !!prev?.app.signed && prev.app.w === wallet.toLowerCase();
    if (str(b.sig)) {
      if (!(await signedBy(handle, wallet as `0x${string}`, str(b.sig), str(b.issued)))) return bad("That signature didn't match the wallet. Sign again.");
      signed = true;
    }
    const r = await build({ handle, wallet, signed, boosts, past, idea: say("idea"), joke: say("joke"), story: say("story"), notes: say("notes"), ref: b.ref === undefined ? prev?.app.ref ?? "" : ref }, prev?.app ?? null, key);
    if ("error" in r) return bad(r.error, r.status);
    if (prev?.in) {
      const c = await commit(r.app);
      if ("error" in c) return bad(c.error, 409);
    } else await savePending(key, r.app, caller(req));
    if (!prev) await count("scan");
    if (r.app.signed && !prev?.app.signed) await count("wallet");
    if (r.app.parts.boost + r.app.parts.past > (prev?.app.parts.boost ?? 0) + (prev?.app.parts.past ?? 0)) await count("boost");
    return ok({ key, app: await view(r.app, !!prev?.in, caller(req)) });
  } catch (e) {
    console.error("inkubator apply", (e as Error).message);
    return bad("Something broke on our side. Try again in a minute.", 500);
  }
}

/** Take an application back: deletes it and frees its wallets. */
export async function DELETE(req: Request) {
  if (!sameOrigin(req) || !storeOn()) return bad("Not available.", 403);
  const b = await body(req), key = str(b?.key), handle = cleanHandle(str(b?.x));
  if (!isKey(key) || !handle) return bad("No application found in this browser.", 404);
  try {
    const got = await load(key, handle);
    if (!got?.in) return bad("No application found in this browser.", 404);
    await withdraw(got.app);
    return ok({ ok: true });
  } catch { return bad("Something broke on our side. Try again in a minute.", 500); }
}
