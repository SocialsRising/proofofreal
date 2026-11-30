// Discord slash commands for the EARLY server: /checkin, /region, /montra, /help, and /missions (EARLY holders).
// Discord calls this URL; every request is signature-checked before anything else runs.
import { after, NextResponse } from "next/server";
import { CHECKIN_CHANNEL, HOLDER_ROLES, REGIONS, SITE_MONTRA, discord, env, guildId, guildRoles, kv, roleByName, today, verifyDiscord, yesterday, type Region } from "../_discord";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

type Interaction = {
  type: number; token: string; guild_id?: string;
  data?: { name: string; options?: { name: string; value: string }[] };
  member?: { user: { id: string; username: string }; roles: string[] };
};
const EPHEMERAL = 64;
const reply = (content: string, opts: { ephemeral?: boolean; components?: unknown[] } = {}) =>
  NextResponse.json({ type: 4, data: { content, flags: opts.ephemeral ? EPHEMERAL : 0, components: opts.components, allowed_mentions: { parse: [] } } });
const linkButton = (label: string, url: string) => [{ type: 1, components: [{ type: 2, style: 5, label, url }] }];

const CHEERS = ["The early bird gets the airdrop.", "Consistency compounds.", "Another brick in the build.", "Stacking days, not excuses.", "Keep showing up."];

async function checkin(userId: string) {
  const key = `checkin:${userId}`;
  const prev = await kv<string>("GET", key).catch(() => null);
  if (prev === null && !env.kvUrl) return reply(`✅ <@${userId}> checked in! ${CHEERS[Math.floor(Math.random() * CHEERS.length)]}`);
  const s = prev ? (JSON.parse(prev) as { last: string; streak: number; total: number; best: number }) : { last: "", streak: 0, total: 0, best: 0 };
  if (s.last === today()) return reply(`You already checked in today, <@${userId}>. 🔥 ${s.streak}-day streak. See you tomorrow!`, { ephemeral: true });
  s.streak = s.last === yesterday() ? s.streak + 1 : 1;
  s.total += 1; s.best = Math.max(s.best, s.streak); s.last = today();
  await kv("SET", key, JSON.stringify(s)).catch(() => null);
  await kv("ZADD", "checkin:streaks", s.streak, userId).catch(() => null);
  const flame = s.streak >= 30 ? "🏆" : s.streak >= 7 ? "🔥🔥" : "🔥";
  return reply(`🐦 <@${userId}> checked in! ${flame} **${s.streak}-day streak** · ${s.total} total${s.streak === s.best && s.streak > 1 ? " · new best!" : ""}\n${CHEERS[s.total % CHEERS.length]}`);
}

async function region(userId: string, choice: string) {
  const [roles, gid] = await Promise.all([guildRoles(), guildId()]);
  const want = choice as Region | "off";
  const ops: Promise<unknown>[] = [];
  for (const [k, r] of Object.entries(REGIONS)) {
    const role = roleByName(roles, r.role);
    if (!role) continue;
    const path = `/guilds/${gid}/members/${userId}/roles/${role.id}`;
    ops.push(discord(path, { method: k === want ? "PUT" : "DELETE" }).catch(() => null));
  }
  await Promise.all(ops);
  if (want === "off") return reply("Reminders are off. Turn them back on any time with /region.", { ephemeral: true });
  const r = REGIONS[want as Region];
  if (!r) return reply("Pick Asia, Europe, USA or off.", { ephemeral: true });
  return reply(`${r.emoji} You're on **${r.role}**: one reminder a day at ${String(r.hour).padStart(2, "0")}:00 UTC in #${CHECKIN_CHANNEL}. Change or turn off with /region.`, { ephemeral: true });
}

/** Holder-only: personalized missions from Montra's public airdrop data when a wallet is given. Runs after the reply. */
async function missionsFollowUp(token: string, wallet: string | undefined) {
  const lines: string[] = [];
  if (wallet && /^0x[0-9a-fA-F]{40}$/.test(wallet)) {
    const d = await fetch(`https://api.montramarkets.xyz/api/airdrop/wallets/${wallet.toLowerCase()}`, { signal: AbortSignal.timeout(8000) }).then((r) => r.json()).catch(() => null) as
      { points?: string; rank?: number | null; trading?: string; launching?: string; next?: { text: string } | null; top10?: { weeks: unknown[] } } | null;
    if (d?.points != null) {
      lines.push(`**${Number(d.points).toLocaleString()} Season 2 pts**${d.rank ? ` · rank #${d.rank.toLocaleString()}` : ""}`);
      if (d.next?.text) lines.push(`🎯 Next milestone: ${d.next.text}`);
      if (!Number(d.launching)) lines.push("🚀 Launch your first token this season (100 pts): https://proofofreal.app/incubator/elysium/launch");
      if (!d.top10?.weeks?.length) lines.push("📈 Research the current Top 10 and hold one you believe in for a day.");
      if (!Number(d.trading)) lines.push("🔁 Make a real trade in a Montra token you've researched.");
    }
  }
  if (!lines.length) lines.push("🔍 Check your wallet on the free Copilot for personalized missions.", "📈 Research the current Top 10 and hold one you believe in for a day.", "✍️ Write one original post about a Montra project and submit it on Montra's airdrop page.");
  lines.push("💬 Share what you found in the holder channel.", `Full breakdown: ${SITE_MONTRA}${wallet ? `?w=${wallet.toLowerCase()}` : ""}`);
  await fetch(`https://discord.com/api/v10/webhooks/${env.appId}/${token}/messages/@original`, {
    method: "PATCH", headers: { "Content-Type": "application/json" }, signal: AbortSignal.timeout(8000),
    body: JSON.stringify({ content: `**🐦 Your EARLY missions**\n${lines.join("\n")}\n-# Suggestions from EARLY, not official Montra points.`, allowed_mentions: { parse: [] } }),
  }).catch(() => null);
}

export async function POST(req: Request) {
  const body = await req.text();
  if (!verifyDiscord(body, req.headers.get("x-signature-ed25519"), req.headers.get("x-signature-timestamp"))) return new NextResponse("Bad signature", { status: 401 });
  let i: Interaction;
  try { i = JSON.parse(body); } catch { return new NextResponse("Bad request", { status: 400 }); }
  if (i.type === 1) return NextResponse.json({ type: 1 }); // Discord's PING
  if (i.type !== 2 || !i.data || !i.member) return reply("Use the commands inside the EARLY server.", { ephemeral: true });
  if (!i.guild_id || i.guild_id !== (await guildId().catch(() => ""))) return reply("This bot only works in the EARLY server.", { ephemeral: true });
  const user = i.member.user.id, opt = (n: string) => i.data!.options?.find((o) => o.name === n)?.value;
  try {
    switch (i.data.name) {
      case "checkin": return await checkin(user);
      case "region": return await region(user, String(opt("region") ?? ""));
      case "montra": return reply("🐦 Your free EARLY Montra Copilot: see where your wallet stands in all 5 parts of the MONTRA airdrop, plus missions.", { ephemeral: true, components: linkButton("Open the Copilot", SITE_MONTRA) });
      case "help":
        return reply([
          "**🐦 EARLY Daily Companion**",
          "`/checkin`: daily check-in + streak (just for fun and accountability: no official Montra points)",
          "`/region`: daily reminders for Asia (00:00 UTC), Europe (08:00) or USA (16:00), or turn them off",
          "`/montra`: the free Montra airdrop Copilot",
          "`/missions`: personalized missions (EARLY holders: Hatchling and up, verified with Vulcan)",
        ].join("\n"), { ephemeral: true });
      case "missions": {
        const roles = await guildRoles();
        const holderIds = new Set(roles.filter((r) => HOLDER_ROLES.includes(r.name.toLowerCase())).map((r) => r.id));
        if (!i.member.roles.some((r) => holderIds.has(r))) return reply("`/missions` is for EARLY holders (Hatchling and up). Verify your wallet with Vulcan to unlock it. Everyone can use the free Copilot: /montra", { ephemeral: true });
        const wallet = opt("wallet");
        after(() => missionsFollowUp(i.token, wallet));
        return NextResponse.json({ type: 5, data: { flags: EPHEMERAL } }); // "thinking…", filled in after
      }
      default: return reply("Unknown command.", { ephemeral: true });
    }
  } catch {
    return reply("Something went wrong on our side. Try again in a minute.", { ephemeral: true });
  }
}
