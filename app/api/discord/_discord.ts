// The Growth Engine Discord bot, run as Discord "interactions" over HTTP on this site (no always-on server).
// Env (Vercel): DISCORD_APP_ID, DISCORD_PUBLIC_KEY, DISCORD_BOT_TOKEN, CRON_SECRET (DISCORD_GUILD_ID optional), and an
// Upstash/Vercel KV REST store (KV_REST_API_URL + KV_REST_API_TOKEN, or UPSTASH_REDIS_REST_URL + UPSTASH_REDIS_REST_TOKEN).
// It used to be the EARLY bot (Elysium check-ins, raids, gems): that code is in git at 204d608.
import { createPublicKey, timingSafeEqual, verify } from "node:crypto";

export const env = {
  appId: process.env.DISCORD_APP_ID ?? "",
  publicKey: process.env.DISCORD_PUBLIC_KEY ?? "",
  botToken: process.env.DISCORD_BOT_TOKEN ?? "",
  guildId: process.env.DISCORD_GUILD_ID ?? "",
  cronSecret: process.env.CRON_SECRET ?? "",
  kvUrl: process.env.KV_REST_API_URL ?? process.env.UPSTASH_REDIS_REST_URL ?? "",
  kvToken: process.env.KV_REST_API_TOKEN ?? process.env.UPSTASH_REDIS_REST_TOKEN ?? "",
};
export type Channel = { id: string; name: string; type: number };

/** Checks Discord's Ed25519 signature on an interaction request. */
export function verifyDiscord(body: string, sig: string | null, ts: string | null) {
  if (!sig || !ts || !/^[0-9a-f]{128}$/i.test(sig) || !/^[0-9a-f]{64}$/i.test(env.publicKey)) return false;
  if (Math.abs(Date.now() / 1000 - Number(ts)) > 300) return false; // stale or replayed
  try {
    const key = createPublicKey({ key: Buffer.concat([Buffer.from("302a300506032b6570032100", "hex"), Buffer.from(env.publicKey, "hex")]), format: "der", type: "spki" });
    return verify(null, Buffer.from(ts + body), key, Buffer.from(sig, "hex"));
  } catch { return false; }
}

/** Bearer CRON_SECRET check for the scheduled/setup routes (constant-time). */
export function authorized(req: Request) {
  const got = (req.headers.get("authorization") ?? "").replace(/^Bearer\s+/i, "");
  if (!env.cronSecret || got.length !== env.cronSecret.length) return false;
  return timingSafeEqual(Buffer.from(got), Buffer.from(env.cronSecret));
}

/** Discord REST call as the bot. */
export async function discord<T = unknown>(path: string, init: RequestInit = {}): Promise<T> {
  const r = await fetch(`https://discord.com/api/v10${path}`, {
    signal: AbortSignal.timeout(8000), ...init,
    headers: { Authorization: `Bot ${env.botToken}`, "Content-Type": "application/json", ...(init.headers ?? {}) },
  });
  if (!r.ok) throw new Error(`Discord ${r.status} on ${path}: ${(await r.text()).slice(0, 200)}`);
  return (r.status === 204 ? null : await r.json()) as T;
}

/** The server's id: DISCORD_GUILD_ID if set, else the one server the bot is in. */
let guildCache: string | null = null;
export async function guildId(): Promise<string> {
  if (env.guildId) return env.guildId;
  if (guildCache) return guildCache;
  const gs = await discord<{ id: string }[]>("/users/@me/guilds");
  if (gs.length !== 1) throw new Error(`The bot is in ${gs.length} servers: set DISCORD_GUILD_ID.`);
  return (guildCache = gs[0].id);
}

/** Minimal Upstash/Vercel KV REST client. Returns null (feature off) when no store is configured. */
export async function kv<T = unknown>(...cmd: (string | number)[]): Promise<T | null> {
  if (!env.kvUrl || !env.kvToken) return null;
  const r = await fetch(env.kvUrl, { method: "POST", headers: { Authorization: `Bearer ${env.kvToken}` }, body: JSON.stringify(cmd), signal: AbortSignal.timeout(5000) });
  if (!r.ok) throw new Error(`KV ${r.status}`);
  return ((await r.json()) as { result: T }).result;
}
