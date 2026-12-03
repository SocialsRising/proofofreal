import { redirect } from "next/navigation";

// Short link: proofofreal.app/socialengine → the Social Engine inside the EARLY Incubator (keeps ?t=0x… token links).
export default async function SocialEngineRedirect({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const t = (await searchParams).t;
  const token = typeof t === "string" && /^0x[0-9a-fA-F]{40}$/.test(t) ? `?t=${t.toLowerCase()}` : "";
  redirect(`/incubator/socialengine${token}`);
}
