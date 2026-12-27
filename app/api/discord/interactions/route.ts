// The Growth Engine bot: /checkinhabit, its form, and the Check in and Leaderboard buttons on the daily post.
// Discord calls this URL; every request is signature-checked before anything else runs.
import { NextResponse } from "next/server";
import { guildId, verifyDiscord } from "../_discord";
import { COMMAND, habitBoard, habitForm, habitSave, type Member } from "../_habits";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

type Interaction = {
  type: number; guild_id?: string; channel?: { name?: string }; member?: Member;
  data?: { name?: string; custom_id?: string; components?: { components?: { value?: string }[] }[] };
};
const quiet = (content: string) => NextResponse.json({ type: 4, data: { content, flags: 64, allowed_mentions: { parse: [] } } });

export async function POST(req: Request) {
  const body = await req.text();
  if (!verifyDiscord(body, req.headers.get("x-signature-ed25519"), req.headers.get("x-signature-timestamp"))) return new NextResponse("Bad signature", { status: 401 });
  let i: Interaction;
  try { i = JSON.parse(body); } catch { return new NextResponse("Bad request", { status: 400 }); }
  if (i.type === 1) return NextResponse.json({ type: 1 }); // Discord's PING
  if (!i.data || !i.member || !i.guild_id || i.guild_id !== (await guildId().catch(() => ""))) return quiet("This bot only works in our server.");
  const user = i.member.user.id;
  try {
    if (i.type === 2 && i.data.name === COMMAND) return await habitForm(user, i.channel?.name);
    if (i.type === 3 && i.data.custom_id === "habit:go") return await habitForm(user);
    if (i.type === 3 && i.data.custom_id === "habit:board") return await habitBoard(user);
    if (i.type === 5 && i.data.custom_id === "habit:save") return await habitSave(i.member, i.data.components?.[0]?.components?.[0]?.value ?? "");
  } catch { return quiet("That didn't work. Try again in a minute."); }
  return quiet(`That's been retired. Type /${COMMAND} in the personal growth channel instead.`);
}
