/* Social Engine helpers: holder lists (Montra's public API), wallet-type tags read from chain, and the batch-send list parser.
   Pure functions + fetches only; no keys, no paid services. */
import { isAddress, parseUnits, type PublicClient } from "viem";
import { MONTRA_API } from "../_lib/montra";

/**
 * EIP-7702 delegate contracts that identify app wallets. A delegated wallet's code is 0xef0100 + the delegate address,
 * so this is read straight from chain. Checked against OpenSea's pump.fun / Fomo profile tags on the top $EARLY and
 * $MONTRA holders (Dec 2026): 13 of 14 wallets on the first delegate were pump.fun profiles, 11 of 13 on the second Fomo.
 */
export const APP_WALLETS = {
  pump: { delegate: "000000009b1d0af20d8c6d0a44e162d11f9b8f00", label: "pump.fun" },
  fomo: { delegate: "e6cae83bde06e4c305530e199d7217f42808555b", label: "Fomo" },
} as const;

export type Kind = "pump" | "fomo" | "smart" | "contract" | "wallet";
export const KIND_LABEL: Record<Kind, string> = { pump: "pump.fun", fomo: "Fomo", smart: "Smart wallet", contract: "Contract", wallet: "Wallet" };

/** What kind of address this is, from its on-chain code. */
export function kindOf(code: string | undefined | null): Kind {
  const c = (code ?? "0x").toLowerCase();
  if (c === "0x" || c === "") return "wallet";
  if (c.startsWith("0xef0100") && c.length === 48) {
    const d = c.slice(8);
    if (d === APP_WALLETS.pump.delegate) return "pump";
    if (d === APP_WALLETS.fomo.delegate) return "fomo";
    return "smart";
  }
  return "contract";
}

export type Holder = { address: `0x${string}`; balance: bigint; pct: number; isCreator: boolean };
export type HolderList = { holders: Holder[]; count: number; top10Pct: number; inPoolPct: number | null };

/** Top holders (up to 200) of a Montra token. Throws "unknown token" for tokens Montra doesn't list. */
export async function loadHolders(token: string): Promise<HolderList> {
  const r = await fetch(`${MONTRA_API}/api/tokens/${token.toLowerCase()}/holders?limit=200`, { signal: AbortSignal.timeout(12_000), headers: { accept: "application/json" } });
  const d = (await r.json().catch(() => null)) as { error?: string; holders?: { address: string; balance: string; pct: number; isCreator: boolean }[]; count?: number; top10Pct?: number; inPoolPct?: number } | null;
  if (!r.ok || !d || d.error || !d.holders) throw new Error(d?.error === "unknown token" ? "unknown token" : `Montra API ${r.status}`);
  const holders = d.holders
    .filter((h) => isAddress(h.address, { strict: false }))
    .map((h) => ({ address: h.address.toLowerCase() as `0x${string}`, balance: safeBig(h.balance), pct: Number(h.pct) || 0, isCreator: !!h.isCreator }));
  return { holders, count: Number(d.count) || holders.length, top10Pct: Number(d.top10Pct) || 0, inPoolPct: d.inPoolPct == null ? null : Number(d.inPoolPct) };
}
const safeBig = (s: string) => { try { return BigInt(s); } catch { return BigInt(0); } };

/** Code for many addresses, in small batches with retries (public Elysium RPCs rate-limit). */
export async function loadKinds(client: PublicClient, addrs: `0x${string}`[], onProgress?: (done: number) => void): Promise<Record<string, Kind>> {
  const out: Record<string, Kind> = {};
  const size = 20;
  for (let i = 0; i < addrs.length; i += size) {
    const chunk = addrs.slice(i, i + size);
    for (let attempt = 0; attempt < 5; attempt++) {
      const codes = await Promise.all(chunk.map((a) => client.getCode({ address: a }).then((c) => c ?? "0x").catch(() => null)));
      chunk.forEach((a, k) => { if (codes[k] != null) out[a] = kindOf(codes[k]); });
      if (codes.every((c) => c != null)) break;
      await sleep(1500 * (attempt + 1));
    }
    onProgress?.(Math.min(addrs.length, i + size));
    if (i + size < addrs.length) await sleep(350);
  }
  return out;
}
export const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

/* ---------- Batch sender list ---------- */

export const MAX_ROWS = 500;
export type SendRow = { line: number; to: `0x${string}`; amount: bigint };
export type BadRow = { line: number; text: string; why: string };
export type Parsed = { rows: SendRow[]; bad: BadRow[]; total: bigint };

const AMOUNT = /^\d+(\.\d+)?$/;

/**
 * Parses "address" or "address,amount" lines (comma, semicolon, tab or space separated; a header line is skipped).
 * Lines without an amount use `fallback`. Addresses must pass a strict checksum check when mixed-case; repeats are
 * skipped (the first line wins) and every skipped line is reported with its line number.
 */
export function parseList(text: string, decimals: number, fallback: string, opts: { exclude?: string[] } = {}): Parsed {
  const rows: SendRow[] = [], bad: BadRow[] = [];
  const seen = new Map<string, number>();
  const exclude = new Set((opts.exclude ?? []).map((a) => a.toLowerCase()));
  let total = BigInt(0);
  const fb = fallback.trim();
  text.split(/\r?\n/).forEach((rawLine, i) => {
    const line = i + 1, t = rawLine.trim().replace(/^﻿/, "");
    if (!t || t.startsWith("#")) return;
    const cells = t.split(/[,;\t ]+/).map((c) => c.trim().replace(/^["']|["']$/g, "")).filter(Boolean);
    const addr = cells[0] ?? "";
    if (rows.length === 0 && bad.length === 0 && !/^0x/i.test(addr) && /address|wallet|recipient/i.test(t)) return; // header
    const fail = (why: string) => bad.push({ line, text: t.slice(0, 80), why });
    if (!/^0x[0-9a-fA-F]{40}$/.test(addr)) return fail("not a wallet address");
    if (!isAddress(addr)) return fail("checksum doesn't match (typo?)");
    const a = addr.toLowerCase() as `0x${string}`;
    if (/^0x0{40}$/.test(a)) return fail("zero address");
    if (exclude.has(a)) return fail("that's the token contract itself");
    if (seen.has(a)) return fail(`repeat of line ${seen.get(a)}`);
    const amtText = (cells[1] ?? fb).replace(/_/g, "");
    if (!amtText) return fail("no amount (add one, or set an amount for everyone)");
    if (!AMOUNT.test(amtText)) return fail(`"${amtText.slice(0, 20)}" isn't an amount`);
    if ((amtText.split(".")[1]?.length ?? 0) > decimals) return fail(`more than ${decimals} decimals`);
    let amount: bigint;
    try { amount = parseUnits(amtText, decimals); } catch { return fail("amount isn't valid"); }
    if (amount <= BigInt(0)) return fail("amount is zero");
    if (rows.length >= MAX_ROWS) return fail(`over the ${MAX_ROWS}-row limit`);
    seen.set(a, line);
    rows.push({ line, to: a, amount });
    total += amount;
  });
  return { rows, bad, total };
}
