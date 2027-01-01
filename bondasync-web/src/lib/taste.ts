"use client";

import type { CatalogItem, Category, PostType } from "./listings";

const STORAGE_KEY = "tg_gebeya_taste_v1";
const CHANGE_EVENT = "tg-gebeya-taste-changed";

export interface TasteProfile {
  sectors: Partial<Record<PostType, number>>;
  categories: Partial<Record<Category, number>>;
  locations: Record<string, number>;
  followedChannels: string[];
  priceAnchorETB: number | null;
  recentSearches: string[];
  /** Rolling last 8 viewed/saved/clicked item IDs for Stage 3 BGE-M3 vector taste centroid */
  recentItemIds?: string[];
  signalCount: number;
}

export const EMPTY_TASTE_PROFILE: TasteProfile = {
  sectors: {},
  categories: {},
  locations: {},
  followedChannels: [],
  priceAnchorETB: null,
  recentSearches: [],
  recentItemIds: [],
  signalCount: 0,
};

function sanitizeTaste(raw: unknown): TasteProfile {
  if (!raw || typeof raw !== "object") return { ...EMPTY_TASTE_PROFILE };
  const obj = raw as Partial<TasteProfile>;
  return {
    sectors: obj.sectors && typeof obj.sectors === "object" ? obj.sectors : {},
    categories:
      obj.categories && typeof obj.categories === "object" ? obj.categories : {},
    locations:
      obj.locations && typeof obj.locations === "object" ? obj.locations : {},
    followedChannels: Array.isArray(obj.followedChannels)
      ? obj.followedChannels
          .filter((c): c is string => typeof c === "string" && c.length >= 3)
          .slice(0, 60)
      : [],
    priceAnchorETB:
      typeof obj.priceAnchorETB === "number" && Number.isFinite(obj.priceAnchorETB)
        ? obj.priceAnchorETB
        : null,
    recentSearches: Array.isArray(obj.recentSearches)
      ? obj.recentSearches
          .filter((s): s is string => typeof s === "string" && s.length > 0)
          .slice(0, 8)
      : [],
    recentItemIds: Array.isArray(obj.recentItemIds)
      ? obj.recentItemIds
          .filter((id): id is string => typeof id === "string" && id.length >= 3)
          .slice(0, 8)
      : [],
    signalCount:
      typeof obj.signalCount === "number" && Number.isFinite(obj.signalCount)
        ? obj.signalCount
        : 0,
  };
}

export function readTasteProfile(): TasteProfile {
  if (typeof window === "undefined") return { ...EMPTY_TASTE_PROFILE };
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return { ...EMPTY_TASTE_PROFILE };
    return sanitizeTaste(JSON.parse(raw));
  } catch {
    return { ...EMPTY_TASTE_PROFILE };
  }
}

function writeTasteProfile(profile: TasteProfile): void {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(profile));
    window.dispatchEvent(new CustomEvent(CHANGE_EVENT));
  } catch {
    // Ignore restricted WebView storage errors
  }
}

export function subscribeTasteProfile(cb: () => void): () => void {
  if (typeof window === "undefined") return () => {};
  window.addEventListener(CHANGE_EVENT, cb);
  window.addEventListener("storage", cb);
  return () => {
    window.removeEventListener(CHANGE_EVENT, cb);
    window.removeEventListener("storage", cb);
  };
}

function bumpMap<K extends string>(
  map: Partial<Record<K, number>>,
  key: K,
  delta: number
): Partial<Record<K, number>> {
  const next = { ...map };
  next[key] = Math.min(100, (next[key] ?? 0) + delta);
  return next;
}

export function recordItemTasteSignal(
  item: Pick<CatalogItem, "postType" | "category" | "location" | "priceETB"> & {
    id?: string;
  },
  weight: "view" | "save" | "click" = "view"
): void {
  const delta = weight === "click" ? 6 : weight === "save" ? 5 : 2;
  const current = readTasteProfile();
  const sector: PostType = item.postType ?? "product";

  let nextPriceAnchor = current.priceAnchorETB;
  if (typeof item.priceETB === "number" && item.priceETB >= 100 && item.priceETB <= 10_000_000) {
    nextPriceAnchor =
      nextPriceAnchor === null
        ? item.priceETB
        : Math.round(nextPriceAnchor * 0.7 + item.priceETB * 0.3);
  }

  const nextLocations = { ...current.locations };
  if (item.location) {
    nextLocations[item.location] = Math.min(
      100,
      (nextLocations[item.location] ?? 0) + delta
    );
  }

  const existingIds = current.recentItemIds ?? [];
  const nextRecentIds = item.id
    ? [item.id, ...existingIds.filter((id) => id !== item.id)].slice(0, 8)
    : existingIds;

  writeTasteProfile({
    ...current,
    sectors: bumpMap(current.sectors, sector, delta),
    categories: bumpMap(current.categories, item.category, delta),
    locations: nextLocations,
    priceAnchorETB: nextPriceAnchor,
    recentItemIds: nextRecentIds,
    signalCount: current.signalCount + 1,
  });
}

export function recordSearchTasteSignal(query: string): void {
  const clean = query.trim();
  if (clean.length < 2) return;
  const current = readTasteProfile();
  const nextSearches = [
    clean,
    ...current.recentSearches.filter(
      (s) => s.toLowerCase() !== clean.toLowerCase()
    ),
  ].slice(0, 8);
  writeTasteProfile({
    ...current,
    recentSearches: nextSearches,
    signalCount: current.signalCount + 1,
  });
}

export function toggleFollowChannel(channel: string): boolean {
  const normalized = channel.trim().toLowerCase();
  if (!normalized) return false;
  const current = readTasteProfile();
  const exists = current.followedChannels.includes(normalized);
  const nextFollowed = exists
    ? current.followedChannels.filter((c) => c !== normalized)
    : [normalized, ...current.followedChannels].slice(0, 60);

  writeTasteProfile({
    ...current,
    followedChannels: nextFollowed,
    signalCount: current.signalCount + (exists ? 0 : 1),
  });
  return !exists;
}

export function isChannelFollowed(channel: string): boolean {
  const normalized = channel.trim().toLowerCase();
  return readTasteProfile().followedChannels.includes(normalized);
}
