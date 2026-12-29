"use client";

import type { ReactNode } from "react";
import { LanguageProvider } from "./LanguageProvider";
import { WatchlistDrawer } from "./WatchlistDrawer";
import { WatchlistProvider } from "./WatchlistProvider";

export function AppProviders({ children }: { children: ReactNode }) {
  return (
    <LanguageProvider>
      <WatchlistProvider>
        {children}
        <WatchlistDrawer />
      </WatchlistProvider>
    </LanguageProvider>
  );
}
