// Daily habit check-ins in #personal-growth: one a day, a streak that forgives a single missed day, and a leaderboard that
// starts fresh every month. Separate from the Elysium /checkin streaks (every key here starts with "habit:").
import { NextResponse } from "next/server";
import { env, kv, today, type Channel } from "./_discord";

export const PLANNER = "https://www.socialsengine.io/growthengine";
const bare = (s: string) => s.toLowerCase().replace(/[^a-z0-9]/g, "");
export const isGrowth = (name: string) => /gr?owth/.test(bare(name));
/** #personal-growth first, then any other growth channel. Emoji or symbols in the name don't matter. */
export const findGrowthChannel = (channels: Channel[]) => {
  const ok = channels.filter((c) => (c.type === 0 || c.type === 5) && isGrowth(c.name));
  return ok.find((c) => bare(c.name).includes("personal")) ?? ok[0];
};

/** A day runs from 10:00 UTC to 10:00 UTC, so an evening check-in counts for that evening in the US, Europe and Asia alike. */
const START = 10 * 3_600_000;
const DAY = 86_400_000;
export const habitDay = (t = Date.now()) => today(new Date(t - START));
const between = (a: string, b: string) => Math.round((Date.parse(b) - Date.parse(a)) / DAY);
/** Discord shows this in everyone's own time zone. */
const nextDay = (t = Date.now()) => `<t:${(Date.parse(habitDay(t)) + DAY + START) / 1000}:t>`;

type State = { last: string; streak: number; best: number; total: number };
const read = (raw: string | null | undefined): State => {
  try {
    const s = raw ? JSON.parse(raw) : {};
    return { last: String(s.last ?? ""), streak: Number(s.streak) || 0, best: Number(s.best) || 0, total: Number(s.total) || 0 };
  } catch { return { last: "", streak: 0, best: 0, total: 0 }; }
};
/** Alive until two days in a row are missed. */
const alive = (s: State, day: string) => !!s.last && between(s.last, day) <= 2;
const key = (user: string) => `habit:u:${user}`;
const board = (month: string) => `habit:m:${month}`;

const say = (content: string, o: { quiet?: boolean; components?: unknown[] } = {}) =>
  NextResponse.json({ type: 4, data: { content, flags: o.quiet ? 64 : 4, components: o.components, allowed_mentions: { parse: [] } } }); // 4 = no link previews
export const habitButtons = [{ type: 1, components: [
  { type: 2, style: 3, label: "✅ Check in", custom_id: "habit:go" },
  { type: 2, style: 2, label: "🏆 Leaderboard", custom_id: "habit:board" },
  { type: 2, style: 5, label: "Get a free 2027 plan", url: PLANNER },
] }];

/** The Check in button and /habit: opens a one-question form, or says it's done for today. */
export async function habitForm(user: string, channelName?: string) {
  if (channelName && !isGrowth(channelName)) return say("Habit check-ins live in the personal growth channel. See you there! 🌱", { quiet: true });
  if (!env.kvUrl) return say("Habit check-ins aren't switched on yet. Try again soon.", { quiet: true });
  const s = read(await kv<string>("GET", key(user)));
  if (s.last === habitDay()) return say(`You're done for today. 🔥 **${s.streak === 1 ? "Day 1" : `${s.streak} in a row`}**. The next check-in opens at ${nextDay()}.`, { quiet: true });
  return NextResponse.json({ type: 9, data: { custom_id: "habit:save", title: "Daily habit check-in", components: [{ type: 1, components: [
    { type: 4, custom_id: "did", style: 1, label: "What did you do today?", placeholder: "Slept 7 hours and walked 20 minutes", min_length: 3, max_length: 140, required: true },
  ] }] } });
}

const MILESTONES: Record<number, string> = {
  1: `Day one is the hardest. New here? Make a free plan with your own habits: <${PLANNER}>`,
  7: "🎉 One full week. That's how it starts.",
  14: "🎉 Two weeks. It's becoming who you are.",
  30: "🏅 Thirty! Time to move one habit up a level.",
  50: "🏅 Fifty. People will start asking how you do it.",
  100: "🏆 One hundred. Unreal.",
  200: "🏆 Two hundred. Still going.",
  365: "👑 Three hundred sixty-five. A whole year of showing up.",
};

/** The form was sent: count it once, then post it for everyone to see. */
export async function habitSave(user: string, text: string) {
  const did = text.replace(/\s+/g, " ").replace(/[`>|*_~]/g, "").trim().slice(0, 140);
  if (did.length < 3) return say("Say what you did in a few words, like \"Read 15 pages\".", { quiet: true });
  if (/https?:|www\.|discord\.(gg|com)|\]\(|\b[\w-]+\.(com|io|xyz|gg|app|net|org)\b/i.test(did)) return say("No links in check-ins, please. Just say what you did.", { quiet: true });
  if (!env.kvUrl) return say("Habit check-ins aren't switched on yet. Try again soon.", { quiet: true });
  const day = habitDay();
  const once = `habit:d:${day}:${user}`;
  if ((await kv("SET", once, "1", "NX", "EX", 172_800)) === null) return say(`You already checked in today. The next one opens at ${nextDay()}.`, { quiet: true });
  try {
    const s = read(await kv<string>("GET", key(user)));
    const back = s.total > 0 && !alive(s, day);
    s.streak = alive(s, day) ? s.streak + 1 : 1;
    s.best = Math.max(s.best, s.streak);
    s.total += 1;
    s.last = day;
    const month = board(day.slice(0, 7));
    // The person's own record first: if that fails, nothing has been counted and they can try again.
    await kv("SET", key(user), JSON.stringify(s));
    const [n] = await Promise.all([kv<string | number>("ZINCRBY", month, 1, user), kv("ZADD", "habit:streaks", s.streak, user), kv("EXPIRE", month, 100 * 86_400)]).catch(() => [null]);
    const extra = MILESTONES[s.streak] && !(back && s.streak === 1) ? `\n${MILESTONES[s.streak]}` : back ? "\nWelcome back. Starting again is the skill." : "";
    return say(`🌱 <@${user}> checked in. 🔥 **${s.streak === 1 ? "Day 1" : `${s.streak} in a row`}**${n ? `, ${n} this month` : ""}\n> ${did}${extra}`);
  } catch (e) {
    await kv("DEL", once).catch(() => null);
    throw e;
  }
}

const pairs = (xs: string[] | null) => {
  const o: [string, number][] = [];
  for (let k = 0; xs && k + 1 < xs.length; k += 2) o.push([xs[k], Number(xs[k + 1])]);
  return o;
};
const medal = (k: number) => ["🥇", "🥈", "🥉"][k] ?? `${k + 1}.`;
const monthName = (m: string) => new Date(`${m}-15T00:00:00Z`).toLocaleDateString("en-US", { month: "long", timeZone: "UTC" });

/** The most check-ins in a month. Ties go to the longer streak. */
export async function topMonth(month: string, size: number): Promise<string[]> {
  const list = pairs(await kv<string[]>("ZREVRANGE", board(month), 0, 29, "WITHSCORES"));
  if (!list.length) return [];
  const states = (await kv<(string | null)[]>("MGET", ...list.map(([id]) => key(id)))) ?? [];
  const day = habitDay();
  return list.map(([id, n], k) => { const s = read(states[k]); return { id, n, streak: alive(s, day) ? s.streak : 0 }; })
    .sort((a, b) => b.n - a.n || b.streak - a.streak).slice(0, size)
    .map((x, k) => `${medal(k)} <@${x.id}> ${x.n} check-in${x.n === 1 ? "" : "s"}${x.streak > 1 ? `, 🔥 ${x.streak} in a row` : ""}`);
}

/** The Leaderboard button (only they see it) and /habitboard (everyone sees it). */
export async function habitBoard(user: string, quiet: boolean) {
  if (!env.kvUrl) return say("The leaderboard isn't switched on yet. Try again soon.", { quiet: true });
  const day = habitDay(), month = day.slice(0, 7);
  const [top, streaks, mine, rank, score] = await Promise.all([
    topMonth(month, 10),
    kv<string[]>("ZREVRANGE", "habit:streaks", 0, 29, "WITHSCORES"),
    kv<string>("GET", key(user)),
    kv<number>("ZREVRANK", board(month), user),
    kv<string>("ZSCORE", board(month), user),
  ]);
  const ids = pairs(streaks).map(([id]) => id);
  const states = ids.length ? (await kv<(string | null)[]>("MGET", ...ids.map(key))) ?? [] : [];
  // This list keeps old scores, so only streaks that are still going count.
  const live = ids.map((id, k) => ({ id, s: read(states[k]) })).filter((x) => x.s.streak > 1 && alive(x.s, day)).sort((a, b) => b.s.streak - a.s.streak).slice(0, 5);
  const me = read(mine);
  return say([
    `**🏆 ${monthName(month)} habit check-ins**`,
    ...(top.length ? top : ["Nobody yet. Be the first!"]),
    ...(live.length ? ["", "**🔥 Longest streaks right now**", ...live.map((x, k) => `${medal(k)} <@${x.id}> ${x.s.streak} in a row`)] : []),
    "",
    me.total ? `**You:** ${score ? `${score} this month${rank !== null && rank !== undefined ? ` (#${rank + 1})` : ""}, ` : ""}${alive(me, day) ? `🔥 ${me.streak} in a row` : "no streak right now"}, best ${me.best}, ${me.total} in total` : "You haven't checked in yet. Tap Check in to start.",
    "-# One check-in a day. Miss one day and your streak is safe; miss two and it starts over. The board resets every month.",
  ].join("\n"), { quiet, components: quiet ? undefined : habitButtons });
}

const PROMPTS = [
  "What did you do for yourself today?",
  "Small counts. What did you get done?",
  "Which habit did you show up for?",
  "Never miss twice. How did today go?",
  "Ten minutes is enough. What did you do with yours?",
  "Tell us one thing you kept today.",
  "Your next check-in is the only one that matters.",
];

/** The morning post, with yesterday's standings. On the 1st it also crowns last month's top three. */
export async function habitPost(): Promise<string> {
  const day = habitDay(), month = day.slice(0, 7);
  const first = day.endsWith("-01");
  const last = habitDay(Date.parse(`${month}-01`) - DAY + START).slice(0, 7);
  const [top, won] = await Promise.all([topMonth(month, 5), first ? topMonth(last, 3) : Promise.resolve([])]);
  const date = new Date(`${day}T12:00:00Z`).toLocaleDateString("en-US", { weekday: "long", month: "long", day: "numeric", timeZone: "UTC" });
  return [
    `**🌱 Habit check-in for ${date}**`,
    PROMPTS[Math.floor(Date.parse(day) / DAY) % PROMPTS.length],
    "Tap **Check in** any time today and say what you did. One missed day never breaks your streak.",
    ...(won.length ? ["", `**👑 ${monthName(last)}'s top three**`, ...won] : []),
    ...(top.length ? ["", `**🏆 ${monthName(month)} so far**`, ...top] : ["", `The ${monthName(month)} leaderboard is empty. First check-in takes the top spot.`]),
  ].join("\n");
}
