import "server-only";
/* Personal share pages. A card is only saved here once its owner chooses to share it, and it only holds what the picture
   shows: handle, X picture, score and title. No wallets, coins or answers. */
import { contested } from "./apply";
import { title, type Color } from "./cracks";
import { K, SHARED_TTL, kv, kvMany, type App, type Shared } from "./store";

export const shape = (a: App, color: Color = "violet"): Shared => ({ color, h: a.h, avatar: a.avatar, score: a.total, title: title(a.parts), since: a.x.created ? new Date(a.x.created).getUTCFullYear() : null });
/** Saves the public card. False if someone else also claims this X account, so nobody can publish a card for them. */
export async function publish(a: App, isIn: boolean, who: string, color: Color) {
  if (!isIn && (await contested(a, who))) return false;
  await kvMany([["SET", K.card(a.h), JSON.stringify(shape(a, color)), "EX", SHARED_TTL]]);
  return true;
}
export async function sharedCard(handle: string): Promise<Shared | null> {
  const raw = await kv<string | null>("GET", K.card(handle));
  return raw ? (JSON.parse(raw) as Shared) : null;
}
