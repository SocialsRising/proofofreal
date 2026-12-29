"use client";
/* Wallet connect dialog, shared by the header, the application and the launch form. */
import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from "react";
import { useAccount, useConnect, useDisconnect } from "wagmi";
import { PATH, SITE, short } from "../_lib/config";
import { plainError } from "../_lib/client";

const Ctx = createContext<() => void>(() => {});
export const useOpenWallet = () => useContext(Ctx);

/** A native dialog: traps focus, closes on Escape and on a click outside. */
export function Sheet({ open, onClose, label, children }: { open: boolean; onClose: () => void; label: string; children: React.ReactNode }) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => { const d = ref.current; if (!d) return; if (open && !d.open) d.showModal(); if (!open && d.open) d.close(); }, [open]);
  return (
    <dialog ref={ref} className="sheet" aria-label={label} onClose={onClose} onCancel={(e) => { e.preventDefault(); onClose(); }} onClick={(e) => { if (e.target === e.currentTarget) onClose(); }}>
      {open && <div className="sheet-in"><button type="button" className="sheet-x" onClick={onClose} aria-label="Close"><svg viewBox="0 0 16 16" width="16" height="16" aria-hidden><path d="M3 3l10 10M13 3L3 13" stroke="currentColor" strokeWidth="2" strokeLinecap="round" /></svg></button>{children}</div>}
    </dialog>
  );
}

export function WalletProvider({ children }: { children: React.ReactNode }) {
  const [open, setOpen] = useState(false), [err, setErr] = useState("");
  const { isConnected } = useAccount();
  const { connectors, connectAsync, isPending } = useConnect();
  const show = useCallback(() => { setErr(""); setOpen(true); }, []);
  const [env, setEnv] = useState({ phone: false, injected: true });
  useEffect(() => { if (open) setEnv({ phone: /android|iphone|ipad/i.test(navigator.userAgent), injected: "ethereum" in window }); }, [open]);
  useEffect(() => { if (isConnected) setOpen(false); }, [isConnected]);
  const list = useMemo(() => {
    const named = connectors.filter((c) => c.type === "injected" && c.id !== "injected");
    // The generic "browser wallet" entry is only useful when wallets didn't introduce themselves.
    return connectors.filter((c) => c.id !== "injected" || (!named.length && env.injected)).filter((c, i, a) => a.findIndex((x) => x.name === c.name) === i);
  }, [connectors, env]);
  const here = `${SITE.replace("https://", "")}${PATH}`;
  return (
    <Ctx.Provider value={show}>
      {children}
      <Sheet open={open} onClose={() => setOpen(false)} label="Connect a wallet">
        <h2>Connect a wallet</h2>
        <p className="soft">Connecting only shares your address. We never ask for a seed phrase.</p>
        <div className="wallets">
          {list.map((c) => (
            <button key={c.uid} type="button" className="btn line" disabled={isPending} onClick={() => { setErr(""); connectAsync({ connector: c }).catch((e) => setErr(plainError(e))); }}>
              {c.icon && /^(data:image|https:)/.test(c.icon) ? <img src={c.icon} alt="" width={24} height={24} /> : <span className="dot-egg" aria-hidden />}{c.id === "injected" ? "Browser wallet" : c.name}
            </button>
          ))}
          {env.phone && !env.injected && <>
            <a className="btn line" href={`https://metamask.app.link/dapp/${here}`}><span className="dot-egg" aria-hidden />Open this page in MetaMask</a>
            <a className="btn line" href={`https://rnbwapp.com/dapp?url=${encodeURIComponent(`${SITE}${PATH}`)}`}><span className="dot-egg" aria-hidden />Open this page in Rainbow</a>
          </>}
        </div>
        {err && <p className="err" role="alert">{err}</p>}
      </Sheet>
    </Ctx.Provider>
  );
}

export function WalletButton() {
  const { address } = useAccount();
  const { disconnect } = useDisconnect();
  const openWallet = useOpenWallet();
  const [ready, setReady] = useState(false);
  useEffect(() => setReady(true), []);
  if (!ready || !address) return <button type="button" className="btn line small" onClick={openWallet}>Connect</button>;
  return <button type="button" className="btn line small" onClick={() => disconnect()} title="Disconnect this wallet">{short(address)}</button>;
}
