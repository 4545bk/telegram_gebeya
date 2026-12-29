"use client";

import type { CatalogItem, Category } from "./listings";

const STORAGE_KEY = "tg_gebeya_recent_v1";
const MAX_RECENT_ITEMS = 12;

export interface RecentListingSnapshot {
  id: string;
  channel: string;
  messageId: number;
  title: string;
  priceETB: number | null;
  category: Category;
  image: string | null;
  viewedAt: string;
}

export function readRecentlyViewed(): RecentListingSnapshot[] {
  if (typeof window === "undefined") return [];
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw) as unknown;
    if (!Array.isArray(parsed)) return [];
    return parsed
      .filter(
        (entry): entry is RecentListingSnapshot =>
          typeof entry === "object" &&
          entry !== null &&
          typeof (entry as RecentListingSnapshot).id === "string" &&
          typeof (entry as RecentListingSnapshot).channel === "string" &&
          typeof (entry as RecentListingSnapshot).messageId === "number"
      )
      .slice(0, MAX_RECENT_ITEMS);
  } catch {
    return [];
  }
}

export function recordRecentlyViewed(item: CatalogItem): void {
  if (typeof window === "undefined") return;
  try {
    const existing = readRecentlyViewed().filter((e) => e.id !== item.id);
    const snapshot: RecentListingSnapshot = {
      id: item.id,
      channel: item.channel,
      messageId: item.messageId,
      title: item.title,
      priceETB: item.priceETB,
      category: item.category,
      image: item.images[0] ?? null,
      viewedAt: new Date().toISOString(),
    };
    const next = [snapshot, ...existing].slice(0, MAX_RECENT_ITEMS);
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(next));
  } catch {
    // Ignore storage write errors in restricted WebViews
  }
}

export function clearRecentlyViewed(): void {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.removeItem(STORAGE_KEY);
  } catch {
    // Ignore storage errors
  }
}
