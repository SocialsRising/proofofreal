/* The vision on its own page, with its own picture on X, so people can share just this. */
import type { Metadata } from "next";
import { Vision } from "../_components/Vision";
import { PATH, SITE } from "../_lib/config";
import { cleanHandle } from "../_lib/launch";

const t = "The future is written in Ink", d = "Inkubator is the home for new onchain games, trading experiments and AI apps on Ink. Read the plan and apply for the free mint.", url = `${SITE}${PATH}/vision`;
export const metadata: Metadata = { title: `${t} | Inkubator`, description: d, alternates: { canonical: url }, openGraph: { title: t, description: d, url, type: "website" }, twitter: { card: "summary_large_image", title: t, description: d, site: "@socialsrising" } };

export default async function Page({ searchParams }: { searchParams: Promise<{ ref?: string | string[] }> }) {
  const { ref } = await searchParams;
  return <main><Vision page by={cleanHandle(typeof ref === "string" ? ref : "") ?? undefined} /></main>;
}
