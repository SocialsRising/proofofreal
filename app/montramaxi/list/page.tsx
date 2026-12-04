import type { Metadata } from "next";
import { ListExport } from "./ListExport";

export const metadata: Metadata = { title: "Montra Maxi · entries", robots: { index: false, follow: false } };

export default function Page() {
  return <ListExport />;
}
