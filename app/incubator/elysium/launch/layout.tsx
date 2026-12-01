import type { Metadata } from "next";

export const metadata: Metadata = {
  title: "Launch a token · EARLY Incubator",
  description: "Launch on Montra through EARLY: a MONTRA-paired token where you keep the fees, a stock meme whose holders earn NVIDIA or Anthropic 3x, or a utility token whose fees fund community buybacks.",
};

export default function LaunchLayout({ children }: { children: React.ReactNode }) {
  return children;
}
