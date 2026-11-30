// One-time (and re-runnable) setup: registers the slash commands in the EARLY server and creates the three region
// roles if missing (new roles sit below the bot's, so it can assign them). Authorization: Bearer CRON_SECRET.
import { NextResponse } from "next/server";
import { CHECKIN_CHANNEL, REGIONS, authorized, discord, env, guildId, guildRoles, roleByName } from "../_discord";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const COMMANDS = [
  { name: "checkin", description: "Daily check-in: keep your streak going" },
  {
    name: "region", description: "Daily check-in reminders for your region (or turn them off)",
    options: [{ type: 3, name: "region", description: "When to remind you", required: true, choices: [
      { name: "🌏 Asia (00:00 UTC)", value: "asia" }, { name: "🌍 Europe (08:00 UTC)", value: "europe" }, { name: "🌎 USA (16:00 UTC)", value: "usa" }, { name: "Off", value: "off" },
    ] }],
  },
  { name: "montra", description: "Open the free EARLY Montra airdrop Copilot" },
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
  for (const r of Object.values(REGIONS)) {
    if (roleByName(roles, r.role)) continue;
    await discord(`/guilds/${gid}/roles`, { method: "POST", body: JSON.stringify({ name: r.role, mentionable: true, permissions: "0" }) });
    done.push(`created role "${r.role}"`);
  }
  const channels = await discord<{ name: string; type: number }[]>(`/guilds/${gid}/channels`);
  if (!channels.some((c) => c.type === 0 && c.name === CHECKIN_CHANNEL)) done.push(`note: create a #${CHECKIN_CHANNEL} text channel for reminders`);
  if (!env.kvUrl) done.push("note: connect an Upstash/KV store in Vercel to turn on streaks");
  return NextResponse.json({ ok: true, done });
}
