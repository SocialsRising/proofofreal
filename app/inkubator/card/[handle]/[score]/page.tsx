/* One person's shared Crack Card. X and chat apps read the picture from here, and visitors get a button to scan their own.
   The score and colour in the address only keep X from showing an old picture: what's shown is always the saved card. */
import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { cache } from "react";
import { Countdown } from "../../../_components/Countdown";
import { Seen } from "../../../_components/Seen";
import { PATH, SITE, applyClosed } from "../../../_lib/config";
import { cleanHandle } from "../../../_lib/launch";
import { stage } from "../../../_lib/score";
import { sharedCard } from "../../../_lib/shared";
import { storeOn, type Shared } from "../../../_lib/store";

export const dynamic = "force-dynamic";
type Props = { params: Promise<{ handle: string; score: string }> };
const find = cache(async (raw: string) => { const h = cleanHandle(raw); return h && storeOn() ? sharedCard(h).catch(() => null) : null; });
const mark = (c: Shared) => `${c.score}${c.color && c.color !== "violet" ? `-${c.color}` : ""}`;
const image = (c: Shared) => `${SITE}/api/inkubator/card/${c.h}?v=${mark(c)}`;

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const c = await find((await params).handle);
  if (!c) return {};
  const t = `@${c.h} has an Ink Credit Score of ${c.score}`, d = applyClosed() ? "The Crack Card is a free mint on Ink." : "What's yours? Scan yourself and apply for the free Crack Card mint on Ink.", images = [{ url: image(c), width: 1200, height: 630, alt: `${t}, ${stage(c.score).name}` }];
  const url = `${SITE}${PATH}/card/${c.h}/${mark(c)}`;
  return { title: t, description: d, alternates: { canonical: url }, robots: { index: false }, openGraph: { title: t, description: d, url, images, type: "website" }, twitter: { card: "summary_large_image", title: t, description: d, site: "@socialsrising", images } };
}
export default async function Page({ params }: Props) {
  const c = await find((await params).handle);
  if (!c) redirect(PATH);
  const closed = applyClosed();
  return (
    <main className="shared">
      <Seen step="card_view" />
      <img src={image(c).replace(SITE, "")} alt={`@${c.h}'s Crack Card. Ink Credit Score ${c.score}, ${stage(c.score).name}`} width={1200} height={630} />
      <h1>@{c.h} scored {c.score}{closed ? "" : ". What's yours?"}</h1>
      {!closed && <Countdown />}
      <a className="btn main big" href={`${PATH}?ref=${c.h}`}>{closed ? "See the Inkubator" : "Get my Ink Credit Score"}</a>
      <p className="fine">{closed ? "Crack Card applications are closed." : "Scan yourself and apply for the Crack Card, a free mint on Ink."}</p>
    </main>
  );
}
