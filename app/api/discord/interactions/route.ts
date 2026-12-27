// Discord slash commands for the EARLY server: /checkin, /leaderboard, /region, /montra, /missions (EARLY holders), /gem, /boost,
// /alerts, /raid, /raids, /habit, /habitboard, /help, plus the "Join raids", "Check in" and habit buttons.
// Discord calls this URL; every request is signature-checked before anything else runs.
import { after, NextResponse } from "next/server";
import { CHECKIN_CHANNEL, CHECKIN_COOLDOWN, CREATOR_ROLES, GEM_ALERTS_ROLE, GEM_POSTER_ROLES, HOLDER_ROLES, POST_COOLDOWN, RAID_DIGEST, RAID_HOUR_UTC, RAID_PREFIX, RAID_ROLE, RAID_TOPICS, REGIONS, SITE_MONTRA, STREAK_GRACE, discord, env, findRaidChannel, guildId, guildRoles, kv, roleByName, verifyDiscord, xStatus, type Channel, type Region } from "../_discord";
import { habitBoard, habitForm, habitSave } from "../_habits";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

type Interaction = {
  type: number; token: string; guild_id?: string; channel_id?: string; channel?: { name?: string };
  data?: { name: string; custom_id?: string; options?: { name: string; value: string }[]; components?: { components?: { custom_id: string; value?: string }[] }[] };
  member?: { user: { id: string; username: string }; roles: string[]; permissions?: string };
};
const EPHEMERAL = 64;
const reply = (content: string, opts: { ephemeral?: boolean; components?: unknown[] } = {}) =>
  NextResponse.json({ type: 4, data: { content, flags: opts.ephemeral ? EPHEMERAL : 0, components: opts.components, allowed_mentions: { parse: [] } } });
const linkButton = (label: string, url: string) => [{ type: 1, components: [{ type: 2, style: 5, label, url }] }];

const isAdmin = (perms?: string) => { try { return (BigInt(perms ?? "0") & BigInt(8)) === BigInt(8); } catch { return false; } };
type Role = Awaited<ReturnType<typeof guildRoles>>[number];
const hasRole = (roles: Role[], memberRoles: string[], names: string[]) => {
  const ids = new Set(roles.filter((r) => names.includes(r.name.toLowerCase())).map((r) => r.id));
  return memberRoles.some((r) => ids.has(r));
};
/** 1–2 sentences of real substance: 40–300 characters, no more than 2 sentence endings. */
const thesisOk = (t: string) => t.length >= 40 && t.length <= 300 && (t.match(/[.!?](\s|$)/g)?.length ?? 0) <= 2;
const hours = (s: number) => `${Math.ceil(s / 3600)}h`;
const hm = (s: number) => (s >= 3600 ? `${Math.floor(s / 3600)}h ${Math.floor((s % 3600) / 60)}m` : `${Math.max(1, Math.ceil(s / 60))}m`);
/** Fills in a deferred ("thinking…") reply. */
const editOriginal = (token: string, data: Record<string, unknown>) =>
  fetch(`https://discord.com/api/v10/webhooks/${env.appId}/${token}/messages/@original`, {
    method: "PATCH", headers: { "Content-Type": "application/json" }, signal: AbortSignal.timeout(8000),
    body: JSON.stringify({ allowed_mentions: { parse: [] }, ...data }),
  }).catch(() => null);

const GEM_PREFIX = "💎 New Elysium gem from", BOOST_PREFIX = "📣 Boost request from";
/** The bot's recent posts in this channel (needs View Channel + Read Message History). No storage needed. */
type Msg = { content: string; timestamp: string; mention_roles?: string[]; author: { id: string } };
async function recent(channelId?: string): Promise<Msg[] | null> {
  if (!channelId) return null;
  return discord<Msg[]>(`/channels/${channelId}/messages?limit=100`).then((m) => m.filter((x) => x.author.id === env.appId)).catch(() => null);
}
/**
 * 8-hour limits read from channel history: one post per member every 8 hours, and only the first post of each kind in
 * each 8-hour window (00/08/16 UTC, matching the reminders) pings. If history can't be read, allow it and ping.
 */
function limits(msgs: Msg[] | null, prefix: string, userId: string) {
  if (!msgs) return { wait: 0, ping: true };
  const now = Date.now(), d = new Date();
  const windowStart = Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate(), Math.floor(d.getUTCHours() / 8) * 8);
  const mine = msgs.filter((m) => m.content.includes(`${prefix} <@${userId}>`)).map((m) => Date.parse(m.timestamp)).filter((t) => now - t < POST_COOLDOWN * 1000);
  const wait = mine.length ? Math.max(0, Math.ceil((Math.max(...mine) + POST_COOLDOWN * 1000 - now) / 1000)) : 0;
  const ping = !msgs.some((m) => m.content.includes(prefix) && (m.mention_roles?.length ?? 0) > 0 && Date.parse(m.timestamp) >= windowStart);
  return { wait, ping };
}

async function gem(i: Interaction, token: string, thesis: string) {
  const user = i.member!.user.id;
  // Discord wants an answer within 3 seconds, so roles and channel history load together.
  const [roles, msgs] = await Promise.all([guildRoles(), recent(i.channel_id)]);
  if (!isAdmin(i.member!.permissions) && !hasRole(roles, i.member!.roles, GEM_POSTER_ROLES))
    return reply("💎 `/gem` is for members with the **Elysium Gem** role, given for high-quality research. Ask a mod if you'd like to earn it.", { ephemeral: true });
  thesis = thesis.trim().replace(/\s+/g, " ");
  if (!thesisOk(thesis)) return reply("Keep the thesis to **1–2 sentences** (40–300 characters) with your real conviction: what it is, and why now.", { ephemeral: true });
  const { wait, ping } = limits(msgs, GEM_PREFIX, user);
  if (wait) return reply(`One gem every 8 hours keeps the quality high. Try again in ${hours(wait)}.`, { ephemeral: true });
  const t = token.trim();
  let title = t.startsWith("$") ? t : /^0x[0-9a-fA-F]{40}$/.test(t) ? `${t.slice(0, 6)}…${t.slice(-4)}` : `$${t.toUpperCase().replace(/[^A-Z0-9]/g, "").slice(0, 12)}`;
  const fields: { name: string; value: string; inline?: boolean }[] = [];
  if (/^0x[0-9a-fA-F]{40}$/.test(t)) {
    const d = await fetch(`https://api.montramarkets.xyz/api/tokens/${t.toLowerCase()}`, { signal: AbortSignal.timeout(2000) }).then((r) => (r.ok ? r.json() : null)).catch(() => null) as { symbol?: string; name?: string; marketCapUsd?: number | null; holders?: number } | null;
    if (d?.symbol) {
      title = `$${String(d.symbol).slice(0, 16)}${d.name ? ` · ${String(d.name).slice(0, 40)}` : ""}`;
      if (d.marketCapUsd) fields.push({ name: "Market cap", value: `$${Math.round(d.marketCapUsd).toLocaleString()}`, inline: true });
      if (d.holders) fields.push({ name: "Holders", value: d.holders.toLocaleString(), inline: true });
    }
    fields.push({ name: "Links", value: `[Montra](https://montramarkets.xyz/token/${t.toLowerCase()})\n\`${t.toLowerCase()}\`` });
  }
  const alerts = ping ? roleByName(roles, GEM_ALERTS_ROLE) : undefined;
  return NextResponse.json({ type: 4, data: {
    content: `${alerts ? `<@&${alerts.id}> ` : ""}${GEM_PREFIX} <@${user}>`,
    embeds: [{ title: `💎 ${title}`, description: thesis, color: 0x8ca5ff, fields, footer: { text: "Not financial advice. DYOR. Low-quality calls lose the Elysium Gem role." } }],
    allowed_mentions: { roles: alerts ? [alerts.id] : [], users: [] },
  } });
}

async function boost(i: Interaction, link: string, note: string) {
  const user = i.member!.user.id;
  const [roles, msgs] = await Promise.all([guildRoles(), recent(i.channel_id)]);
  if (!isAdmin(i.member!.permissions) && !hasRole(roles, i.member!.roles, CREATOR_ROLES))
    return reply("📣 `/boost` is for members with the **Elysium Creator** role, given for high-quality content. Ask a mod if you'd like to earn it.", { ephemeral: true });
  let url: URL;
  try { url = new URL(link.trim()); } catch { return reply("Share the full link to your post, e.g. https://x.com/you/status/…", { ephemeral: true }); }
  if (url.protocol !== "https:" || !/(^|\.)(x\.com|twitter\.com|youtube\.com|youtu\.be|tiktok\.com|warpcast\.com|medium\.com|mirror\.xyz|substack\.com)$/.test(url.hostname))
    return reply("Boosts are for X, YouTube, TikTok, Warpcast, Medium, Mirror or Substack posts.", { ephemeral: true });
  note = note.trim().replace(/\s+/g, " ");
  if (!thesisOk(note)) return reply("Add **1–2 sentences** (40–300 characters) on what the post covers and why it's worth boosting.", { ephemeral: true });
  const { wait, ping } = limits(msgs, BOOST_PREFIX, user);
  if (wait) return reply(`One boost every 8 hours keeps the feed strong. Try again in ${hours(wait)}.`, { ephemeral: true });
  const creators = ping ? roles.find((r) => CREATOR_ROLES.includes(r.name.toLowerCase())) : undefined;
  return NextResponse.json({ type: 4, data: {
    content: `${creators ? `<@&${creators.id}> ` : ""}${BOOST_PREFIX} <@${user}>: like, repost and quote 👇\n${url.href}`,
    embeds: [{ description: note, color: 0x6fdda3, footer: { text: "Tag EARLY + Montra. Low-quality posts lose the Elysium Creator role." } }],
    allowed_mentions: { roles: creators ? [creators.id] : [], users: [] },
  } });
}

/** Opt-in role on/off for the member (Gem alerts, Raiders). */
async function roleToggle(userId: string, memberRoles: string[], name: string, onMsg: string, offMsg: string) {
  const [roles, gid] = await Promise.all([guildRoles(), guildId()]);
  const r = roleByName(roles, name);
  if (!r) return reply(`The ${name} role isn't set up yet. Ask a mod to run the bot setup.`, { ephemeral: true });
  const on = memberRoles.includes(r.id);
  await discord(`/guilds/${gid}/members/${userId}/roles/${r.id}`, { method: on ? "DELETE" : "PUT" });
  return reply(on ? offMsg : onMsg, { ephemeral: true });
}
const alertsToggle = (u: string, m: string[]) => roleToggle(u, m, GEM_ALERTS_ROLE, "💎 Gem alerts on: you'll be pinged for every new Elysium gem.", "🔕 Gem alerts off.");
const raidsToggle = (u: string, m: string[]) => roleToggle(u, m, RAID_ROLE,
  `⚔️ You're a **Raider**: one ping a day (~${RAID_HOUR_UTC}:00 UTC) with the posts to like, repost and quote. Turn it off with /raids.`, "🔕 Raid pings off. Rejoin any time with /raids.");

/** /raid: queue an X post for today's raid. Posts it in the raid channel; the daily digest pings Raiders once with the list. */
async function raid(i: Interaction, link: string, note: string) {
  const user = i.member!.user.id;
  const url = xStatus(link);
  if (!url) return editOriginal(i.token, { content: "Share the full link to an X post, e.g. https://x.com/you/status/123…" });
  note = note.trim().replace(/\s+/g, " ").slice(0, 140);
  const channels = await discord<Channel[]>(`/guilds/${await guildId()}/channels`);
  const ch = findRaidChannel(channels);
  if (!ch) return editOriginal(i.token, { content: "Raids aren't set up yet. Ask a mod to run the bot setup." });
  const msgs = (await recent(ch.id)) ?? [];
  const now = Date.now();
  const lastDigest = Math.max(0, ...msgs.filter((m) => m.content.includes(RAID_DIGEST)).map((m) => Date.parse(m.timestamp)));
  const queued = msgs.filter((m) => m.content.startsWith(RAID_PREFIX) && Date.parse(m.timestamp) > lastDigest);
  if (queued.some((m) => m.content.includes(url))) return editOriginal(i.token, { content: "That post is already in today's raid. ⚔️" });
  const mine = msgs.filter((m) => m.content.startsWith(`${RAID_PREFIX} <@${user}>`)).map((m) => Date.parse(m.timestamp)).filter((t) => now - t < 86_400_000);
  if (mine.length && !isAdmin(i.member!.permissions)) return editOriginal(i.token, { content: `One raid post per member every 24 hours. Try again in ${hm((Math.max(...mine) + 86_400_000 - now) / 1000)}.` });
  if (queued.length >= 15) return editOriginal(i.token, { content: "Today's raid is full (15 posts). Queue yours after the next raid goes out." });
  await discord(`/channels/${ch.id}/messages`, { method: "POST", body: JSON.stringify({
    content: `${RAID_PREFIX} <@${user}>\n${url}${note ? `\n> ${note}` : ""}`, allowed_mentions: { parse: [] },
  }) });
  return editOriginal(i.token, { content: `⚔️ Added to today's raid in <#${ch.id}>. Raiders get one ping a day (~${RAID_HOUR_UTC}:00 UTC) with every queued post. Join with /raids.` });
}

const CHEERS = ["The early bird gets the airdrop.", "Consistency compounds.", "Another brick in the build.", "Stacking days, not excuses.", "Keep showing up."];

type Streak = { lastAt: number; streak: number; total: number; best: number };
const readStreak = (raw: string | null): Streak => {
  let s: { lastAt?: number; last?: string; streak?: number; total?: number; best?: number } = {};
  try { s = raw ? JSON.parse(raw) : {}; } catch { /* start fresh */ }
  return { lastAt: Number(s.lastAt ?? (s.last ? Date.parse(s.last) : 0)) || 0, streak: s.streak ?? 0, total: s.total ?? 0, best: s.best ?? 0 };
};
/** A streak is alive while the last check-in is under 48 hours old. */
const alive = (s: Streak, now = Date.now()) => s.lastAt > 0 && now - s.lastAt < STREAK_GRACE * 1000;

/**
 * One check-in every 24 hours. With the KV store connected it keeps a streak (the next check-in within 48 hours keeps it
 * going), totals and the leaderboard; without it, the 24-hour limit falls back to this channel's recent history.
 */
async function checkin(userId: string, channelId?: string) {
  const now = Date.now();
  if (!env.kvUrl) {
    const msgs = await recent(channelId);
    const last = Math.max(0, ...(msgs ?? []).filter((m) => m.content.includes(`<@${userId}> checked in!`)).map((m) => Date.parse(m.timestamp)));
    const wait = last ? Math.ceil((last + CHECKIN_COOLDOWN * 1000 - now) / 1000) : 0;
    if (wait > 0) return reply(`You already checked in. Next check-in in **${hm(wait)}**.`, { ephemeral: true });
    return reply(`🐦 <@${userId}> checked in! ${CHEERS[Math.floor(Math.random() * CHEERS.length)]}\nMax your MONTRA airdrop: ${SITE_MONTRA}`);
  }
  const key = `checkin:${userId}`;
  // A 5-second lock stops a double tap from counting twice.
  if ((await kv("SET", `${key}:lock`, "1", "NX", "EX", 5)) === null) return reply("One moment…", { ephemeral: true });
  const s = readStreak(await kv<string>("GET", key));
  const wait = s.lastAt ? Math.ceil((s.lastAt + CHECKIN_COOLDOWN * 1000 - now) / 1000) : 0;
  if (wait > 0) return reply(`You already checked in, <@${userId}>. 🔥 ${s.streak}-day streak. Next check-in in **${hm(wait)}** (check in within 48h to keep the streak).`, { ephemeral: true });
  const broke = s.streak > 1 && !alive(s, now);
  s.streak = alive(s, now) ? s.streak + 1 : 1;
  s.total += 1; s.best = Math.max(s.best, s.streak); s.lastAt = now;
  await Promise.all([
    kv("SET", key, JSON.stringify(s)),
    kv("ZADD", "checkin:streaks", s.streak, userId),
    kv("ZADD", "checkin:total", s.total, userId),
  ]);
  const flame = s.streak >= 30 ? "🏆" : s.streak >= 7 ? "🔥🔥" : "🔥";
  const extra = s.streak === s.best && s.streak > 1 ? " · new best!" : broke ? " · fresh start" : "";
  return reply(`🐦 <@${userId}> checked in! ${flame} **${s.streak}-day streak** · ${s.total} total${extra}\n${CHEERS[s.total % CHEERS.length]} Next check-in in 24h · \`/leaderboard\``);
}

/** Top live streaks and most check-ins, plus the member's own numbers. */
async function leaderboard(userId: string) {
  if (!env.kvUrl) return reply("The leaderboard switches on once the bot's streak storage is connected. Keep checking in with /checkin in the meantime!", { ephemeral: true });
  const now = Date.now();
  const pairs = (xs: string[] | null) => { const o: [string, number][] = []; for (let k = 0; xs && k + 1 < xs.length; k += 2) o.push([xs[k], Number(xs[k + 1])]); return o; };
  const [streakTop, totalTop, mineRaw] = await Promise.all([
    kv<string[]>("ZREVRANGE", "checkin:streaks", 0, 49, "WITHSCORES"),
    kv<string[]>("ZREVRANGE", "checkin:total", 0, 9, "WITHSCORES"),
    kv<string>("GET", `checkin:${userId}`),
  ]);
  const cands = pairs(streakTop);
  const states = cands.length ? await kv<(string | null)[]>("MGET", ...cands.map(([id]) => `checkin:${id}`)) : [];
  // The streak set keeps old scores, so only streaks still inside the 48-hour window count.
  const live = cands.map(([id], k) => [id, readStreak(states?.[k] ?? null)] as const).filter(([, s]) => alive(s, now))
    .sort((a, b) => b[1].streak - a[1].streak || b[1].total - a[1].total).slice(0, 10);
  const medal = (k: number) => ["🥇", "🥈", "🥉"][k] ?? `${k + 1}.`;
  const totals = pairs(totalTop);
  const me = readStreak(mineRaw);
  const lines = [
    "**🔥 Longest live streaks**",
    ...(live.length ? live.map(([id, s], k) => `${medal(k)} <@${id}> · ${s.streak} day${s.streak === 1 ? "" : "s"}`) : ["No live streaks yet. Start one with /checkin!"]),
    "",
    "**🐦 Most check-ins**",
    ...(totals.length ? totals.map(([id, t], k) => `${medal(k)} <@${id}> · ${t}`) : ["—"]),
    "",
    me.total ? `**You:** ${alive(me, now) ? `🔥 ${me.streak}-day streak` : "no live streak"} · ${me.total} check-ins · best ${me.best}` : "You haven't checked in yet: /checkin",
    "-# One check-in every 24h; check in again within 48h to keep your streak. Not official Montra airdrop points.",
  ];
  return reply(lines.join("\n"));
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
  if ((i.type !== 2 && i.type !== 3 && i.type !== 5) || !i.data || !i.member) return reply("Use the commands inside the EARLY server.", { ephemeral: true });
  if (!i.guild_id || i.guild_id !== (await guildId().catch(() => ""))) return reply("This bot only works in the EARLY server.", { ephemeral: true });
  if (i.type === 5) { // a form was sent
    try {
      if (i.data.custom_id === "habit:save") return await habitSave(i.member.user.id, i.data.components?.[0]?.components?.[0]?.value ?? "");
    } catch { return reply("That didn't save. Try again in a minute.", { ephemeral: true }); }
    return reply("That form has expired.", { ephemeral: true });
  }
  if (i.type === 3) { // buttons on the bot's own posts
    try {
      if (i.data.custom_id === "raids:toggle") return await raidsToggle(i.member.user.id, i.member.roles);
      if (i.data.custom_id === "checkin:go") return await checkin(i.member.user.id, i.channel_id);
      if (i.data.custom_id === "habit:go") return await habitForm(i.member.user.id);
      if (i.data.custom_id === "habit:board") return await habitBoard(i.member.user.id, true);
    } catch { return reply("Something went wrong on our side. Try again in a minute.", { ephemeral: true }); }
    return reply("That button has expired.", { ephemeral: true });
  }
  const user = i.member.user.id, opt = (n: string) => i.data!.options?.find((o) => o.name === n)?.value;
  try {
    switch (i.data.name) {
      case "checkin": return await checkin(user, i.channel_id);
      case "leaderboard": return await leaderboard(user);
      case "habit": return await habitForm(user, i.channel?.name);
      case "habitboard": return await habitBoard(user, false);
      case "raids": return await raidsToggle(user, i.member.roles);
      case "raid": {
        const link = String(opt("link") ?? ""), note = String(opt("note") ?? "");
        after(() => raid(i, link, note).catch(() => editOriginal(i.token, { content: "Something went wrong on our side. Try again in a minute." })));
        return NextResponse.json({ type: 5, data: { flags: EPHEMERAL } }); // "thinking…", filled in after
      }
      case "region": return await region(user, String(opt("region") ?? ""));
      case "montra": return reply("🐦 Your free EARLY Montra Copilot: see where your wallet stands in all 5 parts of the MONTRA airdrop, plus missions.", { ephemeral: true, components: linkButton("Open the Copilot", SITE_MONTRA) });
      case "help":
        return reply([
          "**🐦 EARLY Daily Companion**",
          "`/checkin`: check in once every 24h and build your 🔥 streak",
          "`/leaderboard`: longest live streaks and most check-ins",
          "`/region`: daily reminder in #elysium-private-alpha: Asia (00:00 UTC), Europe (08:00), USA (16:00) or off",
          "`/montra`: free Montra airdrop Copilot",
          "`/missions`: personalized missions (EARLY holders: Hatchling and up)",
          "",
          "**💎 `/gem`**: share a high-conviction Elysium gem: the token + a **1–2 sentence thesis** with real research. Pings `/alerts` members (first gem of each 8-hour window). Needs the **Elysium Gem** role; low-quality calls lose it.",
          "**📣 `/boost`**: share your high-quality content (tag EARLY + Montra, e.g. an Elysium gems list) + a **1–2 sentence** note for fellow creators to boost (first boost of each 8-hour window pings). Needs the **Elysium Creator** role; low-quality posts lose it.",
          "`/alerts`: turn gem pings on or off",
          "",
          `**⚔️ \`/raid\`**: queue an X post about ${RAID_TOPICS} for the daily raid (1 per member every 24h). Once a day (~${RAID_HOUR_UTC}:00 UTC) Raiders get one ping with every queued post to like, repost and quote.`,
          "`/raids`: join or leave the Raiders (the daily raid ping)",
          "",
          "**🌱 `/habit`**: your daily habit check-in, in the personal growth channel. `/habitboard` shows this month's leaderboard and the longest streaks.",
          "-# Check-ins and missions aren't official Montra airdrop points. Nothing here is financial advice.",
        ].join("\n"), { ephemeral: true });
      case "gem": return await gem(i, String(opt("token") ?? ""), String(opt("thesis") ?? ""));
      case "boost": return await boost(i, String(opt("link") ?? ""), String(opt("note") ?? ""));
      case "alerts": return await alertsToggle(user, i.member.roles);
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
