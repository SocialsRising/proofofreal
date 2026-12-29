// Wallet setup for the Inkubator only: Ink is the only chain, and wallets show "Inkubator" when asked to connect.
import { defineChain } from "viem";
import { cookieStorage, createConfig, createStorage, fallback, http } from "wagmi";
import { coinbaseWallet, injected } from "wagmi/connectors";
import { BRAND, EXPLORER, INK_ID, MULTICALL3, RPCS } from "./config";

export const inkChain = defineChain({
  id: INK_ID, name: "Ink", nativeCurrency: { name: "Ether", symbol: "ETH", decimals: 18 },
  rpcUrls: { default: { http: RPCS } }, blockExplorers: { default: { name: "Ink Explorer", url: EXPLORER } }, contracts: { multicall3: { address: MULTICALL3 } },
});
export const inkWagmi = createConfig({
  chains: [inkChain],
  connectors: [injected(), coinbaseWallet({ appName: BRAND, preference: "all" })],
  storage: createStorage({ storage: cookieStorage, key: "inkubator" }),
  ssr: true,
  transports: { [inkChain.id]: fallback(RPCS.map((u) => http(u, { batch: { batchSize: 20, wait: 16 } }))) },
});
