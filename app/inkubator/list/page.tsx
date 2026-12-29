import type { Metadata } from "next";
import { ListExport } from "./ListExport";

export const metadata: Metadata = { title: "Crack Pass applications", robots: { index: false, follow: false } };

export default function Page() {
  return <main className="narrow"><ListExport /></main>;
}
