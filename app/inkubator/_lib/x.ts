import "server-only";
/* Public X lookups (no X API key): vxtwitter first, fxtwitter as a backup. They only see what anyone can see. */
import type { Past, XStats } from "./score";

async function get(u: string): Promise<{ j: Record<string, unknown> | null; status: number }> {
  try {
    const r = await fetch(u, { signal: AbortSignal.timeout(7000), headers: { accept: "application/json" }, cache: "no-store" });
    return { j: r.ok ? await r.json().catch(() => null) : null, status: r.status };
  } catch { return { j: null, status: 0 }; }
}

export { cleanHandle } from "./launch";

export type Profile = { handle: string; name: string; avatar: string; x: XStats };
const num = (v: unknown) => (typeof v === "number" && Number.isFinite(v) && v >= 0 ? v : null);
const when = (v: unknown) => { const t = typeof v === "string" ? Date.parse(v) : NaN; return Number.isFinite(t) ? t : null; };
const pic = (v: unknown) => { const m = String(v ?? "").match(/^https:\/\/pbs\.twimg\.com\/profile_images\/(\d+\/[A-Za-z0-9_-]+?)(?:_normal|_bigger|_mini|_200x200|_400x400)?\.(jpg|jpeg|png)$/); return m ? `https://pbs.twimg.com/profile_images/${m[1]}_200x200.${m[2]}` : ""; };
const plain = (v: unknown) => String(v ?? "").replace(/[\u0000-\u001f\u202a-\u202e\u2066-\u2069]/g, "").slice(0, 50);
/** fxtwitter's user object, which also comes with every post. */
const fromFx = (u: Record<string, unknown> | undefined): Profile | null => typeof u?.screen_name === "string" ? { handle: u.screen_name, name: plain(u.name), avatar: pic(u.avatar_url), x: { created: when(u.joined), followers: num(u.followers), posts: num(u.tweets) } } : null;

const cache = new Map<string, { at: number; p: Profile }>();
/** The public profile, or null. These free services often only know accounts they've seen before, so null does not mean
    the account is missing: Ethos and the person's own post fill the gaps. */
export async function profile(handle: string): Promise<Profile | null> {
  const key = handle.toLowerCase(), hit = cache.get(key);
  if (hit && Date.now() - hit.at < 10 * 60_000) return hit.p;
  const [vx, fx] = await Promise.all([get(`https://api.vxtwitter.com/${handle}`), get(`https://api.fxtwitter.com/${handle}`)]);
  const u = vx.j;
  const p = typeof u?.screen_name === "string" && typeof u.followers_count === "number"
    ? { handle: u.screen_name, name: plain(u.name), avatar: pic(u.profile_image_url), x: { created: when(u.created_at), followers: num(u.followers_count), posts: num(u.tweet_count) } }
    : fromFx(fx.j?.user as Record<string, unknown> | undefined);
  if (!p || p.handle.toLowerCase() !== key) return null;
  if (cache.size > 2000) cache.clear();
  cache.set(key, { at: Date.now(), p });
  return p;
}

/** A post's id from an x.com link. */
export function postId(raw: string) {
  const m = raw.trim().match(/^(?:https?:\/\/)?(?:www\.|mobile\.)?(?:x|twitter)\.com\/(?:[A-Za-z0-9_]{1,15}|i(?:\/web)?)\/status(?:es)?\/(\d{5,20})(?:[/?#].*)?$/i);
  return m ? m[1] : null;
}
/** When X made this post id. Built into the id, so it can't be faked by a lookup service. */
export const postTime = (id: string) => Number(BigInt(id) >> BigInt(22)) + 1288834974657;

export type Post = { author: string; text: string; who: Profile | null; /** posts this one answers or quotes, null if neither lookup said */ to: string[] | null };
/** A public post, with its author's profile when the lookup includes it. */
export async function post(id: string): Promise<Post | null> {
  const [fx, vx] = await Promise.all([get(`https://api.fxtwitter.com/status/${id}`), get(`https://api.vxtwitter.com/i/status/${id}`)]);
  const t = fx.j?.tweet as { id?: string; author?: Record<string, unknown>; text?: string; raw_text?: { text?: string }; replying_to_status?: unknown; quote?: { id?: unknown } } | undefined, v = vx.j;
  const f = t && (t.id == null || String(t.id) === id) ? fromFx(t.author) : null;
  const vOk = typeof v?.user_screen_name === "string" && (v.tweetID == null || String(v.tweetID) === id) ? String(v.user_screen_name) : "";
  const sameV = vOk && (!f || vOk.toLowerCase() === f.handle.toLowerCase()), said = [...(f && "replying_to_status" in t! ? [t!.replying_to_status, t!.quote?.id] : []), ...(sameV && "replyingToID" in v! ? [v!.replyingToID, postId(String(v!.qrtURL ?? ""))] : [])];
  const to = said.length ? said.filter(Boolean).map(String) : null;
  if (f) return { author: f.handle, who: f, to, text: `${t!.text ?? ""}\n${t!.raw_text?.text ?? ""}${vOk.toLowerCase() === f.handle.toLowerCase() ? `\n${String(v!.text ?? "")}` : ""}` };
  return vOk ? { author: vOk, who: null, to, text: String(v!.text ?? "") } : null;
}
/** What's wrong with this post as proof, or null if it's good. */
export function checkPost(p: Post, id: string, want: { handle: string; /** only set when two people claim this account */ code: string; since: number; tag: string }): string | null {
  if (p.author.toLowerCase() !== want.handle.toLowerCase()) return `That post is by @${p.author.slice(0, 15)}. Post it from @${want.handle}.`;
  if (postTime(id) < want.since - 60_000) return "That post is older than your scan. Use the Post on X button to make a new one.";
  if (!new RegExp(`(^|[^A-Za-z0-9_])@${want.tag}(?![A-Za-z0-9_])`, "i").test(p.text)) return `That post doesn't tag @${want.tag}. Post again with the tag in it.`;
  if (!/crack|inkubator|ink credit/i.test(p.text)) return "That post doesn't mention the Inkubator Card. Use the Post on X button to make a new one.";
  if (want.code && !p.text.toUpperCase().includes(want.code)) return `Someone else scanned @${want.handle} too. To prove it's you, post again with ${want.code} in it.`;
  return null;
}

/** Whether a post is about Ink the chain, not tattoos. */
export const aboutInk = (t: string) => /inkonchain|inkubator|hookit|\bink\s?(chain|l2|network|mainnet|ecosystem|season)\b/i.test(t) || (/(^|[^\w])[$#@]?ink\b/i.test(t) && /kraken|chain|\bl2\b|superchain|airdrop|nfts?\b|mint|token|defi|bridg|\beth\b|crypto|dapp|swap/i.test(t));
/** Checks a link to something the applicant posted about Ink before they applied. */
export async function pastPost(id: string, handle: string, before: number): Promise<Past> {
  if (postTime(id) >= before) return { id, s: "new" };
  const p = await post(id);
  return { id, s: !p ? "missing" : p.author.toLowerCase() !== handle.toLowerCase() ? "author" : aboutInk(p.text) ? "ok" : "topic" };
}

export type Ethos = { score: number; handle: string; name: string; avatar: string; created: number | null };
/** X account ids made since late 2015 hold the moment the account was created. Older ones are short plain numbers. */
export const joined = (id: string) => (/^\d{16,20}$/.test(id) ? postTime(id) : /^\d{1,12}$/.test(id) ? Date.UTC(2015, 10, 1) : null);
/** The Ethos record for this X account, null if Ethos has none. Throws if Ethos can't be reached. */
export async function ethos(handle: string): Promise<Ethos | null> {
  const r = await get(`https://api.ethos.network/api/v2/user/by/x/${handle}`), j = r.j;
  if (typeof j?.score === "number") {
    const id = (Array.isArray(j.userkeys) ? j.userkeys : []).map(String).find((k) => /^service:x\.com:\d+$/.test(k))?.split(":")[2] ?? "";
    const same = typeof j.username === "string" && j.username.toLowerCase() === handle.toLowerCase();
    return { score: num(j.score) ?? 0, handle: same ? String(j.username) : handle, name: plain(j.displayName), avatar: pic(j.avatarUrl), created: joined(id) };
  }
  if (r.status === 404 || r.status === 400) return null;
  throw new Error("ethos");
}
