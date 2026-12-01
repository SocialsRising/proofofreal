// The meme template was retired (1 Dec 2026). Old links go to the stock meme template, which has the same after-launch steps.
import { redirect } from "next/navigation";

export default async function MemeRedirect({ searchParams }: { searchParams: Promise<{ token?: string }> }) {
  const { token } = await searchParams;
  redirect(`/incubator/elysium/launch?template=stock${token && /^0x[0-9a-fA-F]{40}$/.test(token) ? `&token=${token.toLowerCase()}` : ""}`);
}
