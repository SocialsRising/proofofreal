// One-time (and re-runnable) setup: registers the slash commands in the EARLY server and creates the three region
// roles if missing (new roles sit below the bot's, so it can assign them). Authorization: Bearer CRON_SECRET.
import { NextResponse } from "next/server";
import { CHECKIN_CHANNEL, GEM_ALERTS_ROLE, RAID_ROLE, REGIONS, authorized, discord, env, findCheckinChannel, findRaidChannel, guildId, guildRoles, kv, roleByName } from "../_discord";
import { findGrowthChannel } from "../_habits";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const COMMANDS = [
  { name: "checkin", description: "Check in (once every 24h) and build your streak" },
  { name: "leaderboard", description: "Longest live check-in streaks and most check-ins" },
  {
    name: "raid", description: "Queue an X post about EARLY for today's raid (1 per member every 24h)",
    options: [
      { type: 3, name: "link", description: "Link to the X post, e.g. https://x.com/you/status/…", required: true, max_length: 300 },
      { type: 3, name: "note", description: "Optional: what it's about, in a few words", required: false, max_length: 140 },
    ],
  },
  { name: "raids", description: "Join or leave the Raiders (one daily raid ping)" },
  {
    name: "region", description: "Daily check-in reminders for your region (or turn them off)",
    options: [{ type: 3, name: "region", description: "When to remind you", required: true, choices: [
      { name: "🌏 Asia (00:00 UTC)", value: "asia" }, { name: "🌍 Europe (08:00 UTC)", value: "europe" }, { name: "🌎 USA (16:00 UTC)", value: "usa" }, { name: "Off", value: "off" },
    ] }],
  },
  { name: "montra", description: "Open the free EARLY Montra airdrop Copilot" },
  {
    name: "gem", description: "Share a high-conviction Elysium gem (Elysium Gem role)",
    options: [
      { type: 3, name: "token", description: "Token contract address (best) or $TICKER", required: true, max_length: 64 },
      { type: 3, name: "thesis", description: "1–2 sentences: what it is and why now", required: true, min_length: 40, max_length: 300 },
    ],
  },
  {
    name: "boost", description: "Ask fellow creators to boost your post (Elysium Creator role)",
    options: [
      { type: 3, name: "link", description: "Link to your post (X, YouTube, …) tagging EARLY + Montra", required: true, max_length: 300 },
      { type: 3, name: "note", description: "1–2 sentences: what it covers and why it's worth boosting", required: true, min_length: 40, max_length: 300 },
    ],
  },
  { name: "alerts", description: "Turn pings for new Elysium gems on or off" },
  { name: "habit", description: "Daily habit check-in: say what you did today and keep your streak" },
  { name: "habitboard", description: "This month's habit check-in leaderboard and the longest streaks" },
  { name: "help", description: "What the EARLY bot does" },
  {
    name: "missions", description: "Personalized missions (EARLY holders: Hatchling and up)",
    options: [{ type: 3, name: "wallet", description: "Your wallet address, for missions from your Montra airdrop data", required: false }],
  },
];

export async function POST(req: Request) {
  if (!authorized(req)) return NextResponse.json({ error: "Unauthorized." }, { status: 401 });
  try { return await setup(); } catch (e) { return NextResponse.json({ error: (e as Error).message.slice(0, 300) }, { status: 500 }); }
}

async function setup() {
  const missing = Object.entries({ DISCORD_APP_ID: env.appId, DISCORD_PUBLIC_KEY: env.publicKey, DISCORD_BOT_TOKEN: env.botToken }).filter(([, v]) => !v).map(([k]) => k);
  if (missing.length) return NextResponse.json({ error: `Missing env: ${missing.join(", ")}` }, { status: 500 });
  const done: string[] = [];
  const gid = await guildId();
  await discord(`/applications/${env.appId}/guilds/${gid}/commands`, { method: "PUT", body: JSON.stringify(COMMANDS) });
  done.push(`registered ${COMMANDS.length} commands`);
  const roles = await guildRoles();
  for (const name of [...Object.values(REGIONS).map((r) => r.role), GEM_ALERTS_ROLE, RAID_ROLE]) {
    if (roleByName(roles, name)) continue;
    await discord(`/guilds/${gid}/roles`, { method: "POST", body: JSON.stringify({ name, mentionable: true, permissions: "0" }) });
    done.push(`created role "${name}"`);
  }
  for (const want of ["Elysium Gem", "Elysium Creator"]) if (!roles.some((r) => r.name.toLowerCase().startsWith(want.toLowerCase()))) done.push(`note: create the "${want}" role`);
  const channels = await discord<{ id: string; name: string; type: number }[]>(`/guilds/${gid}/channels`);
  const ch = findCheckinChannel(channels);
  if (!ch) {
    const near = channels.filter((c) => /montra|alpha/i.test(c.name)).map((c) => `#${c.name} (type ${c.type})`);
    done.push(`note: no #${CHECKIN_CHANNEL} found. ${near.length ? `Similar: ${near.join(", ")}` : `The bot sees ${channels.length} channels, none with "montra" or "alpha".`}`);
  } else {
    // Read Message History check: the 8-hour /gem and /boost limits depend on it.
    const read = await discord(`/channels/${ch.id}/messages?limit=1`).then(() => "ok").catch((e: Error) => e.message.slice(0, 120));
    done.push(read === "ok" ? `channel #${ch.name}: bot can read it` : `note: found #${ch.name} but can't read it (${read}): allow View Channel + Read Message History`);
  }
  const raidCh = findRaidChannel(channels);
  done.push(raidCh && raidCh.id !== ch?.id ? `raids post in #${raidCh.name}` : `raids post in #${raidCh?.name ?? CHECKIN_CHANNEL} (create a #raids channel to give them their own)`);
  const growth = findGrowthChannel(channels);
  // Showing "typing…" needs the same permission as posting, so it checks access without leaving a message.
  const post = growth ? await discord(`/channels/${growth.id}/typing`, { method: "POST" }).then(() => "ok").catch((e: Error) => e.message.slice(0, 120)) : "";
  const server = await discord<{ name: string }>(`/guilds/${gid}`).then((g) => g.name).catch(() => "?");
  done.push(`server: ${server} (${gid})`);
  done.push(!growth ? `note: no #personal-growth channel found: create it for habit check-ins. Text channels: ${channels.filter((c) => c.type === 0 || c.type === 5).map((c) => c.name).join(", ").slice(0, 1500)}` : post === "ok" ? `habit check-ins post in #${growth.name}` : `note: found #${growth.name} but can't post there (${post}): allow View Channel + Send Messages`);
  if (growth && post !== "ok") {
    // Say who the channel lets in, so it's clear which switch is missing.
    type Rule = { id: string; type: number; allow: string; deny: string };
    const me = await discord<{ roles: string[] }>(`/guilds/${gid}/members/${env.appId}`).catch(() => ({ roles: [] as string[] }));
    const rules = (channels.find((c) => c.id === growth.id) as { permission_overwrites?: Rule[] } | undefined)?.permission_overwrites ?? [];
    const has = (bits: string, bit: number) => (BigInt(bits) >> BigInt(bit)) % BigInt(2) === BigInt(1);
    const show = (r: Rule, bit: number) => (has(r.allow, bit) ? "yes" : has(r.deny, bit) ? "no" : "unset");
    const name = (id: string) => (id === env.appId ? "the bot itself" : id === gid ? "@everyone" : roles.find((r) => r.id === id)?.name ?? "another member");
    done.push(`bot's roles: ${me.roles.map(name).join(", ") || "none"}`);
    done.push(`#${growth.name} permissions: ${rules.map((r) => `${name(r.id)} (view ${show(r, 10)}, send ${show(r, 11)})`).join("; ") || "none set"}`);
  }
  const store = env.kvUrl ? await kv("PING").then(() => "ok").catch((e: Error) => e.message) : "not connected";
  done.push(store === "ok" ? "streak storage: connected" : `note: streak storage ${store}: connect Upstash for Redis in Vercel for streaks + /leaderboard`);
  return NextResponse.json({ ok: true, done });
}
