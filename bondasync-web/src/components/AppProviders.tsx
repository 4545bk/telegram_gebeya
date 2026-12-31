"use client";

import type { ReactNode } from "react";
import { CityProvider } from "./CityProvider";
import { CompareDrawer } from "./CompareDrawer";
import { CompareProvider } from "./CompareProvider";
import { KeyboardSearchShortcut } from "./KeyboardSearchShortcut";
import { LanguageProvider } from "./LanguageProvider";
import { PwaInstallBanner } from "./PwaInstallBanner";
import { WatchlistDrawer } from "./WatchlistDrawer";
import { WatchlistProvider } from "./WatchlistProvider";

export function AppProviders({ children }: { children: ReactNode }) {
  return (
    <LanguageProvider>
      <CityProvider>
        <CompareProvider>
          <WatchlistProvider>
            {children}
            <KeyboardSearchShortcut />
            <WatchlistDrawer />
            <CompareDrawer />
            <PwaInstallBanner />
          </WatchlistProvider>
        </CompareProvider>
      </CityProvider>
    </LanguageProvider>
  );
}
