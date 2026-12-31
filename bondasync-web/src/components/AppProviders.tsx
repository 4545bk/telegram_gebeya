"use client";

import type { ReactNode } from "react";
import { CityProvider } from "./CityProvider";
import { CompareDrawer } from "./CompareDrawer";
import { CompareProvider } from "./CompareProvider";
import { LanguageProvider } from "./LanguageProvider";
import { WatchlistDrawer } from "./WatchlistDrawer";
import { WatchlistProvider } from "./WatchlistProvider";

export function AppProviders({ children }: { children: ReactNode }) {
  return (
    <LanguageProvider>
      <CityProvider>
        <CompareProvider>
          <WatchlistProvider>
            {children}
            <WatchlistDrawer />
            <CompareDrawer />
          </WatchlistProvider>
        </CompareProvider>
      </CityProvider>
    </LanguageProvider>
  );
}
