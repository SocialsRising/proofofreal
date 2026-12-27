// Daily habit check-ins in #personal-growth: one command (/checkinhabit), one a day, a streak that forgives a single missed
// day, and one leaderboard that starts fresh every month. People are shown by name, never tagged.
import { NextResponse } from "next/server";
import { discord, env, guildId, kv, type Channel } from "./_discord";

export const COMMAND = "checkinhabit";
const PLANNER = "https://www.socialsengine.io/growthengine";
const bare = (s: string) => s.toLowerCase().replace(/[^a-z0-9]/g, "");
const isGrowth = (name: string) => /gr?owth/.test(bare(name));
/** #personal-growth first, then any other growth channel. Emoji or symbols in the name don't matter. */
export const findGrowthChannel = (channels: Channel[]) => {
  const ok = channels.filter((c) => (c.type === 0 || c.type === 5) && isGrowth(c.name));
  return ok.find((c) => bare(c.name).includes("personal")) ?? ok[0];
};

/** A day runs from 10:00 UTC to 10:00 UTC, so an evening check-in counts for that evening in the US, Europe and Asia alike. */
const START = 10 * 3_600_000;
const DAY = 86_400_000;
export const habitDay = (t = Date.now()) => new Date(t - START).toISOString().slice(0, 10);
const between = (a: string, b: string) => Math.round((Date.parse(b) - Date.parse(a)) / DAY);

export type Member = { nick?: string | null; user: { id: string; username: string; global_name?: string | null } };
/** Their name in this server, safe to print: no formatting, no tags. */
const nameOf = (m: Member) => (m.nick || m.user.global_name || m.user.username).replace(/[`>|*~<@#\[\]\\]/g, "").replace(/\s+/g, " ").trim().slice(0, 32).replace(/_/g, "\\_") || "Someone";

type State = { name: string; last: string; streak: number; best: number; total: number };
const read = (raw: string | null | undefined): State => {
  let s: Partial<State> = {};
  try { s = (raw && JSON.parse(raw)) || {}; } catch { /* start fresh */ }
  return { name: String(s.name ?? ""), last: String(s.last ?? ""), streak: Number(s.streak) || 0, best: Number(s.best) || 0, total: Number(s.total) || 0 };
};
/** Alive until two days in a row are missed. */
const alive = (s: State, day: string) => !!s.last && between(s.last, day) <= 2;
const key = (user: string) => `habit:u:${user}`;
const board = (month: string) => `habit:m:${month}`;
const run = (n: number) => (n === 1 ? "day 1" : `${n} days in a row`);

const say = (content: string, quiet = true) =>
  NextResponse.json({ type: 4, data: { content, flags: quiet ? 64 : 4, allowed_mentions: { parse: [] } } }); // 4 = no link previews
export const habitButtons = [{ type: 1, components: [
  { type: 2, style: 3, label: "✅ Check in", custom_id: "habit:go" },
  { type: 2, style: 2, label: "🏆 Leaderboard", custom_id: "habit:board" },
  { type: 2, style: 5, label: "Free 2027 planner", url: PLANNER },
] }];

/** /checkinhabit and the Check in button: opens a one-question form, or shows the leaderboard if today is done. */
export async function habitForm(user: string, channelName?: string) {
  if (channelName && !isGrowth(channelName)) return say("Habit check-ins live in the personal growth channel. See you there! 🌱");
  if (!env.kvUrl) return say("Habit check-ins aren't switched on yet. Try again soon.");
  if (read(await kv<string>("GET", key(user))).last === habitDay()) return habitBoard(user, true);
  return NextResponse.json({ type: 9, data: { custom_id: "habit:save", title: "Daily habit check-in", components: [{ type: 1, components: [
    { type: 4, custom_id: "did", style: 1, label: "What did you do today?", placeholder: "Slept 7 hours and walked 20 minutes", min_length: 3, max_length: 140, required: true },
  ] }] } });
}

const MILESTONES: Record<number, string> = { 7: "🎉 One full week!", 30: "🏅 Thirty days! Time to move one habit up a level.", 100: "🏆 One hundred days!", 365: "👑 A whole year of showing up." };

/** The form was sent: count it once, then post it for everyone to see. */
export async function habitSave(member: Member, text: string) {
  const user = member.user.id;
  const did = text.replace(/\s+/g, " ").replace(/[`>|*_~]/g, "").replace(/[<@]/g, "").trim().slice(0, 140);
  if (did.length < 3) return say("Say what you did in a few words, like \"Read 15 pages\".");
  if (/https?:|www\.|discord\.(gg|com)|\]\(|\b[\w-]+\.(com|io|xyz|gg|app|net|org)\b/i.test(did)) return say("No links in check-ins, please. Just say what you did.");
  if (!env.kvUrl) return say("Habit check-ins aren't switched on yet. Try again soon.");
  const day = habitDay();
  const once = `habit:d:${day}:${user}`;
  if ((await kv("SET", once, "1", "NX", "EX", 172_800)) === null) return habitBoard(user, true);
  try {
    const s = read(await kv<string>("GET", key(user)));
    s.name = nameOf(member);
    s.streak = alive(s, day) ? s.streak + 1 : 1;
    s.best = Math.max(s.best, s.streak);
    s.total += 1;
    s.last = day;
    const month = board(day.slice(0, 7));
    // The person's own record first: if that fails, nothing has been counted and they can try again.
    await kv("SET", key(user), JSON.stringify(s));
    await Promise.all([kv("ZINCRBY", month, 1, user), kv("EXPIRE", month, 100 * 86_400)]).catch(() => null);
    return say(`🌱 **${s.name}** checked in, 🔥 ${run(s.streak)}\n> ${did}${MILESTONES[s.streak] ? `\n${MILESTONES[s.streak]}` : ""}`, false);
  } catch (e) {
    await kv("DEL", once).catch(() => null);
    throw e;
  }
}

/** The most check-ins in a month. Ties go to the longer streak. */
async function topMonth(month: string, size: number): Promise<string[]> {
  const xs = (await kv<string[]>("ZREVRANGE", board(month), 0, 29, "WITHSCORES")) ?? [];
  const ids = xs.filter((_, k) => k % 2 === 0);
  if (!ids.length) return [];
  const states = (await kv<(string | null)[]>("MGET", ...ids.map(key))) ?? [];
  const day = habitDay();
  const top = ids.map((id, k) => { const s = read(states[k]); return { id, name: s.name, n: Number(xs[k * 2 + 1]), streak: alive(s, day) ? s.streak : 0 }; })
    .sort((a, b) => b.n - a.n || b.streak - a.streak).slice(0, size);
  // Names are saved with each check-in; anyone from before that is looked up.
  await Promise.all(top.filter((x) => !x.name).map(async (x) => {
    x.name = await discord<Member>(`/guilds/${await guildId()}/members/${x.id}`, { signal: AbortSignal.timeout(1500) }).then(nameOf).catch(() => "Someone");
  }));
  return top.map((x, k) => `${["🥇", "🥈", "🥉"][k] ?? `${k + 1}.`} ${x.name}: ${x.n} check-in${x.n === 1 ? "" : "s"}${x.streak > 1 ? `, 🔥 ${x.streak}` : ""}`);
}
const monthName = (m: string) => new Date(`${m}-15T00:00:00Z`).toLocaleDateString("en-US", { month: "long", timeZone: "UTC" });

/** The leaderboard. Only the person who asked sees it. */
export async function habitBoard(user: string, done = false) {
  if (!env.kvUrl) return say("The leaderboard isn't switched on yet. Try again soon.");
  const day = habitDay(), month = day.slice(0, 7);
  const [top, mine, score] = await Promise.all([topMonth(month, 10), kv<string>("GET", key(user)), kv<string>("ZSCORE", board(month), user)]);
  const me = read(mine);
  const next = `<t:${(Date.parse(day) + DAY + START) / 1000}:t>`; // shown in everyone's own time zone
  return say([
    ...(done ? [`You're done for today. The next check-in opens at ${next}.`, ""] : []),
    `**🏆 ${monthName(month)} leaderboard**`,
    ...(top.length ? top : ["Nobody yet. Be the first!"]),
    "",
    me.total ? `**You:** ${score ?? 0} this month, ${alive(me, day) ? `🔥 ${run(me.streak)}` : "no streak right now"}, best ${me.best}` : `You haven't checked in yet. Type /${COMMAND} to start.`,
  ].join("\n"));
}

/** The morning post with this month's top five. On the 1st it shows last month's top three instead. */
export async function habitPost(): Promise<string> {
  const day = habitDay(), month = day.slice(0, 7);
  const last = habitDay(Date.parse(`${month}-01`) - DAY + START).slice(0, 7);
  const won = day.endsWith("-01") ? await topMonth(last, 3) : [];
  const top = won.length ? [] : await topMonth(month, 5);
  return [
    "**🌱 What did you do for yourself today?**",
    "Check in any time. Miss one day and your streak is safe. Miss two and it starts over.",
    ...(won.length ? ["", `**👑 ${monthName(last)}'s top three**`, ...won, `The ${monthName(month)} leaderboard starts now.`] : []),
    ...(top.length ? ["", `**🏆 ${monthName(month)} leaderboard**`, ...top] : []),
  ].join("\n");
}
