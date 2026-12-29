/* Builds a Hookit launch: the packed settings word, the plugin list, the metadata and the final arguments.
   No wallet code in here, so the same functions are used by the page, the server checks and the simulation tests. */
import { decodeAbiParameters, encodeAbiParameters, parseAbi, parseAbiParameters, parseEther, type Address, type Hex } from "viem";
import { HOOKIT, SITE, ZERO } from "./config";
import { extra, shares, type Split } from "./fees";

export const SUPPLY = parseEther("1000000000");
/** Launch protection, always on: an extra buy fee that starts at 50% and fades to zero over the first 30 seconds. */
export const SNIPE = { bps: 5000, seconds: 30 };
/** How often holder rewards are shared out, in seconds. */
export const EPOCH = 3600;
/** First buy choices, in basis points of the starting market value (Hookit's limit is 2.5%). */
export const FIRST_BUYS = [0, 100, 250];

export const factoryAbi = parseAbi([
  "struct Market { address quote; uint16 bps; }",
  "struct LaunchParams { string name; string symbol; string metadataURI; uint256 totalSupply; Market[] markets; int24 tickSpacing; uint32 hookId; bytes hookConfig; uint256 devBuyQuoteIn; uint256 minDevBuyTokensOut; }",
  "struct LaunchInfo { address token; address creator; address hook; uint32 hookId; uint8 marketCount; uint8 preset; int24 tickSpacing; uint24 poolFee; uint64 launchedAt; bytes32 configHash; uint256 bitmask; uint256 vestPacked; }",
  "function launch(LaunchParams p) payable returns (uint256 launchId, address token, bytes32 poolId)",
  "function launchFee() view returns (uint256)",
  "function mcapQuoteFor(address token) view returns (uint256)",
  "function maxDevBuyBps() view returns (uint16)",
  "function tokenLaunchId(address token) view returns (uint256)",
  "function launches(uint256 id) view returns (LaunchInfo)",
  "event TokenLaunched(uint256 indexed launchId, address indexed token, address indexed creator, bytes32 poolId, address hook, uint32 hookId, uint8 marketCount, bytes32 configHash)",
  "error WrongMsgValue(uint256 need, uint256 got)", "error DevBuyTooLarge()", "error FeeCapExceeded()", "error InvalidHookConfig()", "error InvalidMarketBps()", "error InvalidSupply()", "error LaunchReentrant()",
]);
export const forwardAbi = parseAbi([
  "function state(address token) view returns (address hook, address controller, address quote, uint256 funded, uint256 paid, uint256 owedTotal, uint256 pending, address[] recipients, uint16[] shares, uint256[] owed)",
  "function forward(address token) returns (uint256 amount)",
  "function claimable(address token, address recipient) view returns (uint256 amount)",
]);
export const tokenAbi = parseAbi(["function name() view returns (string)", "function symbol() view returns (string)", "function metadataURI() view returns (string)"]);

/** Hookit's settings word. Fields for switched-off features must stay zero or the launch is rejected. */
export function packModules(m: { tax: number; toCreator: number; holders: number; snipe: boolean }): bigint {
  let w = BigInt(0);
  const flag = (on: boolean, bit: number) => { if (on) w |= BigInt(1) << BigInt(bit); };
  const put = (v: number, shift: number) => { w |= BigInt(v) << BigInt(shift); };
  flag(m.snipe, 0); flag(m.toCreator > 0, 4); flag(m.holders > 0, 145);
  put(m.tax, 7);
  if (m.snipe) { put(SNIPE.seconds, 23); put(SNIPE.bps, 95); }
  if (m.toCreator) put(m.toCreator, 55);
  if (m.holders) { put(m.holders, 146); put(EPOCH, 228); }
  return w;
}
const field = (w: bigint, shift: number, bits = 16) => Number((w >> BigInt(shift)) & ((BigInt(1) << BigInt(bits)) - BigInt(1)));

const PLUGIN_INIT = parseAbiParameters("(address[] recipients, uint16[] shares, address controller)");
const CONFIG = parseAbiParameters("(uint16 version, uint256 modules, uint256 vestPacked, (uint32 moduleId, uint16 potBps, bytes initData)[] plugins)");

export type Funds = { crack: Address | null; blue: Address | null };
/** Turns a fee split into Hookit's launch config. Throws if a share has no wallet to go to. */
export function hookConfig(s: Split, funds: Funds): Hex {
  if ((s.crack && !funds.crack) || (s.blue && !funds.blue)) throw new Error("That share has no fund wallet yet.");
  const tax = extra(s), fund = s.crack + s.blue;
  const [toCreator, holders, forward] = shares([s.you, s.holders, fund]);
  const plugins: { moduleId: number; potBps: number; initData: Hex }[] = [];
  if (fund) {
    // One wallet may be used for both funds: Hookit wants distinct recipients, so merge them.
    const list = [[funds.crack, s.crack], [funds.blue, s.blue]].filter(([, v]) => v) as [Address, number][];
    const same = list.length === 2 && list[0][0].toLowerCase() === list[1][0].toLowerCase();
    const recipients = same ? [list[0][0]] : list.map(([a]) => a);
    const parts = same ? [10_000] : shares(list.map(([, v]) => v));
    // The first fund wallet can later point these two shares at a distributor contract. It can't touch anything else.
    plugins.push({ moduleId: HOOKIT.feeForwardId, potBps: forward, initData: encodeAbiParameters(PLUGIN_INIT, [{ recipients, shares: parts, controller: recipients[0] }]) });
  }
  plugins.push({ moduleId: HOOKIT.antiMevId, potBps: 0, initData: "0x" });
  return encodeAbiParameters(CONFIG, [{ version: 1, modules: packModules({ tax, toCreator, holders, snipe: true }), vestPacked: BigInt(0), plugins }]);
}

/** Reads a live coin's split back from the chain, so the list shows what is really set and not what someone claims. */
export function readSplit(bitmask: bigint, fwd: { recipients: readonly string[]; shares: readonly number[] } | null, funds: Funds): { split: Split; other: number } {
  const tax = field(bitmask, 7);
  const you = Math.round((tax * field(bitmask, 55)) / 10_000), holders = Math.round((tax * field(bitmask, 146)) / 10_000);
  const rest = Math.max(0, tax - you - holders);
  let crack = 0, blue = 0;
  if (rest && fwd) fwd.recipients.forEach((r, i) => {
    const v = (rest * fwd.shares[i]) / 10_000;
    if (funds.crack && r.toLowerCase() === funds.crack.toLowerCase()) crack += v;
    else if (funds.blue && r.toLowerCase() === funds.blue.toLowerCase()) blue += v;
  });
  crack = Math.round(crack); blue = Math.round(blue);
  return { split: { you, holders, crack, blue }, other: Math.max(0, rest - crack - blue) };
}

/* ---- names, links, metadata ---- */
export const cleanName = (v: string) => v.replace(/[\u0000-\u001f\u007f\u200b-\u200f\u202a-\u202e\u2066-\u2069]/g, "").replace(/\s+/g, " ").trimStart().slice(0, 32);
export const cleanTicker = (v: string) => v.toUpperCase().replace(/[^A-Z0-9]/g, "").slice(0, 10);
export const cleanText = (v: string, max: number) => v.replace(/[\u0000-\u0008\u000b-\u001f\u007f\u202a-\u202e\u2066-\u2069]/g, "").trim().slice(0, max);
/** A real https link with no sign-in tricks, or "". X links must point at X. */
export function cleanLink(raw: string, kind: "x" | "web"): string {
  let s = raw.trim();
  if (!s) return "";
  if (kind === "x" && /^@?[A-Za-z0-9_]{1,15}$/.test(s)) s = `https://x.com/${s.replace(/^@/, "")}`;
  if (!/^[a-z]+:\/\//i.test(s)) s = `https://${s}`;
  try {
    const u = new URL(s);
    if (u.protocol !== "https:" || u.username || u.password || !u.hostname.includes(".") || s.length > 200) return "";
    if (kind === "x" && !/^(www\.|mobile\.)?(x|twitter)\.com$/i.test(u.hostname)) return "";
    return u.toString();
  } catch { return ""; }
}

/** An X username from "@name", "name" or a profile link, or null. */
export const cleanHandle = (raw: string) => {
  const s = raw.trim().replace(/^(https?:\/\/)?(www\.|mobile\.)?(x|twitter)\.com\//i, "").replace(/^@/, "").split(/[/?#\s]/)[0];
  return /^[A-Za-z0-9_]{1,15}$/.test(s) ? s : null;
};

export const LOGO_ID = /^[0-9a-f]{32}$/;
export const LOGO_BASE = `${SITE}/api/inkubator/logo/`;
export const logoUrl = (id: string) => `${LOGO_BASE}${id}`;
export type Meta = { name: string; symbol: string; description: string; image: string; twitter?: string; website?: string; /** X username the creator named, public like the rest */ referrer?: string };

const b64 = (s: string) => { let out = ""; for (const b of new TextEncoder().encode(s)) out += String.fromCharCode(b); return btoa(out); };
const unb64 = (s: string) => new TextDecoder().decode(Uint8Array.from(atob(s), (c) => c.charCodeAt(0)));
const DATA = "data:application/json;base64,";
/** The coin's details live inside the coin itself, so they can't go missing or be edited later. */
export const metadataUri = (m: Meta) => DATA + b64(JSON.stringify({ ...m, app: "hookit", version: 1 }));
export function readMetadata(uri: string): Meta | null {
  if (!uri.startsWith(DATA) || uri.length > 6000) return null;
  try {
    const m = JSON.parse(unb64(uri.slice(DATA.length))) as Meta;
    return m && typeof m.image === "string" ? m : null;
  } catch { return null; }
}
/** The logo id if this coin's image was uploaded through the Inkubator, else null. */
export const ourLogo = (m: Meta | null) => { const id = m?.image.startsWith(LOGO_BASE) ? m.image.slice(LOGO_BASE.length) : ""; return LOGO_ID.test(id) ? id : null; };

export function launchArgs(a: { name: string; symbol: string; uri: string; split: Split; funds: Funds; firstBuy: bigint }) {
  return {
    name: a.name, symbol: a.symbol, metadataURI: a.uri, totalSupply: SUPPLY,
    markets: [{ quote: ZERO, bps: 10_000 }], tickSpacing: 60, hookId: 0,
    hookConfig: hookConfig(a.split, a.funds), devBuyQuoteIn: a.firstBuy, minDevBuyTokensOut: BigInt(0),
  } as const;
}
/** First buy in wei. Rounded down so it can never cross Hookit's limit. */
export const firstBuyWei = (mcapQuote: bigint, bps: number) => (mcapQuote * BigInt(bps)) / BigInt(10_000);

/** For tests: decode a config back into its parts. */
export const decodeConfig = (c: Hex) => decodeAbiParameters(CONFIG, c)[0];
export const decodeForward = (d: Hex) => decodeAbiParameters(PLUGIN_INIT, d)[0];
