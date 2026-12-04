import type { Metadata } from "next";
import { MaxiTest } from "./MaxiTest";
import { PATH, SITE } from "./_lib/maxi";
import { maxiMetadata, sharedByToken, sharedProps } from "./_lib/meta";

type Props = { searchParams: Promise<Record<string, string | string[] | undefined>> };
const one = (v: string | string[] | undefined) => (typeof v === "string" ? v : undefined);

// ?r=<signed result> is the long-form share link (used when the board store is off, and by early posts).
export async function generateMetadata({ searchParams }: Props): Promise<Metadata> {
  const token = one((await searchParams).r);
  const s = sharedByToken(token);
  return maxiMetadata(s, s ? `${SITE}${PATH}?r=${token}` : `${SITE}${PATH}`);
}

export default async function Page({ searchParams }: Props) {
  return <MaxiTest shared={sharedProps(sharedByToken(one((await searchParams).r)))} />;
}
