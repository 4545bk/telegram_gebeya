"use client";

import Link from "next/link";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Bell, Check, ChevronDown, Loader2, MapPin, RotateCcw, Search, Send, SlidersHorizontal, Sparkles, Store, Tag, X } from "lucide-react";
import { encodeAlertStartPayload } from "@/lib/alert-deeplink";
import { getCityLabel } from "@/lib/cities";
import type { ConciergeResult } from "@/lib/concierge";
import { getCategoryLabel } from "@/lib/i18n";
import type { CatalogItem } from "@/lib/listings";
import {
  readSavedSearches,
  removeSavedSearch,
  saveSearchQuery,
  subscribeSavedSearches,
  type SavedSearchEntry,
} from "@/lib/saved-searches";
import type { SearchResponse, SearchSuggestion, SortMode } from "@/lib/search";
import { haptic } from "@/lib/telegram";
import { CATEGORY_META } from "./categories";
import { useCity } from "./CityProvider";
import { Dialog } from "./Dialog";
import { FilterPanel } from "./FilterPanel";
import { ImageLightbox } from "./ImageLightbox";
import { JobListCard } from "./JobListCard";
import { useLanguage } from "./LanguageProvider";
import { PaginationBar } from "./PaginationBar";
import { ProductCard } from "./ProductCard";
import { ProductDetailSheet } from "./ProductDetailSheet";
import { getSectorLabel, SECTOR_META, SECTOR_ORDER } from "./sectors";

export interface InitialFilterState {
  q: string;
  sector?: string;
  mode?: string;
  category: string;
  shop: string;
  size: string;
  location: string;
  minPrice?: number | null;
  maxPrice: number | null;
  availableOnly: boolean;
  sort: SortMode;
  page?: number;
}

interface CatalogBrowserProps {
  initialSearch: SearchResponse;
  initialFilters: InitialFilterState;
  showShopFilter?: boolean;
  lockedShop?: string;
}

export function CatalogBrowser({
  initialSearch,
  initialFilters,
  showShopFilter = true,
  lockedShop,
}: CatalogBrowserProps) {
  const { locale, t } = useLanguage();
  const { city: preferredCity, strictCity, setCity: setPreferredCity, setStrictCity } = useCity();
  const [items, setItems] = useState<CatalogItem[]>(initialSearch.items);
  const [total, setTotal] = useState<number>(initialSearch.total);
  const [page, setPage] = useState<number>(initialSearch.page ?? initialFilters.page ?? 1);
  const [totalPages, setTotalPages] = useState<number>(initialSearch.totalPages ?? 1);
  const [facets, setFacets] = useState(initialSearch.facets);

  const [query, setQuery] = useState(initialFilters.q);
  const [selectedSector, setSelectedSector] = useState(initialFilters.sector ?? "all");
  const [selectedMode, setSelectedMode] = useState(initialFilters.mode ?? "all");
  const [selectedShop, setSelectedShop] = useState(lockedShop ?? initialFilters.shop);
  const [selectedCategory, setSelectedCategory] = useState(initialFilters.category);
  const [selectedSize, setSelectedSize] = useState(initialFilters.size);
  const [selectedLocation, setSelectedLocation] = useState(initialFilters.location);
  const [minPrice, setMinPrice] = useState<number | null>(initialFilters.minPrice ?? null);
  const [maxPrice, setMaxPrice] = useState<number | null>(initialFilters.maxPrice ?? null);
  const [availableOnly, setAvailableOnly] = useState(initialFilters.availableOnly);
  const [sortBy, setSortBy] = useState<SortMode>(initialFilters.sort);

  const [isFetching, setIsFetching] = useState(false);
  const [fetchError, setFetchError] = useState<string | null>(null);

  const [suggestions, setSuggestions] = useState<SearchSuggestion[]>([]);
  const [suggestOpen, setSuggestOpen] = useState(false);
  const [activeSuggestIdx, setActiveSuggestIdx] = useState(-1);

  const [reportedSoldIds, setReportedSoldIds] = useState<Record<string, boolean>>({});
  const [reportingId, setReportingId] = useState<string | null>(null);
  const [activeItem, setActiveItem] = useState<CatalogItem | null>(null);
  const [zoomItem, setZoomItem] = useState<CatalogItem | null>(null);
  const [filterSheetOpen, setFilterSheetOpen] = useState(false);
  const [mobileSheetTab, setMobileSheetTab] = useState<
    "all" | "category" | "shop" | "location" | "size" | "sort"
  >("all");
  const [savedSearches, setSavedSearches] = useState<SavedSearchEntry[]>([]);
  const [justSavedSearch, setJustSavedSearch] = useState(false);
  const [aiFallback, setAiFallback] = useState<ConciergeResult | null>(null);
  const [aiFallbackLoading, setAiFallbackLoading] = useState(false);

  useEffect(() => {
    const sync = () => setSavedSearches(readSavedSearches());
    sync();
    return subscribeSavedSearches(sync);
  }, []);

  // Automatic AI Search activation when normal search returns 0 matches (0ms cost when hits exist!)
  useEffect(() => {
    const cleanQ = query.trim();
    if (items.length > 0 || isFetching || cleanQ.length < 2) {
      setAiFallback(null);
      setAiFallbackLoading(false);
      return;
    }

    const controller = new AbortController();
    setAiFallbackLoading(true);
    fetch("/api/ai/concierge", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ prompt: cleanQ, locale, city: preferredCity }),
      signal: controller.signal,
    })
      .then((res) => (res.ok ? (res.json() as Promise<ConciergeResult>) : null))
      .then((data) => {
        if (!controller.signal.aborted && data) {
          setAiFallback(data);
        }
      })
      .catch(() => {
        // Non-fatal: keep standard empty state + Telegram alert button
      })
      .finally(() => {
        if (!controller.signal.aborted) {
          setAiFallbackLoading(false);
        }
      });

    return () => controller.abort();
  }, [items.length, isFetching, query, locale, preferredCity]);

  const isFirstRender = useRef(true);
  const prevQueryRef = useRef(initialFilters.q);
  const searchAbortRef = useRef<AbortController | null>(null);
  const suggestAbortRef = useRef<AbortController | null>(null);
  const searchBoxRef = useRef<HTMLDivElement>(null);
  const resultsTopRef = useRef<HTMLDivElement>(null);
  const clientQueryCacheRef = useRef<Map<string, { ts: number; data: SearchResponse }>>(
    new Map()
  );

  const PAGE_SIZE = 24;

  const buildApiQueryString = useCallback(
    (targetPage: number) => {
      const sp = new URLSearchParams();
      if (query.trim()) sp.set("q", query.trim());
      if (selectedSector !== "all") sp.set("sector", selectedSector);
      if (selectedMode !== "all") sp.set("mode", selectedMode);
      if (selectedCategory !== "all") sp.set("category", selectedCategory);
      const effectiveShop = lockedShop ?? (selectedShop !== "all" ? selectedShop : "");
      if (effectiveShop) sp.set("shop", effectiveShop);
      if (selectedSize !== "all") sp.set("size", selectedSize);
      if (selectedLocation !== "all") sp.set("location", selectedLocation);
      if (!lockedShop && preferredCity) {
        sp.set("city", preferredCity);
        if (strictCity) sp.set("strictCity", "1");
      }
      if (minPrice !== null) sp.set("minPrice", String(minPrice));
      if (maxPrice !== null) sp.set("maxPrice", String(maxPrice));
      if (availableOnly) sp.set("available", "1");
      sp.set("sort", sortBy);
      if (targetPage > 1) sp.set("page", String(targetPage));
      sp.set("limit", String(PAGE_SIZE));
      return sp.toString();
    },
    [
      query,
      selectedSector,
      selectedMode,
      selectedCategory,
      lockedShop,
      selectedShop,
      selectedSize,
      selectedLocation,
      preferredCity,
      strictCity,
      minPrice,
      maxPrice,
      availableOnly,
      sortBy,
    ]
  );

  // Sync URL query params cleanly (preserving ?p=<id> if modal is open)
  const syncUrlParams = useCallback(
    (targetPage: number) => {
      if (typeof window === "undefined") return;
      const url = new URL(window.location.href);
      const keepProduct = url.searchParams.get("p");
      const next = new URLSearchParams();

      if (query.trim()) next.set("q", query.trim());
      if (selectedSector !== "all") next.set("sector", selectedSector);
      if (selectedMode !== "all") next.set("mode", selectedMode);
      if (selectedCategory !== "all") next.set("category", selectedCategory);
      if (!lockedShop && selectedShop !== "all") next.set("shop", selectedShop);
      if (selectedSize !== "all") next.set("size", selectedSize);
      if (selectedLocation !== "all") next.set("location", selectedLocation);
      if (!lockedShop && preferredCity) {
        next.set("city", preferredCity);
        if (strictCity) next.set("strictCity", "1");
      }
      if (minPrice !== null) next.set("minPrice", String(minPrice));
      if (maxPrice !== null) next.set("maxPrice", String(maxPrice));
      if (availableOnly) next.set("available", "1");
      if (sortBy !== (query.trim() ? "relevance" : "newest")) next.set("sort", sortBy);
      if (targetPage > 1) next.set("page", String(targetPage));
      if (keepProduct) next.set("p", keepProduct);

      const qs = next.toString();
      window.history.replaceState(
        null,
        "",
        `${url.pathname}${qs ? `?${qs}` : ""}${url.hash}`
      );
    },
    [
      query,
      selectedSector,
      selectedMode,
      selectedCategory,
      lockedShop,
      selectedShop,
      selectedSize,
      selectedLocation,
      preferredCity,
      strictCity,
      minPrice,
      maxPrice,
      availableOnly,
      sortBy,
    ]
  );

  // Seed client LRU cache on initial mount so returning to Page 1 / initial filters is 0ms instant
  useEffect(() => {
    const initialKey = buildApiQueryString(initialSearch.page ?? initialFilters.page ?? 1);
    clientQueryCacheRef.current.set(initialKey, {
      ts: Date.now(),
      data: initialSearch,
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Trigger server-side ranked search whenever filters or page change (0ms on cache hit!)
  useEffect(() => {
    if (isFirstRender.current) {
      isFirstRender.current = false;
      return;
    }

    syncUrlParams(page);

    const qs = buildApiQueryString(page);
    const cache = clientQueryCacheRef.current;
    const cachedHit = cache.get(qs);
    const now = Date.now();
    if (cachedHit && now - cachedHit.ts < 90_000) {
      searchAbortRef.current?.abort();
      setIsFetching(false);
      setFetchError(null);
      setItems(cachedHit.data.items);
      setTotal(cachedHit.data.total);
      setTotalPages(cachedHit.data.totalPages);
      if (cachedHit.data.page !== page) setPage(cachedHit.data.page);
      setFacets(cachedHit.data.facets);
      prevQueryRef.current = query;
      return;
    }

    // Zero debounce for filter/page clicks; crisp 120ms debounce only when typing in search box
    const queryChanged = prevQueryRef.current !== query;
    prevQueryRef.current = query;
    const delayMs = queryChanged ? 120 : 0;

    const timer = setTimeout(async () => {
      searchAbortRef.current?.abort();
      const controller = new AbortController();
      searchAbortRef.current = controller;

      setIsFetching(true);
      setFetchError(null);
      try {
        const res = await fetch(`/api/search?${qs}`, {
          signal: controller.signal,
        });
        if (!res.ok) throw new Error(`Search returned HTTP ${res.status}`);
        const data = (await res.json()) as SearchResponse;
        cache.set(qs, { ts: Date.now(), data });
        if (cache.size > 40) {
          const oldest = cache.keys().next().value;
          if (oldest) cache.delete(oldest);
        }
        setItems(data.items);
        setTotal(data.total);
        setTotalPages(data.totalPages);
        if (data.page !== page) setPage(data.page);
        setFacets(data.facets);
      } catch (err) {
        if ((err as Error).name !== "AbortError") {
          setFetchError("Unable to update search results. Please try again.");
        }
      } finally {
        if (!controller.signal.aborted) {
          setIsFetching(false);
        }
      }
    }, delayMs);

    return () => clearTimeout(timer);
  }, [buildApiQueryString, syncUrlParams, page, query]);

  // Silent background prefetch of Next Page so clicking Next / Page N+1 flips in 0ms!
  useEffect(() => {
    if (isFetching || page >= totalPages) return;
    const nextQs = buildApiQueryString(page + 1);
    const cache = clientQueryCacheRef.current;
    const existing = cache.get(nextQs);
    if (existing && Date.now() - existing.ts < 90_000) return;

    const controller = new AbortController();
    const timer = setTimeout(() => {
      fetch(`/api/search?${nextQs}`, { signal: controller.signal })
        .then((res) => (res.ok ? (res.json() as Promise<SearchResponse>) : null))
        .then((data) => {
          if (data) {
            cache.set(nextQs, { ts: Date.now(), data });
          }
        })
        .catch(() => undefined);
    }, 350);

    return () => {
      clearTimeout(timer);
      controller.abort();
    };
  }, [buildApiQueryString, isFetching, page, totalPages]);

  // Autocomplete suggestions fetch
  useEffect(() => {
    const trimmed = query.trim();
    if (trimmed.length < 1 || !suggestOpen) {
      setSuggestions([]);
      setActiveSuggestIdx(-1);
      return;
    }

    const timer = setTimeout(async () => {
      suggestAbortRef.current?.abort();
      const controller = new AbortController();
      suggestAbortRef.current = controller;

      try {
        const sp = new URLSearchParams({ q: trimmed });
        if (lockedShop) sp.set("shop", lockedShop);
        const res = await fetch(`/api/search/suggest?${sp.toString()}`, {
          signal: controller.signal,
        });
        if (!res.ok) return;
        const data = (await res.json()) as { suggestions?: SearchSuggestion[] };
        setSuggestions(Array.isArray(data.suggestions) ? data.suggestions : []);
        setActiveSuggestIdx(-1);
      } catch {
        // Ignore aborted suggestion requests
      }
    }, 150);

    return () => clearTimeout(timer);
  }, [query, lockedShop, suggestOpen]);

  // Close autocomplete on outside click
  useEffect(() => {
    const handleClickOutside = (e: MouseEvent) => {
      if (searchBoxRef.current && !searchBoxRef.current.contains(e.target as Node)) {
        setSuggestOpen(false);
      }
    };
    document.addEventListener("mousedown", handleClickOutside);
    return () => document.removeEventListener("mousedown", handleClickOutside);
  }, []);

  // Deep link: open modal if legacy ?p=<id> is present on mount
  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const paramId = params.get("p");
    if (!paramId) return;

    const match = initialSearch.items.find((item) => item.id === paramId);
    if (match) {
      setActiveItem(match);
      return;
    }

    const lastDash = paramId.lastIndexOf("-");
    if (lastDash > 0) {
      const channel = paramId.slice(0, lastDash);
      fetch(`/api/search?shop=${encodeURIComponent(channel)}&limit=60`)
        .then((r) => (r.ok ? r.json() : null))
        .then((data: SearchResponse | null) => {
          const found = data?.items.find((item) => item.id === paramId);
          if (found) setActiveItem(found);
        })
        .catch(() => {});
    }
  }, [initialSearch.items]);

  const closeItem = useCallback(() => {
    setActiveItem(null);
    const url = new URL(window.location.href);
    url.searchParams.delete("p");
    window.history.replaceState(null, "", url.pathname + url.search + url.hash);
  }, []);

  const handlePageChange = useCallback((nextPage: number) => {
    setPage(nextPage);
    resultsTopRef.current?.scrollIntoView({ behavior: "smooth", block: "start" });
  }, []);

  const handleSelectSuggestion = (s: SearchSuggestion) => {
    setSuggestOpen(false);
    setActiveSuggestIdx(-1);
    setPage(1);
    if (s.type === "category") {
      setSelectedCategory(s.value);
      setQuery("");
    } else if (s.type === "shop" && !lockedShop) {
      setSelectedShop(s.value);
      setQuery("");
    } else {
      setQuery(s.value);
      setSortBy("relevance");
    }
  };

  const handleReportSold = useCallback(
    async (item: CatalogItem) => {
      if (reportedSoldIds[item.id] || item.status === "sold") return;
      setReportingId(item.id);
      try {
        const res = await fetch("/api/products/report-sold", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            channel: item.channel,
            messageId: item.messageId,
          }),
        });
        if (res.ok) {
          haptic("medium");
          setReportedSoldIds((prev) => ({ ...prev, [item.id]: true }));
        }
      } finally {
        setReportingId(null);
      }
    },
    [reportedSoldIds]
  );

  const resetFilters = () => {
    setQuery("");
    setSelectedSector("all");
    setSelectedMode("all");
    setSelectedShop(lockedShop ?? "all");
    setSelectedCategory("all");
    setSelectedLocation("all");
    setSelectedSize("all");
    setMinPrice(null);
    setMaxPrice(null);
    setAvailableOnly(false);
    setSortBy("newest");
    setPage(1);
    setSuggestOpen(false);
  };

  const shops = useMemo(() => facets.shops.map((s) => s.value), [facets.shops]);
  const modes = useMemo(() => facets.modes.map((m) => m.value), [facets.modes]);
  const sizes = useMemo(() => facets.sizes.map((s) => s.value), [facets.sizes]);
  const locations = useMemo(() => facets.locations.map((l) => l.value), [facets.locations]);

  const activeFilterCount =
    (showShopFilter && !lockedShop && selectedShop !== "all" ? 1 : 0) +
    (selectedMode !== "all" ? 1 : 0) +
    (selectedLocation !== "all" ? 1 : 0) +
    (selectedSize !== "all" ? 1 : 0) +
    (availableOnly ? 1 : 0) +
    (minPrice !== null || maxPrice !== null ? 1 : 0);

  const hasActiveFilters =
    query.trim().length > 0 ||
    selectedSector !== "all" ||
    selectedCategory !== "all" ||
    activeFilterCount > 0;

  const sectorCountMap = useMemo(
    () => new Map(facets.sectors.map((s) => [s.value, s.count])),
    [facets.sectors]
  );
  const visibleSectors = useMemo(
    () =>
      SECTOR_ORDER.filter(
        (s) =>
          (sectorCountMap.get(s) ?? 0) > 0 ||
          s === "product" ||
          s === "job" ||
          s === "opportunity" ||
          s === "real_estate" ||
          s === "fitness"
      ),
    [sectorCountMap]
  );

  // P36.3: Dedicated horizontal Job-Board layout for Jobs/Opportunities & text-only posts
  const isJobBoardSector =
    selectedSector === "job" || selectedSector === "opportunity";
  const visualItems = useMemo(
    () => (isJobBoardSector ? [] : items.filter((item) => item.images.length > 0)),
    [items, isJobBoardSector]
  );
  const jobOrTextItems = useMemo(
    () => (isJobBoardSector ? items : items.filter((item) => item.images.length === 0)),
    [items, isJobBoardSector]
  );

  const handleSaveCurrentSearch = () => {
    const bits = [
      query.trim() || null,
      selectedSector !== "all" ? selectedSector : null,
      selectedCategory !== "all" ? selectedCategory : null,
      selectedLocation !== "all" ? selectedLocation : null,
      maxPrice !== null ? `≤${maxPrice.toLocaleString("en-US")}` : null,
      selectedMode !== "all" ? selectedMode : null,
    ].filter(Boolean);
    const label = bits.join(" · ") || "Custom filter";
    const qs = buildApiQueryString(1);
    setSavedSearches(saveSearchQuery(label, qs));
    haptic("light");
    setJustSavedSearch(true);
    setTimeout(() => setJustSavedSearch(false), 2000);
  };

  const openMobileSheet = (
    tab: "all" | "category" | "shop" | "location" | "size" | "sort"
  ) => {
    setMobileSheetTab(tab);
    setFilterSheetOpen(true);
  };

  const MOBILE_PRICE_CHIPS: Array<{
    label: string;
    min: number | null;
    max: number | null;
  }> = [
    { label: "≤1,000", min: null, max: 1000 },
    { label: "1K–5K", min: 1000, max: 5000 },
    { label: "5K–25K", min: 5000, max: 25000 },
    { label: "25K+", min: 25000, max: null },
  ];

  const chipBase =
    "ios-press flex min-h-11 shrink-0 items-center gap-1 whitespace-nowrap rounded-full border px-4 text-sm font-medium transition-colors";
  const chipOff = "border-line-strong bg-surface text-ink";
  const chipOn = "border-accent bg-accent-soft text-ink ring-1 ring-accent";

  const telegramAlertUrl = useMemo(() => {
    const qTrim = query.trim();
    if (qTrim.length < 2) return null;
    const payload = encodeAlertStartPayload(qTrim, maxPrice);
    if (!payload) return null;
    const bot =
      (process.env.NEXT_PUBLIC_TELEGRAM_BOT_USERNAME ?? "HuluTeraBot")
        .trim()
        .replace(/^@+/, "") || "HuluTeraBot";
    return `https://t.me/${bot}?start=${encodeURIComponent(payload)}`;
  }, [query, maxPrice]);

  return (
    <div ref={resultsTopRef} className="scroll-mt-20 space-y-5">
      {/* Amazon Mobile Sticky 2-Row Filter Chips (phones < 640px only) */}
      <div className="sticky top-[var(--safe-top)] z-20 -mx-3 space-y-2 border-b border-line bg-surface px-3 py-2 sm:hidden">
        {/* Row 1: Filters chip + Price range chips */}
        <div className="no-scrollbar flex gap-2 overflow-x-auto p-0.5">
          <button
            type="button"
            onClick={() => openMobileSheet("all")}
            aria-pressed={activeFilterCount > 0}
            className={`${chipBase} ${activeFilterCount > 0 ? chipOn : chipOff}`}
          >
            <SlidersHorizontal className="h-4 w-4" aria-hidden="true" />
            <span>
              {t("filtersLabel")}
              {activeFilterCount > 0 ? ` (${activeFilterCount})` : ""}
            </span>
          </button>

          {MOBILE_PRICE_CHIPS.map((preset) => {
            const active = minPrice === preset.min && maxPrice === preset.max;
            return (
              <button
                key={preset.label}
                type="button"
                aria-pressed={active}
                onClick={() => {
                  if (active) {
                    setMinPrice(null);
                    setMaxPrice(null);
                  } else {
                    setMinPrice(preset.min);
                    setMaxPrice(preset.max);
                  }
                  setPage(1);
                }}
                className={`${chipBase} tabular-nums ${active ? chipOn : chipOff}`}
              >
                {preset.label}
              </button>
            );
          })}
        </div>

        {/* Row 2: Category, Shop, Location, Size, Sort chips (each opens a bottom sheet) */}
        <div className="no-scrollbar flex gap-2 overflow-x-auto p-0.5">
          <button
            type="button"
            aria-pressed={selectedCategory !== "all"}
            onClick={() => openMobileSheet("category")}
            className={`${chipBase} ${selectedCategory !== "all" ? chipOn : chipOff}`}
          >
            <span>
              {selectedCategory !== "all"
                ? getCategoryLabel(selectedCategory as keyof typeof CATEGORY_META, locale)
                : locale === "am"
                  ? "ምድብ"
                  : "Category"}
            </span>
            <ChevronDown className="h-3.5 w-3.5 text-ink-3" aria-hidden="true" />
          </button>

          {showShopFilter && !lockedShop && (
            <button
              type="button"
              aria-pressed={selectedShop !== "all"}
              onClick={() => openMobileSheet("shop")}
              className={`${chipBase} ${selectedShop !== "all" ? chipOn : chipOff}`}
            >
              <span translate="no">
                {selectedShop !== "all"
                  ? `@${selectedShop}`
                  : locale === "am"
                    ? "ሱቅ"
                    : "Shop"}
              </span>
              <ChevronDown className="h-3.5 w-3.5 text-ink-3" aria-hidden="true" />
            </button>
          )}

          {locations.length > 0 && (
            <button
              type="button"
              aria-pressed={selectedLocation !== "all"}
              onClick={() => openMobileSheet("location")}
              className={`${chipBase} ${selectedLocation !== "all" ? chipOn : chipOff}`}
            >
              <span>
                {selectedLocation !== "all"
                  ? selectedLocation
                  : locale === "am"
                    ? "ቦታ"
                    : "Location"}
              </span>
              <ChevronDown className="h-3.5 w-3.5 text-ink-3" aria-hidden="true" />
            </button>
          )}

          {sizes.length > 0 && (
            <button
              type="button"
              aria-pressed={selectedSize !== "all"}
              onClick={() => openMobileSheet("size")}
              className={`${chipBase} ${selectedSize !== "all" ? chipOn : chipOff}`}
            >
              <span>
                {selectedSize !== "all"
                  ? selectedSize
                  : locale === "am"
                    ? "መጠን"
                    : "Size"}
              </span>
              <ChevronDown className="h-3.5 w-3.5 text-ink-3" aria-hidden="true" />
            </button>
          )}

          <button
            type="button"
            aria-pressed={sortBy !== "newest" && sortBy !== "relevance"}
            onClick={() => openMobileSheet("sort")}
            className={`${chipBase} ${
              sortBy !== "newest" && sortBy !== "relevance" ? chipOn : chipOff
            }`}
          >
            <span>{locale === "am" ? "ቅደም ተከተል" : "Sort"}</span>
            <ChevronDown className="h-3.5 w-3.5 text-ink-3" aria-hidden="true" />
          </button>
        </div>
      </div>

      {/* P32: Universal Multi-Sector Switcher (tablet/desktop) */}
      {!lockedShop && (
        <div
          role="group"
          aria-label="Filter by sector"
          className="no-scrollbar hidden snap-x gap-2 overflow-x-auto pb-1 sm:flex"
        >
          <button
            type="button"
            aria-pressed={selectedSector === "all"}
            onClick={() => {
              setSelectedSector("all");
              setPage(1);
            }}
            className={`inline-flex min-h-11 shrink-0 snap-start items-center gap-2 rounded-xl border px-3.5 text-xs font-semibold transition-colors ${
              selectedSector === "all"
                ? "border-ink bg-ink text-surface"
                : "border-line bg-surface text-ink-2 hover:border-line-strong hover:text-ink"
            }`}
          >
            <span>{locale === "am" ? "ሁሉም ዘርፎች" : "Everything"}</span>
            <span className="tabular-nums opacity-75">
              {facets.totalCatalogCount}
            </span>
          </button>

          {visibleSectors.map((sec) => {
            const meta = SECTOR_META[sec];
            const Icon = meta.icon;
            const count = sectorCountMap.get(sec) ?? 0;
            const active = selectedSector === sec;
            const handleSaveCurrentSearch = () => {
    const bits = [
      query.trim() || null,
      selectedSector !== "all" ? selectedSector : null,
      selectedCategory !== "all" ? selectedCategory : null,
      selectedLocation !== "all" ? selectedLocation : null,
      maxPrice !== null ? `≤${maxPrice.toLocaleString("en-US")}` : null,
      selectedMode !== "all" ? selectedMode : null,
    ].filter(Boolean);
    const label = bits.join(" · ") || "Custom filter";
    const qs = buildApiQueryString(1);
    setSavedSearches(saveSearchQuery(label, qs));
    haptic("light");
    setJustSavedSearch(true);
    setTimeout(() => setJustSavedSearch(false), 2000);
  };

  return (
              <button
                key={sec}
                type="button"
                aria-pressed={active}
                onClick={() => {
                  setSelectedSector(sec);
                  if (sec !== "product") setSelectedCategory("all");
                  setPage(1);
                }}
                className={`inline-flex min-h-11 shrink-0 snap-start items-center gap-1.5 rounded-xl border px-3.5 text-xs font-semibold transition-colors ${
                  active
                    ? "border-ink bg-ink text-surface"
                    : "border-line bg-surface text-ink-2 hover:border-line-strong hover:text-ink"
                }`}
              >
                <Icon className="h-3.5 w-3.5" aria-hidden="true" />
                <span>{getSectorLabel(sec, locale)}</span>
                {count > 0 && (
                  <span className="tabular-nums opacity-75">{count}</span>
                )}
              </button>
            );
          })}
        </div>
      )}

      {/* Category Chip Rail (tablet/desktop; on phones handled by sticky Category chip) */}
      {(selectedSector === "all" || selectedSector === "product") &&
        facets.categories.length > 1 && (
          <div
            role="group"
            aria-label="Filter by category"
            className="no-scrollbar hidden snap-x gap-2 overflow-x-auto pb-1 sm:flex"
          >
            <button
              type="button"
              aria-pressed={selectedCategory === "all"}
              onClick={() => {
                setSelectedCategory("all");
                setPage(1);
              }}
              className={`inline-flex min-h-11 shrink-0 snap-start items-center gap-2 rounded-full border px-4 text-xs font-semibold transition-colors ${
                selectedCategory === "all"
                  ? "border-accent bg-accent text-accent-ink"
                  : "border-line bg-surface text-ink-2 hover:border-line-strong hover:text-ink"
              }`}
            >
              <span>{t("allCategories")}</span>
              <span
                className={`tabular-nums ${
                  selectedCategory === "all" ? "text-accent-ink/80" : "text-ink-3"
                }`}
              >
                {facets.totalCatalogCount}
              </span>
            </button>

            {facets.categories.map(({ value: cat, count }) => {
              const meta = CATEGORY_META[cat];
              const Icon = meta.icon;
              const active = selectedCategory === cat;
              const handleSaveCurrentSearch = () => {
    const bits = [
      query.trim() || null,
      selectedSector !== "all" ? selectedSector : null,
      selectedCategory !== "all" ? selectedCategory : null,
      selectedLocation !== "all" ? selectedLocation : null,
      maxPrice !== null ? `≤${maxPrice.toLocaleString("en-US")}` : null,
      selectedMode !== "all" ? selectedMode : null,
    ].filter(Boolean);
    const label = bits.join(" · ") || "Custom filter";
    const qs = buildApiQueryString(1);
    setSavedSearches(saveSearchQuery(label, qs));
    haptic("light");
    setJustSavedSearch(true);
    setTimeout(() => setJustSavedSearch(false), 2000);
  };

  return (
                <button
                  key={cat}
                  type="button"
                  aria-pressed={active}
                  onClick={() => {
                    setSelectedCategory(cat);
                    setPage(1);
                  }}
                  className={`inline-flex min-h-11 shrink-0 snap-start items-center gap-1.5 rounded-full border px-3.5 text-xs font-semibold transition-colors ${
                    active
                      ? "border-accent bg-accent text-accent-ink"
                      : "border-line bg-surface text-ink-2 hover:border-line-strong hover:text-ink"
                  }`}
                >
                  <Icon className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>{getCategoryLabel(cat, locale)}</span>
                  <span
                    className={`tabular-nums ${
                      active ? "text-accent-ink/80" : "text-ink-3"
                    }`}
                  >
                    {count}
                  </span>
                </button>
              );
            })}
          </div>
        )}

      {/* Search with Autocomplete, Sort & Mobile Filter Trigger */}
      <div className="flex flex-col gap-2.5 sm:flex-row sm:items-center">
        <div ref={searchBoxRef} role="search" className="relative flex-1">
          <label htmlFor="catalog-search" className="sr-only">
            Search listings by title, brand, size, location, budget, Amharic keyword, or channel
          </label>
          <Search
            aria-hidden="true"
            className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-ink-3"
          />
          <input
            id="catalog-search"
            name="q"
            type="search"
            role="combobox"
            aria-expanded={suggestOpen && suggestions.length > 0}
            aria-controls="search-suggestions-listbox"
            aria-autocomplete="list"
            autoComplete="off"
            value={query}
            onFocus={() => setSuggestOpen(true)}
            onChange={(e) => {
              setQuery(e.target.value);
              setPage(1);
              setSuggestOpen(true);
              if (e.target.value.trim() && sortBy === "newest") {
                setSortBy("relevance");
              }
            }}
            onKeyDown={(e) => {
              if (!suggestOpen || suggestions.length === 0) return;
              if (e.key === "ArrowDown") {
                e.preventDefault();
                setActiveSuggestIdx((prev) => (prev + 1) % suggestions.length);
              } else if (e.key === "ArrowUp") {
                e.preventDefault();
                setActiveSuggestIdx((prev) =>
                  prev <= 0 ? suggestions.length - 1 : prev - 1
                );
              } else if (e.key === "Enter" && activeSuggestIdx >= 0) {
                e.preventDefault();
                const chosen = suggestions[activeSuggestIdx];
                if (chosen) handleSelectSuggestion(chosen);
              } else if (e.key === "Escape") {
                setSuggestOpen(false);
              }
            }}
            placeholder={
              locale === "am"
                ? t("searchPlaceholder")
                : 'Try "iphone bole under 70k", "ጫማ size 42", or "@hahujobs"…'
            }
            className="min-h-11 w-full rounded-xl border border-line bg-surface pl-10 pr-11 text-sm text-ink placeholder:text-ink-3 focus:border-accent"
          />
          {query && (
            <button
              type="button"
              onClick={() => {
                setQuery("");
                setPage(1);
                setSuggestOpen(false);
              }}
              aria-label="Clear search"
              className="absolute right-0 top-1/2 inline-flex min-h-11 min-w-11 -translate-y-1/2 items-center justify-center rounded-xl text-ink-3 transition-colors hover:text-ink"
            >
              <X className="h-4 w-4" aria-hidden="true" />
            </button>
          )}

          {suggestOpen && suggestions.length > 0 && (
            <ul
              id="search-suggestions-listbox"
              role="listbox"
              className="absolute inset-x-0 top-[calc(100%+6px)] z-40 overflow-hidden rounded-xl border border-line bg-surface py-1 shadow-card"
            >
              {suggestions.map((s, idx) => (
                <li
                  key={`${s.type}-${s.value}`}
                  role="option"
                  aria-selected={idx === activeSuggestIdx}
                >
                  <button
                    type="button"
                    onMouseDown={(e) => e.preventDefault()}
                    onClick={() => handleSelectSuggestion(s)}
                    className={`flex min-h-11 w-full items-center justify-between gap-3 px-3.5 text-left text-sm transition-colors ${
                      idx === activeSuggestIdx
                        ? "bg-accent-soft text-accent"
                        : "text-ink hover:bg-surface-2"
                    }`}
                  >
                    <span className="flex min-w-0 items-center gap-2">
                      {s.type === "shop" ? (
                        <Store className="h-3.5 w-3.5 shrink-0 text-accent" aria-hidden="true" />
                      ) : s.type === "category" || s.type === "brand" ? (
                        <Tag className="h-3.5 w-3.5 shrink-0 text-ink-3" aria-hidden="true" />
                      ) : (
                        <Search className="h-3.5 w-3.5 shrink-0 text-ink-3" aria-hidden="true" />
                      )}
                      <span className="truncate font-medium">{s.label}</span>
                    </span>
                    {s.meta && (
                      <span className="shrink-0 text-xs text-ink-3 tabular-nums">
                        {s.meta}
                      </span>
                    )}
                  </button>
                </li>
              ))}
            </ul>
          )}
        </div>

        <div className="hidden items-center gap-2 sm:flex">
          <button
            type="button"
            onClick={() => openMobileSheet("all")}
            className="inline-flex min-h-11 flex-1 items-center justify-center gap-2 rounded-xl border border-line bg-surface px-4 text-sm font-semibold text-ink transition-colors hover:border-line-strong sm:flex-none lg:hidden"
          >
            <SlidersHorizontal className="h-4 w-4" aria-hidden="true" />
            <span>
              {t("filtersLabel")}
              {activeFilterCount > 0 ? ` (${activeFilterCount})` : ""}
            </span>
          </button>

          <div className="flex flex-1 items-center gap-2 sm:flex-none">
            <label htmlFor="catalog-sort" className="sr-only">
              Sort listings
            </label>
            <select
              id="catalog-sort"
              value={sortBy}
              onChange={(e) => {
                setSortBy(e.target.value as SortMode);
                setPage(1);
              }}
              className="min-h-11 w-full rounded-xl border border-line bg-surface px-3.5 text-sm font-medium text-ink focus:border-accent sm:w-auto"
            >
              <option value="relevance">{t("sortRelevance")}</option>
              <option value="newest">{t("sortNewest")}</option>
              <option value="popular">{t("sortPopular")}</option>
              <option value="price_asc">{t("sortPriceAsc")}</option>
              <option value="price_desc">{t("sortPriceDesc")}</option>
            </select>
          </div>
        </div>
      </div>

      {/* P42: Saved Searches 1-Tap Chips */}
      {savedSearches.length > 0 && (
        <div className="flex flex-wrap items-center gap-1.5 text-xs">
          <span className="inline-flex items-center gap-1 text-ink-3">
            <Bell className="h-3 w-3 text-accent" aria-hidden="true" />
            Saved:
          </span>
          {savedSearches.map((entry) => (
            <span
              key={entry.id}
              className="inline-flex items-center overflow-hidden rounded-full border border-line bg-surface"
            >
              <Link
                href={`/?${entry.queryString}`}
                className="px-3 py-1.5 font-medium text-ink transition-colors hover:text-accent"
              >
                {entry.label}
              </Link>
              <button
                type="button"
                aria-label={`Remove saved search ${entry.label}`}
                onClick={() => setSavedSearches(removeSavedSearch(entry.id))}
                className="px-2 py-1.5 text-ink-3 hover:text-danger"
              >
                <X className="h-3 w-3" aria-hidden="true" />
              </button>
            </span>
          ))}
        </div>
      )}

      {/* Main Layout: Desktop Sticky Sidebar + Paginated Results */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-[260px_1fr] lg:items-start lg:gap-7 xl:grid-cols-[276px_1fr] xl:gap-8">
        <aside
          aria-label="Filters"
          className="sticky top-[calc(var(--safe-top)+5rem)] hidden max-h-[calc(100dvh-6.5rem)] overflow-y-auto rounded-2xl border border-line bg-surface p-4 lg:block"
        >
          <FilterPanel
            idPrefix="sidebar"
            selectedSector={selectedSector}
            modes={modes}
            selectedMode={selectedMode}
            onModeChange={(val) => {
              setSelectedMode(val);
              setPage(1);
            }}
            showShopFilter={showShopFilter && !lockedShop}
            shops={shops}
            selectedShop={selectedShop}
            onShopChange={(val) => {
              setSelectedShop(val);
              setPage(1);
            }}
            sizes={sizes}
            selectedSize={selectedSize}
            onSizeChange={(val) => {
              setSelectedSize(val);
              setPage(1);
            }}
            locations={locations}
            selectedLocation={selectedLocation}
            onLocationChange={(val) => {
              setSelectedLocation(val);
              setPage(1);
            }}
            minPrice={minPrice}
            maxPrice={maxPrice}
            onPriceRangeChange={(min, max) => {
              setMinPrice(min);
              setMaxPrice(max);
              setPage(1);
            }}
            availableOnly={availableOnly}
            onAvailableOnlyChange={(val) => {
              setAvailableOnly(val);
              setPage(1);
            }}
            hasActiveFilters={hasActiveFilters}
            onReset={resetFilters}
          />
        </aside>

        <div className="min-w-0 space-y-5">
          <div className="flex flex-wrap items-center justify-between gap-2 text-sm text-ink-2">
            <p aria-live="polite" className="inline-flex items-center gap-2 tabular-nums">
              <span>
                <strong className="font-semibold text-ink">{total}</strong>{" "}
                matching listing{total === 1 ? "" : "s"}
                {totalPages > 1 ? ` · Page ${page} of ${totalPages}` : ""}
              </span>
              {isFetching && (
                <Loader2
                  className="h-3.5 w-3.5 animate-spin text-accent"
                  aria-label="Updating results…"
                />
              )}
            </p>

            {hasActiveFilters && (
              <div className="flex flex-wrap items-center gap-2.5">
                {telegramAlertUrl && (
                  <a
                    href={telegramAlertUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex min-h-11 items-center gap-1.5 rounded-full border border-accent bg-accent px-3 text-xs font-semibold text-accent-ink transition-colors hover:bg-accent-hover lg:min-h-8"
                  >
                    <Send className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>{locale === "am" ? "የቴሌግራም ማሳወቂያ" : "Telegram Alert"}</span>
                  </a>
                )}
                <button
                  type="button"
                  onClick={handleSaveCurrentSearch}
                  className="inline-flex min-h-11 items-center gap-1.5 rounded-full border border-accent/35 bg-accent-soft px-3 text-xs font-semibold text-accent transition-colors hover:bg-accent hover:text-accent-ink lg:min-h-8"
                >
                  {justSavedSearch ? (
                    <>
                      <Check className="h-3.5 w-3.5" aria-hidden="true" />
                      Saved search
                    </>
                  ) : (
                    <>
                      <Bell className="h-3.5 w-3.5" aria-hidden="true" />
                      Save search
                    </>
                  )}
                </button>
                <button
                  type="button"
                  onClick={resetFilters}
                  className="inline-flex min-h-11 items-center gap-1.5 text-xs font-semibold text-accent hover:underline lg:min-h-0"
                >
                  <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
                  {t("resetFilters")}
                </button>
              </div>
            )}
          </div>

          {!lockedShop && preferredCity && (
            <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-accent/25 bg-accent-soft/60 px-3.5 py-2 text-xs">
              <div className="flex items-center gap-2 text-ink">
                <MapPin className="h-3.5 w-3.5 shrink-0 text-accent" aria-hidden="true" />
                <span>
                  {strictCity ? (
                    locale === "am" ? (
                      <>
                        የ<strong>{getCityLabel(preferredCity, "am")}</strong> እቃዎች ብቻ
                      </>
                    ) : (
                      <>
                        Showing <strong>{preferredCity}</strong> listings only
                      </>
                    )
                  ) : locale === "am" ? (
                    <>
                      የ<strong>{getCityLabel(preferredCity, "am")}</strong> ሱቆች መጀመሪያ + መላው ኢትዮጵያ
                    </>
                  ) : (
                    <>
                      Showing <strong>{preferredCity}</strong> shops first · plus national Ethiopia
                    </>
                  )}
                </span>
              </div>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => {
                    setStrictCity(!strictCity);
                    setPage(1);
                  }}
                  className="inline-flex min-h-8 items-center rounded-full border border-accent/35 bg-surface px-2.5 text-[11px] font-semibold text-accent transition-colors hover:bg-accent hover:text-accent-ink"
                >
                  {strictCity
                    ? locale === "am"
                      ? "መላው ኢትዮጵያንም አሳይ"
                      : "Include all Ethiopia"
                    : locale === "am"
                      ? `የ${getCityLabel(preferredCity, "am")} ብቻ`
                      : `Only ${preferredCity}`}
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setPreferredCity(null);
                    setPage(1);
                  }}
                  aria-label="Reset city preference"
                  className="inline-flex h-8 w-8 items-center justify-center rounded-full text-ink-2 transition-colors hover:bg-surface hover:text-ink"
                >
                  <X className="h-3.5 w-3.5" aria-hidden="true" />
                </button>
              </div>
            </div>
          )}

          {fetchError && (
            <div
              role="alert"
              className="rounded-xl border border-danger/30 bg-danger-soft px-4 py-3 text-xs font-medium text-danger"
            >
              {fetchError}
            </div>
          )}

          {items.length === 0 ? (
            <div className="space-y-5">
              <div className="rounded-2xl border border-dashed border-line-strong bg-surface px-5 py-8 text-center sm:px-6 sm:py-10">
                {aiFallbackLoading ? (
                  <div className="inline-flex items-center gap-2 rounded-full bg-accent-soft px-4 py-2 text-xs font-semibold text-accent">
                    <Sparkles className="h-4 w-4 animate-pulse" aria-hidden="true" />
                    <span>
                      {locale === "am"
                        ? `ሁሉ ተራ AI "${query.trim()}" ጋር የሚቀራረቡ እቃዎችን በመፈለግ ላይ…`
                        : `HuluTera AI is searching related Ethiopian shops for "${query.trim()}"…`}
                    </span>
                  </div>
                ) : aiFallback ? (
                  <div className="mx-auto max-w-2xl text-left">
                    <div className="flex items-center gap-2 text-xs font-bold text-accent">
                      <Sparkles className="h-4 w-4 shrink-0" aria-hidden="true" />
                      <span>
                        {locale === "am" ? "ሁሉ ተራ AI ፍለጋ" : "HuluTera AI Search"}
                      </span>
                    </div>
                    <p className="mt-2 text-sm leading-relaxed text-ink">
                      {aiFallback.summary}
                    </p>
                    {aiFallback.followUps && aiFallback.followUps.length > 0 && (
                      <div className="mt-3 flex flex-wrap gap-1.5">
                        {aiFallback.followUps.map((chip) => (
                          <button
                            key={chip}
                            type="button"
                            onClick={() => {
                              setQuery(chip);
                              setPage(1);
                            }}
                            className="inline-flex min-h-9 items-center rounded-full border border-line bg-surface-2 px-3 text-xs font-medium text-ink transition-colors hover:border-accent hover:text-accent"
                          >
                            {chip}
                          </button>
                        ))}
                      </div>
                    )}
                  </div>
                ) : (
                  <>
                    <p className="font-display text-lg font-semibold text-ink">
                      {t("noMatchesTitle")}
                    </p>
                    <p className="mt-1.5 text-sm text-ink-2">{t("noMatchesBody")}</p>
                  </>
                )}

                <div className="mt-5 flex flex-wrap items-center justify-center gap-2.5">
                  {telegramAlertUrl && (
                    <a
                      href={telegramAlertUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex min-h-11 items-center gap-2 rounded-xl bg-accent px-5 text-sm font-semibold text-accent-ink transition-colors hover:bg-accent-hover"
                    >
                      <Send className="h-4 w-4" aria-hidden="true" />
                      <span>
                        {locale === "am"
                          ? `"${query.trim()}" ሲመጣ በቴሌግራም አሳውቀኝ`
                          : `Alert me on Telegram for "${query.trim()}"`}
                      </span>
                    </a>
                  )}
                  <button
                    type="button"
                    onClick={resetFilters}
                    className={`inline-flex min-h-11 items-center gap-2 rounded-xl px-5 text-sm font-semibold transition-colors ${
                      telegramAlertUrl
                        ? "border border-line bg-surface-2 text-ink hover:border-line-strong"
                        : "bg-accent text-accent-ink hover:bg-accent-hover"
                    }`}
                  >
                    <RotateCcw className="h-4 w-4" aria-hidden="true" />
                    {t("clearAllFilters")}
                  </button>
                </div>
              </div>

              {aiFallback && aiFallback.items.length > 0 && (
                <div className="space-y-3">
                  <div className="flex items-center gap-1.5 text-xs font-bold text-ink">
                    <Sparkles className="h-3.5 w-3.5 text-accent" aria-hidden="true" />
                    <span>
                      {locale === "am"
                        ? "በAI የተመረጡ ተቀራራቢ እቃዎች"
                        : "Closest related picks found by HuluTera AI"}
                    </span>
                  </div>
                  <div className="grid grid-cols-2 gap-x-2.5 gap-y-4 sm:grid-cols-2 sm:gap-5 lg:grid-cols-3 xl:grid-cols-3 2xl:grid-cols-4">
                    {aiFallback.items.map((aiItem) => (
                      <ProductCard
                        key={aiItem.id}
                        item={aiItem}
                        isSold={Boolean(reportedSoldIds[aiItem.id]) || aiItem.status === "sold"}
                        showShopLink={showShopFilter && !lockedShop}
                        onQuickZoom={setZoomItem}
                      />
                    ))}
                  </div>
                </div>
              )}
            </div>
          ) : (
            <div
              className={`space-y-6 transition-opacity ${
                isFetching ? "opacity-65" : "opacity-100"
              }`}
            >
              {/* Visual Photo Grid: Amazon 2-col on phones, generous wide & tall showcase cards on PC (3-col / 4-col 2xl inside 1680px) */}
              {visualItems.length > 0 && (
                <div className="grid grid-cols-2 gap-x-2.5 gap-y-4 sm:grid-cols-2 sm:gap-5 lg:grid-cols-3 xl:grid-cols-3 2xl:grid-cols-4">
                  {visualItems.map((item) => (
                    <ProductCard
                      key={item.id}
                      item={item}
                      isSold={Boolean(reportedSoldIds[item.id]) || item.status === "sold"}
                      showShopLink={showShopFilter && !lockedShop}
                      onQuickZoom={setZoomItem}
                    />
                  ))}
                </div>
              )}

              {/* Dedicated Horizontal Job-Board / Text-Post List (zero empty 4:5 boxes!) */}
              {jobOrTextItems.length > 0 && (
                <div className="space-y-3">
                  {visualItems.length > 0 && (
                    <h3 className="text-xs font-semibold text-ink-2">
                      {locale === "am"
                        ? "ስራዎች፣ እድሎች እና ጽሑፍ ማስታወቂያዎች"
                        : "Jobs, opportunities & text notices"}
                    </h3>
                  )}
                  <div className="grid grid-cols-1 gap-3">
                    {jobOrTextItems.map((item) => (
                      <JobListCard
                        key={item.id}
                        item={item}
                        isSold={Boolean(reportedSoldIds[item.id]) || item.status === "sold"}
                        showShopLink={showShopFilter && !lockedShop}
                      />
                    ))}
                  </div>
                </div>
              )}

              {/* P36.1: URL-Synced Numbered Pagination (Prev 1 2 3 4 5 ... Next) */}
              <PaginationBar
                page={page}
                totalPages={totalPages}
                totalItems={total}
                pageSize={PAGE_SIZE}
                isLoading={isFetching}
                onPageChange={handlePageChange}
              />
            </div>
          )}
        </div>
      </div>

      {/* Mobile Filter / Facet Bottom Sheet */}
      <Dialog
        open={filterSheetOpen}
        onClose={() => setFilterSheetOpen(false)}
        labelledBy="mobile-filters-title"
        size="sm"
      >
        <div className="flex shrink-0 items-center justify-between border-b border-line px-4 py-3">
          <h2
            id="mobile-filters-title"
            className="font-display text-lg font-semibold text-ink"
          >
            {mobileSheetTab === "category"
              ? locale === "am"
                ? "ምድብ ይምረጡ"
                : "Category"
              : mobileSheetTab === "shop"
                ? locale === "am"
                  ? "ሱቅ ይምረጡ"
                  : "Shop"
                : mobileSheetTab === "location"
                  ? locale === "am"
                    ? "ቦታ ይምረጡ"
                    : "Location"
                  : mobileSheetTab === "size"
                    ? locale === "am"
                      ? "መጠን ይምረጡ"
                      : "Size"
                    : mobileSheetTab === "sort"
                      ? locale === "am"
                        ? "ቅደም ተከተል"
                        : "Sort by"
                      : t("filtersLabel")}
          </h2>
          <button
            type="button"
            onClick={() => setFilterSheetOpen(false)}
            aria-label="Close filters"
            className="inline-flex min-h-11 min-w-11 items-center justify-center rounded-full text-ink-2 hover:bg-surface-2 hover:text-ink"
          >
            <X className="h-5 w-5" aria-hidden="true" />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto overscroll-contain p-4">
          {mobileSheetTab === "category" ? (
            <div className="space-y-1.5">
              <button
                type="button"
                aria-pressed={selectedCategory === "all"}
                onClick={() => {
                  setSelectedCategory("all");
                  setPage(1);
                  setFilterSheetOpen(false);
                }}
                className={`flex min-h-12 w-full items-center justify-between rounded-xl border px-4 text-sm font-medium ${
                  selectedCategory === "all"
                    ? "border-accent bg-accent-soft font-semibold text-accent"
                    : "border-line bg-surface text-ink"
                }`}
              >
                <span>{t("allCategories")}</span>
                <span className="text-xs tabular-nums text-ink-3">
                  {facets.totalCatalogCount}
                </span>
              </button>
              {facets.categories.map(({ value: cat, count }) => (
                <button
                  key={cat}
                  type="button"
                  aria-pressed={selectedCategory === cat}
                  onClick={() => {
                    setSelectedCategory(cat);
                    setPage(1);
                    setFilterSheetOpen(false);
                  }}
                  className={`flex min-h-12 w-full items-center justify-between rounded-xl border px-4 text-sm font-medium ${
                    selectedCategory === cat
                      ? "border-accent bg-accent-soft font-semibold text-accent"
                      : "border-line bg-surface text-ink"
                  }`}
                >
                  <span>{getCategoryLabel(cat, locale)}</span>
                  <span className="text-xs tabular-nums text-ink-3">{count}</span>
                </button>
              ))}
            </div>
          ) : mobileSheetTab === "shop" ? (
            <div className="space-y-1.5">
              <button
                type="button"
                aria-pressed={selectedShop === "all"}
                onClick={() => {
                  setSelectedShop("all");
                  setPage(1);
                  setFilterSheetOpen(false);
                }}
                className={`flex min-h-12 w-full items-center justify-between rounded-xl border px-4 text-sm font-medium ${
                  selectedShop === "all"
                    ? "border-accent bg-accent-soft font-semibold text-accent"
                    : "border-line bg-surface text-ink"
                }`}
              >
                <span>{locale === "am" ? "ሁሉም ሱቆች" : "All shops"}</span>
              </button>
              {facets.shops.slice(0, 30).map(({ value: ch, count }) => (
                <button
                  key={ch}
                  type="button"
                  aria-pressed={selectedShop === ch}
                  onClick={() => {
                    setSelectedShop(ch);
                    setPage(1);
                    setFilterSheetOpen(false);
                  }}
                  className={`flex min-h-12 w-full items-center justify-between rounded-xl border px-4 text-sm font-medium ${
                    selectedShop === ch
                      ? "border-accent bg-accent-soft font-semibold text-accent"
                      : "border-line bg-surface text-ink"
                  }`}
                >
                  <span translate="no">@{ch}</span>
                  <span className="text-xs tabular-nums text-ink-3">{count}</span>
                </button>
              ))}
            </div>
          ) : mobileSheetTab === "location" ? (
            <div className="space-y-1.5">
              <button
                type="button"
                aria-pressed={selectedLocation === "all"}
                onClick={() => {
                  setSelectedLocation("all");
                  setPage(1);
                  setFilterSheetOpen(false);
                }}
                className={`flex min-h-12 w-full items-center justify-between rounded-xl border px-4 text-sm font-medium ${
                  selectedLocation === "all"
                    ? "border-accent bg-accent-soft font-semibold text-accent"
                    : "border-line bg-surface text-ink"
                }`}
              >
                <span>{locale === "am" ? "ሁሉም ቦታዎች" : "All locations"}</span>
              </button>
              {facets.locations.map(({ value, count }) => (
                <button
                  key={value}
                  type="button"
                  aria-pressed={selectedLocation === value}
                  onClick={() => {
                    setSelectedLocation(value);
                    setPage(1);
                    setFilterSheetOpen(false);
                  }}
                  className={`flex min-h-12 w-full items-center justify-between rounded-xl border px-4 text-sm font-medium ${
                    selectedLocation === value
                      ? "border-accent bg-accent-soft font-semibold text-accent"
                      : "border-line bg-surface text-ink"
                  }`}
                >
                  <span>{value}</span>
                  <span className="text-xs tabular-nums text-ink-3">{count}</span>
                </button>
              ))}
            </div>
          ) : mobileSheetTab === "size" ? (
            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                aria-pressed={selectedSize === "all"}
                onClick={() => {
                  setSelectedSize("all");
                  setPage(1);
                  setFilterSheetOpen(false);
                }}
                className={`min-h-11 rounded-full border px-4 text-sm font-medium ${
                  selectedSize === "all"
                    ? "border-accent bg-accent-soft font-semibold text-accent"
                    : "border-line bg-surface text-ink"
                }`}
              >
                {locale === "am" ? "ሁሉም" : "Any size"}
              </button>
              {facets.sizes.map(({ value, count }) => (
                <button
                  key={value}
                  type="button"
                  aria-pressed={selectedSize === value}
                  onClick={() => {
                    setSelectedSize(value);
                    setPage(1);
                    setFilterSheetOpen(false);
                  }}
                  className={`min-h-11 rounded-full border px-4 text-sm font-medium tabular-nums ${
                    selectedSize === value
                      ? "border-accent bg-accent-soft font-semibold text-accent"
                      : "border-line bg-surface text-ink"
                  }`}
                >
                  {value} ({count})
                </button>
              ))}
            </div>
          ) : mobileSheetTab === "sort" ? (
            <div className="space-y-1.5">
              {(
                [
                  ["relevance", t("sortRelevance")],
                  ["newest", t("sortNewest")],
                  ["popular", t("sortPopular")],
                  ["price_asc", t("sortPriceAsc")],
                  ["price_desc", t("sortPriceDesc")],
                ] as const
              ).map(([val, label]) => (
                <button
                  key={val}
                  type="button"
                  aria-pressed={sortBy === val}
                  onClick={() => {
                    setSortBy(val);
                    setPage(1);
                    setFilterSheetOpen(false);
                  }}
                  className={`flex min-h-12 w-full items-center justify-between rounded-xl border px-4 text-sm font-medium ${
                    sortBy === val
                      ? "border-accent bg-accent-soft font-semibold text-accent"
                      : "border-line bg-surface text-ink"
                  }`}
                >
                  <span>{label}</span>
                  {sortBy === val && (
                    <Check className="h-4 w-4 text-accent" aria-hidden="true" />
                  )}
                </button>
              ))}
            </div>
          ) : (
            <FilterPanel
              idPrefix="sheet"
              selectedSector={selectedSector}
              modes={modes}
              selectedMode={selectedMode}
              onModeChange={(val) => {
                setSelectedMode(val);
                setPage(1);
              }}
              showShopFilter={showShopFilter && !lockedShop}
              shops={shops}
              selectedShop={selectedShop}
              onShopChange={(val) => {
                setSelectedShop(val);
                setPage(1);
              }}
              sizes={sizes}
              selectedSize={selectedSize}
              onSizeChange={(val) => {
                setSelectedSize(val);
                setPage(1);
              }}
              locations={locations}
              selectedLocation={selectedLocation}
              onLocationChange={(val) => {
                setSelectedLocation(val);
                setPage(1);
              }}
              minPrice={minPrice}
              maxPrice={maxPrice}
              onPriceRangeChange={(min, max) => {
                setMinPrice(min);
                setMaxPrice(max);
                setPage(1);
              }}
              availableOnly={availableOnly}
              onAvailableOnlyChange={(val) => {
                setAvailableOnly(val);
                setPage(1);
              }}
              hasActiveFilters={hasActiveFilters}
              onReset={resetFilters}
            />
          )}
        </div>

        <div className="shrink-0 border-t border-line bg-surface px-4 pb-[calc(0.75rem+var(--safe-bottom))] pt-3">
          <button
            type="button"
            onClick={() => setFilterSheetOpen(false)}
            className="btn-primary w-full tabular-nums"
          >
            Show {total} result{total === 1 ? "" : "s"}
          </button>
        </div>
      </Dialog>

      {/* Quick Image Zoom Lightbox from Grid Card */}
      <ImageLightbox
        open={zoomItem !== null}
        images={zoomItem?.images ?? []}
        title={zoomItem?.title ?? ""}
        onClose={() => setZoomItem(null)}
      />

      {/* Legacy ?p=<id> Deep-Link Product Detail Sheet */}
      <ProductDetailSheet
        item={activeItem}
        isSold={
          activeItem
            ? Boolean(reportedSoldIds[activeItem.id]) || activeItem.status === "sold"
            : false
        }
        isReportingSold={activeItem ? reportingId === activeItem.id : false}
        onClose={closeItem}
        onReportSold={(item) => void handleReportSold(item)}
      />
    </div>
  );
}
