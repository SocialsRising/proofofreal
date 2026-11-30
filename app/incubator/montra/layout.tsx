import type { Metadata } from "next";

const TITLE = "Montra Airdrop Copilot · EARLY";
const DESC = "Free: see where any wallet stands in all five parts of the 25% MONTRA airdrop, from Montra's own data, plus missions for what to do next.";
export const metadata: Metadata = {
  title: TITLE,
  description: DESC,
  openGraph: { title: TITLE, description: DESC, url: "/incubator/montra", images: [{ url: "/montra/og.jpg", width: 1200, height: 630, alt: "EARLY AI Copilot: Montra Airdrop Optimizer is live" }] },
  twitter: { card: "summary_large_image", title: TITLE, description: DESC, images: ["/montra/og.jpg"] },
};

export default function MontraLayout({ children }: { children: React.ReactNode }) {
  return children;
}
