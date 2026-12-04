import type { Metadata } from "next";
import { MaxiTest } from "./MaxiTest";
import { PATH, SITE, tierByKey } from "./_lib/maxi";
import { verify } from "./_lib/sign";

type Props = { searchParams: Promise<Record<string, string | string[] | undefined>> };
const one = (v: string | string[] | undefined) => (typeof v === "string" ? v : undefined);

// A shared result link (?r=…) shows that person's card when posted on X; the plain page shows the promo card.
export async function generateMetadata({ searchParams }: Props): Promise<Metadata> {
  const token = one((await searchParams).r);
  const r = verify(token);
  const t = r ? tierByKey(r.t)! : null;
  const title = r && t ? `@${r.h} moans at ${r.s} dB for MONTRA: ${t.name} ${t.emoji}` : "Montra Maxi Test · How loud do you MOAN for MONTRA?";
  const description = r ? "Take the Montra Maxi Test: your X + your bags → your moan level in dB. How loud do you moan?" : "Your X + your bags → your moan level in dB, from ASMR Moaner to Moaner Addict. Free, read-only, 10 seconds.";
  const image = r ? `/api/montramaxi/card?r=${encodeURIComponent(token!)}` : "/api/montramaxi/card";
  const url = r ? `${SITE}${PATH}?r=${token}` : `${SITE}${PATH}`;
  return {
    metadataBase: new URL(SITE),
    title, description,
    alternates: { canonical: `${SITE}${PATH}` },
    openGraph: { type: "website", siteName: "proofofreal", url, title, description, images: [{ url: image, width: 1200, height: 630, alt: title }] },
    twitter: { card: "summary_large_image", site: "@mememaxxers", title, description, images: [image] },
    icons: { icon: "/incubator/icon-64.png" },
  };
}

export default async function Page({ searchParams }: Props) {
  const r = verify(one((await searchParams).r));
  return <MaxiTest shared={r ? { h: r.h, s: r.s, t: r.t, n: r.n } : null} />;
}
