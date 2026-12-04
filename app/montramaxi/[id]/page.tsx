import type { Metadata } from "next";
import { MaxiTest } from "../MaxiTest";
import { PATH, SITE } from "../_lib/maxi";
import { maxiMetadata, sharedById, sharedProps } from "../_lib/meta";

// Short share link: /montramaxi/<id> → that person's result card on X, and the test below it.
type Props = { params: Promise<{ id: string }> };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { id } = await params;
  const s = await sharedById(id);
  return maxiMetadata(s, s ? `${SITE}${PATH}/${id}` : `${SITE}${PATH}`);
}

export default async function Page({ params }: Props) {
  const { id } = await params;
  return <MaxiTest shared={sharedProps(await sharedById(id))} />;
}
