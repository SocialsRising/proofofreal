import type { Metadata } from "next";
import { ListExport } from "./ListExport";
import { Payouts } from "./Payouts";

export const metadata: Metadata = { title: "Inkubator team page", robots: { index: false, follow: false } };

export default function Page() {
  return <main className="narrow"><ListExport /><Payouts /></main>;
}
