"use client";

const STORAGE_KEY = "tg_gebeya_saved_searches_v1";
const CHANGE_EVENT = "tg-gebeya-saved-searches-changed";
const MAX_SAVED_SEARCHES = 10;

export interface SavedSearchEntry {
  id: string;
  label: string;
  queryString: string;
  savedAt: string;
}

export function readSavedSearches(): SavedSearchEntry[] {
  if (typeof window === "undefined") return [];
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw) as unknown;
    if (!Array.isArray(parsed)) return [];
    return parsed
      .filter(
        (e): e is SavedSearchEntry =>
          typeof e === "object" &&
          e !== null &&
          typeof (e as SavedSearchEntry).id === "string" &&
          typeof (e as SavedSearchEntry).label === "string" &&
          typeof (e as SavedSearchEntry).queryString === "string"
      )
      .slice(0, MAX_SAVED_SEARCHES);
  } catch {
    return [];
  }
}

function writeSavedSearches(entries: SavedSearchEntry[]): void {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(entries));
    window.dispatchEvent(new CustomEvent(CHANGE_EVENT));
  } catch {
    // Ignore storage write errors
  }
}

export function subscribeSavedSearches(cb: () => void): () => void {
  if (typeof window === "undefined") return () => {};
  window.addEventListener(CHANGE_EVENT, cb);
  window.addEventListener("storage", cb);
  return () => {
    window.removeEventListener(CHANGE_EVENT, cb);
    window.removeEventListener("storage", cb);
  };
}

export function saveSearchQuery(label: string, queryString: string): SavedSearchEntry[] {
  const cleanLabel = label.trim().slice(0, 64);
  const cleanQs = queryString.trim();
  if (!cleanLabel || !cleanQs) return readSavedSearches();

  const existing = readSavedSearches().filter((e) => e.queryString !== cleanQs);
  const next: SavedSearchEntry[] = [
    {
      id: `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`,
      label: cleanLabel,
      queryString: cleanQs,
      savedAt: new Date().toISOString(),
    },
    ...existing,
  ].slice(0, MAX_SAVED_SEARCHES);

  writeSavedSearches(next);
  return next;
}

export function removeSavedSearch(id: string): SavedSearchEntry[] {
  const next = readSavedSearches().filter((e) => e.id !== id);
  writeSavedSearches(next);
  return next;
}
