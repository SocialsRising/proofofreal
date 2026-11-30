// proofofreal.app/montra → the EARLY Montra Copilot (keeps ?w= if someone shares a wallet link).
import { redirect } from "next/navigation";

export default async function MontraShortcut({ searchParams }: { searchParams: Promise<{ w?: string }> }) {
  const { w } = await searchParams;
  redirect(`/incubator/montra${w && /^0x[0-9a-fA-F]{40}$/.test(w) ? `?w=${w.toLowerCase()}` : ""}`);
}
