/* Inkubator: every address, limit and public setting in one place. Addresses were checked against Hookit's docs, each
   project's own site and the contract's on-chain name. Nothing here is secret. */

export const SITE = "https://proofofreal.app";
export const PATH = "/inkubator";
export const BRAND = "Inkubator";
export const X_TAG = "socialsrising";
export const LINKS = { x: "https://x.com/socialsrising", telegram: "https://t.me/socialsrising", hookit: "https://www.hookit.fun", hookitDocs: "https://www.hookit.fun/docs" };

type Addr = `0x${string}`;
export const ZERO: Addr = "0x0000000000000000000000000000000000000000";

export const INK_ID = 57073;
export const RPCS = ["https://rpc-gel.inkonchain.com", "https://rpc-qnd.inkonchain.com"];
export const EXPLORER = "https://explorer.inkonchain.com";
export const MULTICALL3: Addr = "0xcA11bde05977b3631167028862bE2a173976CA11";

/** Hookit's live contracts (verified source on Sourcify). */
export const HOOKIT = {
  factory: "0x8098eD381d8145682618Eb2de779dB0d06d4050a" as Addr,
  feeForward: "0xf192e89e5aB791DA047c72007c76bB56D4766EeF" as Addr,
  feeForwardId: 37,
  antiMevId: 47,
};

/* Where the $CRACK and blue chip shares go, in ETH. Both wallets are the team's. The $CRACK wallet can later point both
   shares of a coin at a distributor contract. Setting one to null locks its slider at 0 and labels it as coming.
   A coin keeps the wallets it launched with, so changing these only affects new launches. */
export const FUNDS: { crack: Addr | null; blue: Addr | null } = {
  crack: "0x0BAA1d111c54eb74092873Fb403b81B898b6E733",
  blue: "0xb62A2a8E83C3D2798C14871de1d753761363df44",
};
/** The $CRACK token on Ink. Fill this in when it's live: the page then shows the address in the fee notes and footer. */
export const CRACK_TOKEN = null as Addr | null;

/** Coins taken off our list (spam, stolen art). Lower case addresses. They still exist on chain and on Hookit. */
export const HIDDEN_COINS: string[] = [];

/** What the Crack Pass score looks at on Ink. */
export const HOLDINGS: { key: string; name: string; token?: Addr; nft?: Addr; max: number }[] = [
  { key: "hkt", name: "HKT", token: "0xcf010BA185Fd6ee6027b141e2C32614D673f8258", max: 5 },
  { key: "sentry", name: "SENTRY", token: "0x33Fff28D963ecD1aF7BFcfFD271B688a137D46B8", max: 5 },
  { key: "quotron", name: "QUOTRON", token: "0xfe858a0Dd13DB45Cc11E89902B44e139865e2012", nft: "0x69b56842c64bBEAa58A7B7659761059E34147Be1", max: 5 },
  { key: "wired", name: "WIRED", token: "0xC7d264d906B488ef6660005af5450c979F58006c", nft: "0x7c701C0148E0e965065AA05E008AC9341E6eFC6c", max: 5 },
  { key: "thinkers", name: "Thinkers", token: "0xc22727c038dAe1F8C65ee381A25450e14cBA30C3", nft: "0xf0Eb4D1EE2278b0874fb68Af83E6443c04AF7300", max: 2.5 },
  { key: "templars", name: "Templars of the Storm", nft: "0x46625E7de9894D83fca49E79cB53B5C25550cE99", max: 2.5 },
];

export const short = (a: string) => `${a.slice(0, 6)}…${a.slice(-4)}`;
