import "server-only";
/* Page metadata and the shared-result lookup for /montramaxi, /montramaxi?r=… and /montramaxi/<id>. A shared result
   makes the page unfurl on X as that person's card. */
import type { Metadata } from "next";
import { cache } from "react";
import { PATH, SITE, tierByKey, type Result } from "./maxi";
import { verify } from "./sign";
import { K, SHORT_ID, kv } from "./store";

export type Shared = { token: string; r: Result } | null;

/** A short link id → its signed result (null when unknown, expired or the store is off). */
export const sharedById = cache(async (id: string): Promise<Shared> => {
  if (!SHORT_ID.test(id)) return null;
  const token = await kv<string | null>("GET", K.short(id)).catch(() => null);
  const r = verify(token);
  return token && r ? { token, r } : null;
});

export const sharedByToken = (token: string | undefined): Shared => {
  const r = verify(token);
  return token && r ? { token, r } : null;
};

export function maxiMetadata(s: Shared, url: string): Metadata {
  const t = s ? tierByKey(s.r.t) : null;
  const title = s && t ? `@${s.r.h} moans at ${s.r.s} dB for $MONTRA: ${t.name} ${t.emoji}` : "Montra Maxi Test: how loud do you moan for $MONTRA?";
  const description = s
    ? "Take the Montra Maxi Test and find out how loud you moan for $MONTRA."
    : "Your X and your $MONTRA, $EARLY and $MOAN bags, measured in decibels. From ASMR Moaner to Moaner Addict.";
  const image = s ? `/api/montramaxi/card?r=${encodeURIComponent(s.token)}` : "/api/montramaxi/card";
  return {
    metadataBase: new URL(SITE),
    title, description,
    alternates: { canonical: `${SITE}${PATH}` },
    openGraph: { type: "website", siteName: "proofofreal", url, title, description, images: [{ url: image, width: 1200, height: 630, alt: title }] },
    twitter: { card: "summary_large_image", site: "@mememaxxers", title, description, images: [image] },
    icons: { icon: "/incubator/icon-64.png" },
  };
}

export const sharedProps = (s: Shared) => (s ? { h: s.r.h, s: s.r.s, t: s.r.t, n: s.r.n } : null);
