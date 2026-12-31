/* Quests and leaderboard points. Pure, shared by the page, the API and tests.
   Leaderboard points = Ink Credit Score + quest points + points for friends who applied. */
import { APPLY_CLOSES, BONUS_START, BONUS_TWEET, X_TAG } from "./config";

/** "comment" is checked by us straight away. "post" waits for the team, who give it 0 to `points`. */
export type QuestKind = "comment" | "post";
export type Quest = { id: string; title: string; text: string; kind: QuestKind; /** the most it can earn */ points: number; /** the post to comment on, or an optional link */ url: string; at: number; ends: number };
export type Claim = { s: "ok" | "wait" | "no"; pts: number; url: string; at: number };
/** A post waiting for the team. */
export type Review = { h: string; q: string; title: string; max: number; url: string; text: string; at: number; score: number };
export type Standing = { score: number; quests: number; friends: number; /** friends who count */ friendCount: number; /** how many of them applied during the double points */ bonusCount: number; total: number; claims: Record<string, Claim> };
export type Row = { h: string; avatar: string; pts: number };
export type Board = { quests: Quest[]; top: Row[]; of: number };

/** A friend counts once their application is in and their Ink Credit Score reaches FRIEND_SCORE. */
export const FRIEND_SCORE = 50, FRIEND_POINTS = 5, FRIEND_BONUS = 10, FRIEND_MAX = 4;
/** The two quests that are always there. The team adds the rest from its own page. */
export const VISION: Quest = { id: "vision", title: "Share the vision", text: "Post about where Inkubator is going and the free mint, in your own words. Our team reads every one. Copied posts earn nothing.", kind: "post", points: 100, url: "", at: Date.UTC(2026, 11, 30, 8), ends: APPLY_CLOSES };
/** The launch post. Counts comments from the moment it went up. We can check the comment, not the like or the repost. */
export const LAUNCH_POST: Quest = { id: "launch-post", title: "Like, comment and repost", text: "Like and repost our launch post, leave a comment on it, then paste the link to your comment.", kind: "comment", points: 20, url: "https://x.com/socialsrising/status/2138346973430476923", at: 1798656621688, ends: APPLY_CLOSES };
/** The tweet about double friend points. Null until its id is in config.ts. */
export const BONUS_POINTS = 10;
export const BONUS_POST: Quest | null = BONUS_START ? { id: "bonus-post", title: "Like, comment and repost the bonus post", text: "Like and repost our post about double friend points, leave a comment on it, then paste the link to your comment.", kind: "comment", points: BONUS_POINTS, url: `https://x.com/${X_TAG}/status/${BONUS_TWEET}`, at: BONUS_START, ends: APPLY_CLOSES } : null;
/** Every built-in quest that's open to hand in. */
export const FIXED: Quest[] = [...(BONUS_POST ? [BONUS_POST] : []), LAUNCH_POST, VISION];
export const isFixed = (id: string) => FIXED.some((q) => q.id === id);

/** What a vision post can earn. */
export const VISION_GUIDE = [["A quick post", "Up to 15"], ["Your own take or a good meme", "Up to 40"], ["A thread, video or art with real effort", "Up to 100"]] as const;
/** The most points a quest can have. */
export const QUEST_TOP = 100;

/** The best FRIEND_MAX friends count. `bonus` is how many of the `n` applied during the double points. */
export const friendPoints = (n: number, bonus = 0) => { const b = Math.min(bonus, FRIEND_MAX); return b * FRIEND_BONUS + (Math.min(n, FRIEND_MAX) - b) * FRIEND_POINTS; };
export function standing(score: number, claims: Record<string, Claim>, friends: number, bonus = 0): Standing {
  const quests = Object.values(claims).reduce((s, c) => s + (c.s === "ok" ? c.pts : 0), 0);
  const pts = friendPoints(friends, bonus);
  return { score, quests, friends: pts, friendCount: friends, bonusCount: bonus, total: score + quests + pts, claims };
}
export type Found = { author: string; text: string; /** posts this one answers or quotes, null if the lookup didn't say */ to: string[] | null };
/** Why this post can't be used for the quest, or null if it can. */
export function checkQuest(q: Quest, target: string | null, p: Found, handle: string, made: number): string | null {
  if (p.author.toLowerCase() !== handle.toLowerCase()) return `That post is by @${p.author.slice(0, 15)}. Use one from @${handle}.`;
  if (made < q.at - 60_000) return "That post is older than this quest. Make a new one.";
  if (q.kind === "comment") return target && p.to && !p.to.includes(target) ? "That isn't a comment on the quest post. Comment on it, then paste the link to your comment." : null;
  return new RegExp(`(^|[^A-Za-z0-9_])@${X_TAG}(?![A-Za-z0-9_])|inkubator`, "i").test(p.text) ? null : `Tag @${X_TAG} or mention Inkubator in your post, then try again.`;
}
export const timeLeft = (ends: number, now = Date.now()) => { const h = Math.floor((ends - now) / 3_600_000); return h < 1 ? "Ends within the hour" : h < 48 ? `Ends in ${h} hour${h === 1 ? "" : "s"}` : `Ends in ${Math.floor(h / 24)} days`; };
