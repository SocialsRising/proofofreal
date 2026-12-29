"use client";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { useState } from "react";
import { WagmiProvider, type ResolvedRegister } from "wagmi";
import { inkWagmi } from "../_lib/wagmi";

export function Providers({ children }: { children: React.ReactNode }) {
  const [qc] = useState(() => new QueryClient());
  // wagmi's global types belong to the launchpad's config; at runtime this page uses its own Ink-only one.
  return (
    <WagmiProvider config={inkWagmi as unknown as ResolvedRegister["config"]}>
      <QueryClientProvider client={qc}>{children}</QueryClientProvider>
    </WagmiProvider>
  );
}
