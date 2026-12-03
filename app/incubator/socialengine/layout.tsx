import type { Metadata } from "next";
import "./socialengine.css";

const TITLE = "Social Engine · EARLY";
const DESC = "See who holds any Elysium token on Montra, with pump.fun and Fomo wallets tagged, then batch send to them for free.";
export const metadata: Metadata = {
  title: TITLE,
  description: DESC,
  openGraph: { title: TITLE, description: DESC, url: "/incubator/socialengine", images: [{ url: "/incubator/og.png", width: 1200, height: 630, alt: "EARLY Incubator" }] },
  twitter: { card: "summary_large_image", title: TITLE, description: DESC, images: ["/incubator/og.png"] },
};

export default function SocialEngineLayout({ children }: { children: React.ReactNode }) {
  return children;
}
