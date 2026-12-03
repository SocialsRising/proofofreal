// EARLY's Discord bot, run as Discord "interactions" over HTTP on this site (no always-on server).
// Env (Vercel): DISCORD_APP_ID, DISCORD_PUBLIC_KEY, DISCORD_BOT_TOKEN, CRON_SECRET (DISCORD_GUILD_ID optional), and an Upstash/Vercel KV
// REST store (KV_REST_API_URL + KV_REST_API_TOKEN, or UPSTASH_REDIS_REST_URL + UPSTASH_REDIS_REST_TOKEN) for streaks.
// The bot never touches Vulcan's holder roles: it only reads them. It only manages its own three region roles.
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
export const SITE_MONTRA = "https://proofofreal.app/montra";
/** The holders channel where reminders post (the bot needs View Channel + Send Messages there). */
export const CHECKIN_CHANNEL = "elysium-private-alpha";
/** Names the bot accepts for its channel, in order of preference. */
const CHANNEL_NAMES = ["elysium-private-alpha", "montra-private-alpha"];
const bare = (s: string) => s.toLowerCase().replace(/[^a-z0-9]/g, "");
/** The bot's channel, matched loosely so emoji or symbols in the name ("🔒・elysium-private-alpha") still count. */
export const findCheckinChannel = (channels: Channel[]) =>
  CHANNEL_NAMES.map((n) => channels.find((c) => (c.type === 0 || c.type === 5) && bare(c.name).includes(bare(n)))).find(Boolean);

/** Region roles the bot creates and assigns (opt-in reminders). Times are UTC. */
export const REGIONS = {
  asia: { role: "Asia check-ins", emoji: "🌏", hour: 0 },
  europe: { role: "Europe check-ins", emoji: "🌍", hour: 8 },
  usa: { role: "USA check-ins", emoji: "🌎", hour: 16 },
} as const;
export type Region = keyof typeof REGIONS;
export type Channel = { id: string; name: string; type: number };

/** Roles the server team gives (and takes back) by hand: who may post gems and creator boosts. */
export const GEM_POSTER_ROLES = ["elysium gem", "elysium gems"];
export const CREATOR_ROLES = ["elysium creator", "elysium creators"];
/** Opt-in role the bot manages: pinged for every /gem post. */
export const GEM_ALERTS_ROLE = "Gem alerts";
/** Seconds between posts per member. */
export const POST_COOLDOWN = 8 * 3600;
/** One check-in per member every 24 hours; the streak survives if the next one comes within 48 hours. */
export const CHECKIN_COOLDOWN = 24 * 3600;
export const STREAK_GRACE = 48 * 3600;

/** Raids: members queue X posts about EARLY with /raid; once a day the bot pings the opt-in Raiders role with the list. */
export const RAID_ROLE = "Raiders";
export const RAID_TOPICS = "$EARLY / $MOAN";
export const RAID_HOUR_UTC = 17;
export const RAID_PREFIX = "⚔️ Raid post from";
export const RAID_DIGEST = "**⚔️ DAILY RAID**";
/** Raid posts go to a #raids channel when there is one, else the check-in channel. */
export const findRaidChannel = (channels: Channel[]) =>
  channels.find((c) => (c.type === 0 || c.type === 5) && /raid/.test(bare(c.name))) ?? findCheckinChannel(channels);
/** A clean x.com status link, or null. */
export function xStatus(link: string) {
  try {
    const u = new URL(link.trim());
    const m = u.pathname.match(/^\/([A-Za-z0-9_]{1,15})\/status(?:es)?\/(\d{5,25})/);
    if (u.protocol !== "https:" || !/^(www\.|mobile\.)?(x|twitter)\.com$/.test(u.hostname) || !m) return null;
    return `https://x.com/${m[1]}/status/${m[2]}`;
  } catch { return null; }
}
/** Current 8-hour ping window, aligned to the Asia/Europe/USA reminders (00/08/16 UTC). */
export const pingWindow = () => `${today()}:${Math.floor(new Date().getUTCHours() / 8)}`;

/** Vulcan-managed EARLY holder roles, lowest first. Any of them unlocks holder commands. */
export const HOLDER_ROLES = ["hatchling", "scout", "builder", "commander", "olympian"];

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
    ...init, signal: AbortSignal.timeout(8000),
    headers: { Authorization: `Bot ${env.botToken}`, "Content-Type": "application/json", ...(init.headers ?? {}) },
  });
  if (!r.ok) throw new Error(`Discord ${r.status} on ${path}: ${(await r.text()).slice(0, 200)}`);
  return (r.status === 204 ? null : await r.json()) as T;
}

/** The EARLY server's id: DISCORD_GUILD_ID if set, else the one server the bot is in. */
let guildCache: string | null = null;
export async function guildId(): Promise<string> {
  if (env.guildId) return env.guildId;
  if (guildCache) return guildCache;
  const gs = await discord<{ id: string }[]>("/users/@me/guilds");
  if (gs.length !== 1) throw new Error(`The bot is in ${gs.length} servers: set DISCORD_GUILD_ID to the EARLY server's id.`);
  return (guildCache = gs[0].id);
}

type Role = { id: string; name: string };
export const guildRoles = async () => discord<Role[]>(`/guilds/${await guildId()}/roles`);
export const roleByName = (roles: Role[], name: string) => roles.find((r) => r.name.toLowerCase() === name.toLowerCase());

/** Minimal Upstash/Vercel KV REST client. Returns null (feature off) when no store is configured. */
export async function kv<T = unknown>(...cmd: (string | number)[]): Promise<T | null> {
  if (!env.kvUrl || !env.kvToken) return null;
  const r = await fetch(env.kvUrl, { method: "POST", headers: { Authorization: `Bearer ${env.kvToken}` }, body: JSON.stringify(cmd), signal: AbortSignal.timeout(5000) });
  if (!r.ok) throw new Error(`KV ${r.status}`);
  return ((await r.json()) as { result: T }).result;
}

export const today = (d = new Date()) => d.toISOString().slice(0, 10);
export const yesterday = () => today(new Date(Date.now() - 86_400_000));

/** Rotating reminder copy (one per day, so repeats feel less robotic). */
export const REMINDERS = [
  "Time for your Elysium check-in!",
  "New day, new alpha. Check in and see what moved.",
  "The early bird gets the airdrop. Check in!",
  "Your daily Montra lap: check in and compare notes.",
];
