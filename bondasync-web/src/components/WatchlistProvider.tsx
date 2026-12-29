"use client";

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from "react";
import type { CatalogItem, Category, ListingStatus } from "@/lib/listings";
import { recordItemTasteSignal } from "@/lib/taste";
import { haptic } from "@/lib/telegram";

const STORAGE_KEY = "tg_gebeya_watchlist_v1";
const MAX_SAVED_ITEMS = 60;

export interface SavedListingSnapshot {
  id: string;
  channel: string;
  messageId: number;
  title: string;
  priceETB: number | null;
  category: Category;
  size: string | null;
  location: string | null;
  status: ListingStatus;
  image: string | null;
  postUrl: string;
  savedAt: string;
}

interface WatchlistContextValue {
  savedItems: SavedListingSnapshot[];
  savedCount: number;
  isSaved: (id: string) => boolean;
  toggleSave: (item: CatalogItem) => void;
  removeSaved: (id: string) => void;
  clearSaved: () => void;
  drawerOpen: boolean;
  setDrawerOpen: (open: boolean) => void;
}

const WatchlistContext = createContext<WatchlistContextValue | null>(null);

function toSnapshot(item: CatalogItem): SavedListingSnapshot {
  return {
    id: item.id,
    channel: item.channel,
    messageId: item.messageId,
    title: item.title,
    priceETB: item.priceETB,
    category: item.category,
    size: item.size,
    location: item.location,
    status: item.status,
    image: item.images[0] ?? null,
    postUrl: item.postUrl,
    savedAt: new Date().toISOString(),
  };
}

export function WatchlistProvider({ children }: { children: ReactNode }) {
  const [savedItems, setSavedItems] = useState<SavedListingSnapshot[]>([]);
  const [drawerOpen, setDrawerOpen] = useState(false);

  useEffect(() => {
    try {
      const raw = window.localStorage.getItem(STORAGE_KEY);
      if (!raw) return;
      const parsed = JSON.parse(raw) as unknown;
      if (Array.isArray(parsed)) {
        const valid = parsed.filter(
          (item): item is SavedListingSnapshot =>
            typeof item === "object" &&
            item !== null &&
            typeof (item as SavedListingSnapshot).id === "string" &&
            typeof (item as SavedListingSnapshot).channel === "string" &&
            typeof (item as SavedListingSnapshot).messageId === "number"
        );
        setSavedItems(valid.slice(0, MAX_SAVED_ITEMS));
      }
    } catch {
      // Ignore corrupt or blocked localStorage
    }
  }, []);

  const persist = useCallback((next: SavedListingSnapshot[]) => {
    try {
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify(next));
    } catch {
      // Ignore storage quota or WebView errors
    }
  }, []);

  const savedIdSet = useMemo(
    () => new Set(savedItems.map((i) => i.id)),
    [savedItems]
  );

  const isSaved = useCallback((id: string) => savedIdSet.has(id), [savedIdSet]);

  const toggleSave = useCallback(
    (item: CatalogItem) => {
      haptic("light");
      setSavedItems((prev) => {
        const exists = prev.some((entry) => entry.id === item.id);
        if (!exists) {
          recordItemTasteSignal(item, "save");
        }
        const next = exists
          ? prev.filter((entry) => entry.id !== item.id)
          : [toSnapshot(item), ...prev].slice(0, MAX_SAVED_ITEMS);
        persist(next);
        return next;
      });
    },
    [persist]
  );

  const removeSaved = useCallback(
    (id: string) => {
      setSavedItems((prev) => {
        const next = prev.filter((entry) => entry.id !== id);
        persist(next);
        return next;
      });
    },
    [persist]
  );

  const clearSaved = useCallback(() => {
    setSavedItems([]);
    persist([]);
  }, [persist]);

  const value = useMemo(
    () => ({
      savedItems,
      savedCount: savedItems.length,
      isSaved,
      toggleSave,
      removeSaved,
      clearSaved,
      drawerOpen,
      setDrawerOpen,
    }),
    [
      savedItems,
      isSaved,
      toggleSave,
      removeSaved,
      clearSaved,
      drawerOpen,
    ]
  );

  return (
    <WatchlistContext.Provider value={value}>
      {children}
    </WatchlistContext.Provider>
  );
}

export function useWatchlist(): WatchlistContextValue {
  const ctx = useContext(WatchlistContext);
  if (!ctx) {
    return {
      savedItems: [],
      savedCount: 0,
      isSaved: () => false,
      toggleSave: () => {},
      removeSaved: () => {},
      clearSaved: () => {},
      drawerOpen: false,
      setDrawerOpen: () => {},
    };
  }
  return ctx;
}
