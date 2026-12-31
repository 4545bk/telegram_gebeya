"use client";

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useState,
  type ReactNode,
} from "react";
import { toggleCompareList } from "@/lib/compare";
import type { CatalogItem } from "@/lib/listings";

const STORAGE_KEY = "hulutera_compare_v1";

interface CompareContextValue {
  items: CatalogItem[];
  drawerOpen: boolean;
  setDrawerOpen: (open: boolean) => void;
  isComparing: (id: string) => boolean;
  toggleCompare: (item: CatalogItem) => void;
  removeCompare: (id: string) => void;
  clearCompare: () => void;
}

const CompareContext = createContext<CompareContextValue>({
  items: [],
  drawerOpen: false,
  setDrawerOpen: () => undefined,
  isComparing: () => false,
  toggleCompare: () => undefined,
  removeCompare: () => undefined,
  clearCompare: () => undefined,
});

export function CompareProvider({ children }: { children: ReactNode }) {
  const [items, setItems] = useState<CatalogItem[]>([]);
  const [drawerOpen, setDrawerOpen] = useState(false);

  useEffect(() => {
    try {
      const raw = window.sessionStorage.getItem(STORAGE_KEY);
      if (!raw) return;
      const parsed = JSON.parse(raw) as unknown;
      if (Array.isArray(parsed)) {
        setItems(parsed.slice(0, 3) as CatalogItem[]);
      }
    } catch {
      // Ignore storage errors
    }
  }, []);

  const persist = useCallback((next: CatalogItem[]) => {
    try {
      if (next.length === 0) {
        window.sessionStorage.removeItem(STORAGE_KEY);
      } else {
        window.sessionStorage.setItem(STORAGE_KEY, JSON.stringify(next));
      }
    } catch {
      // Ignore storage errors
    }
  }, []);

  const isComparing = useCallback(
    (id: string) => items.some((entry) => entry.id === id),
    [items]
  );

  const toggleCompare = useCallback(
    (item: CatalogItem) => {
      setItems((prev) => {
        const next = toggleCompareList(prev, item);
        persist(next);
        return next;
      });
    },
    [persist]
  );

  const removeCompare = useCallback(
    (id: string) => {
      setItems((prev) => {
        const next = prev.filter((entry) => entry.id !== id);
        persist(next);
        if (next.length === 0) setDrawerOpen(false);
        return next;
      });
    },
    [persist]
  );

  const clearCompare = useCallback(() => {
    setItems([]);
    setDrawerOpen(false);
    persist([]);
  }, [persist]);

  return (
    <CompareContext.Provider
      value={{
        items,
        drawerOpen,
        setDrawerOpen,
        isComparing,
        toggleCompare,
        removeCompare,
        clearCompare,
      }}
    >
      {children}
    </CompareContext.Provider>
  );
}

export function useCompare() {
  return useContext(CompareContext);
}
