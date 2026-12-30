import type { Metadata, Viewport } from "next";
import { Onest, Unbounded } from "next/font/google";
import "./inkubator.css";
import { Providers } from "./_components/Providers";
import { WalletButton, WalletProvider } from "./_components/Wallet";
import { BRAND, CRACK_TOKEN, EXPLORER, LAUNCH_OPEN, LINKS, PATH, SITE } from "./_lib/config";

const display = Unbounded({ subsets: ["latin"], weight: ["600", "700"], variable: "--f-display", display: "swap" });
const body = Onest({ subsets: ["latin"], weight: ["400", "500", "700"], variable: "--f-body", display: "swap" });

const TITLE = "Inkubator, the experimental onchain hub of Ink";
const DESC = "Get your Ink Credit Score and apply for the free Crack Card mint before Saturday at 4 PM PST.";
export const metadata: Metadata = {
  metadataBase: new URL(SITE), title: TITLE, description: DESC, alternates: { canonical: PATH },
  icons: { icon: [{ url: "/inkubator/icon.svg", type: "image/svg+xml" }] },
  openGraph: { title: TITLE, description: DESC, url: `${SITE}${PATH}`, siteName: BRAND, type: "website" },
  twitter: { card: "summary_large_image", title: TITLE, description: DESC, site: "@socialsrising" },
};
export const viewport: Viewport = { themeColor: "#000000", colorScheme: "dark" };

export default function InkubatorLayout({ children }: { children: React.ReactNode }) {
  return (
    <div className={`inkb ${display.variable} ${body.variable}`}>
      <Providers>
        <WalletProvider>
          <header className="top">
            <a className="brand" href={PATH}><img src="/inkubator/icon.svg" alt="" width={26} height={32} /><span>{BRAND}</span></a>
            <nav aria-label="Page"><a href={`${PATH}#apply`}>Apply</a><a href={`${PATH}#week`}>This week</a>{LAUNCH_OPEN && <a href={`${PATH}#launch`}>Launch</a>}<a href={`${PATH}#links`}>Links</a></nav>
            <WalletButton />
          </header>
          {children}
          <footer className="foot">
            <p>Made by <a href={LINKS.x} target="_blank" rel="noopener noreferrer">Socials Rising</a>. {LAUNCH_OPEN && <>Launches run on <a href={LINKS.hookitDocs} target="_blank" rel="noopener noreferrer">Hookit&apos;s</a> public contracts on Ink. </>}We aren&apos;t part of Hookit, OpenSea or Ink, and the Ink Credit Score has nothing to do with real credit.<br />{CRACK_TOKEN ? <>$CRACK is at <a href={`${EXPLORER}/token/${CRACK_TOKEN}`} target="_blank" rel="noopener noreferrer">{CRACK_TOKEN}</a>. Any other address is fake.</> : "$CRACK isn't live yet. Its address will be posted here, so don't trust any other."}</p>
            <p>{LAUNCH_OPEN && "Coins here are made by the people who launch them, and we don't review them first. Fees and holder payouts depend on trading, which can stop at any time. "}Coins and NFTs can lose all their value. Nothing here is financial advice.</p>
          </footer>
        </WalletProvider>
      </Providers>
    </div>
  );
}
