"use client";

import type { ReactNode } from "react";
import { CityProvider } from "./CityProvider";
import { LanguageProvider } from "./LanguageProvider";
import { WatchlistDrawer } from "./WatchlistDrawer";
import { WatchlistProvider } from "./WatchlistProvider";

export function AppProviders({ children }: { children: ReactNode }) {
  return (
    <LanguageProvider>
      <CityProvider>
        <WatchlistProvider>
          {children}
          <WatchlistDrawer />
        </WatchlistProvider>
      </CityProvider>
    </LanguageProvider>
  );
}
