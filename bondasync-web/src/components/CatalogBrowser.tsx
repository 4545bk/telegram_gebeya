"use client";

import { useCallback, useDeferredValue, useEffect, useMemo, useState } from "react";
import { RotateCcw, Search, SlidersHorizontal, X } from "lucide-react";
import type { CatalogItem, Category } from "@/lib/listings";
import { haptic } from "@/lib/telegram";
import { CATEGORY_META } from "./categories";
import { Dialog } from "./Dialog";
import { FilterPanel } from "./FilterPanel";
import { ProductCard } from "./ProductCard";
import { ProductDetailSheet } from "./ProductDetailSheet";

interface CatalogBrowserProps {
  items: CatalogItem[];
  showShopFilter?: boolean;
}

type SortOption = "newest" | "price-asc" | "price-desc";

export function CatalogBrowser({
  items,
  showShopFilter = true,
}: CatalogBrowserProps) {
  const [query, setQuery] = useState("");
  const deferredQuery = useDeferredValue(query);
  const [selectedShop, setSelectedShop] = useState<string>("all");
  const [selectedCategory, setSelectedCategory] = useState<string>("all");
  const [selectedSize, setSelectedSize] = useState<string>("all");
  const [selectedLocation, setSelectedLocation] = useState<string>("all");
  const [availableOnly, setAvailableOnly] = useState(false);
  const [sortBy, setSortBy] = useState<SortOption>("newest");
  const [reportedSoldIds, setReportedSoldIds] = useState<Record<string, boolean>>({});
  const [reportingId, setReportingId] = useState<string | null>(null);
  const [activeItem, setActiveItem] = useState<CatalogItem | null>(null);
  const [filterSheetOpen, setFilterSheetOpen] = useState(false);

  const highestPrice = useMemo(() => {
    const prices = items
      .map((i) => i.priceETB)
      .filter((p): p is number => typeof p === "number");
    return prices.length > 0 ? Math.max(...prices) : 5000;
  }, [items]);

  const [maxPrice, setMaxPrice] = useState<number>(highestPrice);

  useEffect(() => {
    setMaxPrice(highestPrice);
  }, [highestPrice]);

  // Deep link: open modal if ?p=<id> is present on mount
  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const paramId = params.get("p");
    if (!paramId) return;
    const match = items.find((item) => item.id === paramId);
    if (match) {
      setActiveItem(match);
    }
  }, [items]);

  const openItem = useCallback((item: CatalogItem) => {
    setActiveItem(item);
    const url = new URL(window.location.href);
    url.searchParams.set("p", item.id);
    window.history.replaceState(null, "", url.pathname + url.search + url.hash);
  }, []);

  const closeItem = useCallback(() => {
    setActiveItem(null);
    const url = new URL(window.location.href);
    url.searchParams.delete("p");
    window.history.replaceState(null, "", url.pathname + url.search + url.hash);
  }, []);

  const shops = useMemo(
    () => Array.from(new Set(items.map((i) => i.channel))).sort(),
    [items]
  );

  const categoryCounts = useMemo(() => {
    const counts = new Map<Category, number>();
    for (const item of items) {
      counts.set(item.category, (counts.get(item.category) ?? 0) + 1);
    }
    return Array.from(counts.entries()).sort((a, b) => b[1] - a[1]);
  }, [items]);

  const locations = useMemo(
    () =>
      Array.from(
        new Set(items.map((i) => i.location).filter((l): l is string => Boolean(l)))
      ).sort(),
    [items]
  );

  const sizes = useMemo(() => {
    const unique = Array.from(
      new Set(items.map((i) => i.size).filter((s): s is string => Boolean(s)))
    );
    const order = ["XS", "S", "M", "L", "XL", "XXL", "2XL", "3XL"];
    return unique.sort((a, b) => {
      const idxA = order.indexOf(a.toUpperCase());
      const idxB = order.indexOf(b.toUpperCase());
      if (idxA !== -1 && idxB !== -1) return idxA - idxB;
      if (idxA !== -1) return -1;
      if (idxB !== -1) return 1;
      return a.localeCompare(b, undefined, { numeric: true });
    });
  }, [items]);

  const filteredItems = useMemo(() => {
    const q = deferredQuery.trim().toLowerCase();

    const matches = items.filter((item) => {
      const effectiveStatus = reportedSoldIds[item.id] ? "sold" : item.status;

      if (showShopFilter && selectedShop !== "all" && item.channel !== selectedShop) {
        return false;
      }
      if (selectedCategory !== "all" && item.category !== selectedCategory) {
        return false;
      }
      if (selectedLocation !== "all" && item.location !== selectedLocation) {
        return false;
      }
      if (availableOnly && effectiveStatus === "sold") {
        return false;
      }
      if (selectedSize !== "all" && item.size !== selectedSize) {
        return false;
      }
      if (
        maxPrice < highestPrice &&
        item.priceETB !== null &&
        item.priceETB > maxPrice
      ) {
        return false;
      }
      if (q) {
        const haystack = [
          item.title,
          item.rawCaption,
          item.channel,
          item.size ?? "",
          item.brand ?? "",
          item.color ?? "",
          item.category,
          item.subCategory ?? "",
          item.location ?? "",
        ]
          .join(" ")
          .toLowerCase();
        if (!haystack.includes(q)) return false;
      }
      return true;
    });

    return [...matches].sort((a, b) => {
      if (sortBy === "price-asc") {
        return (
          (a.priceETB ?? Number.MAX_SAFE_INTEGER) -
          (b.priceETB ?? Number.MAX_SAFE_INTEGER)
        );
      }
      if (sortBy === "price-desc") {
        return (b.priceETB ?? -1) - (a.priceETB ?? -1);
      }
      const timeA = a.postedAt ? Date.parse(a.postedAt) : 0;
      const timeB = b.postedAt ? Date.parse(b.postedAt) : 0;
      return timeB - timeA || b.messageId - a.messageId;
    });
  }, [
    items,
    deferredQuery,
    selectedShop,
    selectedCategory,
    selectedLocation,
    selectedSize,
    availableOnly,
    maxPrice,
    highestPrice,
    sortBy,
    showShopFilter,
    reportedSoldIds,
  ]);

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
    setSelectedShop("all");
    setSelectedCategory("all");
    setSelectedLocation("all");
    setSelectedSize("all");
    setAvailableOnly(false);
    setMaxPrice(highestPrice);
    setSortBy("newest");
  };

  const activeFilterCount =
    (showShopFilter && selectedShop !== "all" ? 1 : 0) +
    (selectedLocation !== "all" ? 1 : 0) +
    (selectedSize !== "all" ? 1 : 0) +
    (availableOnly ? 1 : 0) +
    (maxPrice < highestPrice ? 1 : 0);

  const hasActiveFilters =
    query.trim().length > 0 ||
    selectedCategory !== "all" ||
    activeFilterCount > 0;

  return (
    <div className="space-y-5">
      {/* Category Chip Rail */}
      {categoryCounts.length > 1 && (
        <div
          role="group"
          aria-label="Filter by category"
          className="no-scrollbar -mx-4 flex snap-x scroll-px-4 gap-2 overflow-x-auto px-4 pb-1 sm:mx-0 sm:scroll-px-0 sm:px-0"
        >
          <button
            type="button"
            aria-pressed={selectedCategory === "all"}
            onClick={() => setSelectedCategory("all")}
            className={`inline-flex min-h-11 shrink-0 snap-start items-center gap-2 rounded-full border px-4 text-xs font-semibold transition-colors ${
              selectedCategory === "all"
                ? "border-accent bg-accent text-accent-ink"
                : "border-line bg-surface text-ink-2 hover:border-line-strong hover:text-ink"
            }`}
          >
            <span>All</span>
            <span
              className={`tabular-nums ${
                selectedCategory === "all" ? "text-accent-ink/80" : "text-ink-3"
              }`}
            >
              {items.length}
            </span>
          </button>

          {categoryCounts.map(([cat, count]) => {
            const meta = CATEGORY_META[cat];
            const Icon = meta.icon;
            const active = selectedCategory === cat;
            return (
              <button
                key={cat}
                type="button"
                aria-pressed={active}
                onClick={() => setSelectedCategory(cat)}
                className={`inline-flex min-h-11 shrink-0 snap-start items-center gap-1.5 rounded-full border px-3.5 text-xs font-semibold transition-colors ${
                  active
                    ? "border-accent bg-accent text-accent-ink"
                    : "border-line bg-surface text-ink-2 hover:border-line-strong hover:text-ink"
                }`}
              >
                <Icon className="h-3.5 w-3.5" aria-hidden="true" />
                <span>{meta.label}</span>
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

      {/* Search, Sort & Mobile Filter Trigger */}
      <div className="flex flex-col gap-2.5 sm:flex-row sm:items-center">
        <div role="search" className="relative flex-1">
          <label htmlFor="catalog-search" className="sr-only">
            Search listings by title, brand, size, location, or shop
          </label>
          <Search
            aria-hidden="true"
            className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-ink-3"
          />
          <input
            id="catalog-search"
            name="q"
            type="search"
            autoComplete="off"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search phones, jackets, shoes, sofas, or @shop…"
            className="min-h-11 w-full rounded-xl border border-line bg-surface pl-10 pr-11 text-sm text-ink placeholder:text-ink-3 focus:border-accent"
          />
          {query && (
            <button
              type="button"
              onClick={() => setQuery("")}
              aria-label="Clear search"
              className="absolute right-0 top-1/2 inline-flex min-h-11 min-w-11 -translate-y-1/2 items-center justify-center rounded-xl text-ink-3 transition-colors hover:text-ink"
            >
              <X className="h-4 w-4" aria-hidden="true" />
            </button>
          )}
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => setFilterSheetOpen(true)}
            className="inline-flex min-h-11 flex-1 items-center justify-center gap-2 rounded-xl border border-line bg-surface px-4 text-sm font-semibold text-ink transition-colors hover:border-line-strong sm:flex-none lg:hidden"
          >
            <SlidersHorizontal className="h-4 w-4" aria-hidden="true" />
            <span>
              Filters{activeFilterCount > 0 ? ` (${activeFilterCount})` : ""}
            </span>
          </button>

          <div className="flex flex-1 items-center gap-2 sm:flex-none">
            <label htmlFor="catalog-sort" className="sr-only">
              Sort listings
            </label>
            <select
              id="catalog-sort"
              value={sortBy}
              onChange={(e) => setSortBy(e.target.value as SortOption)}
              className="min-h-11 w-full rounded-xl border border-line bg-surface px-3.5 text-sm font-medium text-ink focus:border-accent sm:w-auto"
            >
              <option value="newest">Sort: Newest</option>
              <option value="price-asc">Price: Low to High</option>
              <option value="price-desc">Price: High to Low</option>
            </select>
          </div>
        </div>
      </div>

      {/* Main Layout: Desktop Sticky Sidebar + Content Grid */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-[260px_1fr] lg:items-start lg:gap-7">
        <aside
          aria-label="Filters"
          className="sticky top-[calc(var(--safe-top)+5rem)] hidden max-h-[calc(100dvh-6.5rem)] overflow-y-auto rounded-2xl border border-line bg-surface p-4 lg:block"
        >
          <FilterPanel
            idPrefix="sidebar"
            showShopFilter={showShopFilter}
            shops={shops}
            selectedShop={selectedShop}
            onShopChange={setSelectedShop}
            sizes={sizes}
            selectedSize={selectedSize}
            onSizeChange={setSelectedSize}
            locations={locations}
            selectedLocation={selectedLocation}
            onLocationChange={setSelectedLocation}
            highestPrice={highestPrice}
            maxPrice={maxPrice}
            onMaxPriceChange={setMaxPrice}
            availableOnly={availableOnly}
            onAvailableOnlyChange={setAvailableOnly}
            hasActiveFilters={hasActiveFilters}
            onReset={resetFilters}
          />
        </aside>

        <div className="min-w-0 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2 text-sm text-ink-2">
            <p aria-live="polite" className="tabular-nums">
              Showing{" "}
              <strong className="font-semibold text-ink">
                {filteredItems.length}
              </strong>{" "}
              of {items.length} listing{items.length === 1 ? "" : "s"}
            </p>

            {hasActiveFilters && (
              <button
                type="button"
                onClick={resetFilters}
                className="inline-flex min-h-11 items-center gap-1.5 text-xs font-semibold text-accent hover:underline lg:min-h-0"
              >
                <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
                Reset filters
              </button>
            )}
          </div>

          {filteredItems.length === 0 ? (
            <div className="rounded-2xl border border-dashed border-line-strong bg-surface px-6 py-16 text-center">
              <p className="font-display text-lg font-semibold text-ink">
                No listings match these filters
              </p>
              <p className="mt-1.5 text-sm text-ink-2">
                Clear your search or turn off Availability to see every synced item.
              </p>
              <button
                type="button"
                onClick={resetFilters}
                className="mt-5 inline-flex min-h-11 items-center gap-2 rounded-xl bg-accent px-5 text-sm font-semibold text-accent-ink transition-colors hover:bg-accent-hover"
              >
                <RotateCcw className="h-4 w-4" aria-hidden="true" />
                Clear all filters
              </button>
            </div>
          ) : (
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 sm:gap-4 xl:grid-cols-3 2xl:grid-cols-4">
              {filteredItems.map((item) => (
                <ProductCard
                  key={item.id}
                  item={item}
                  isSold={Boolean(reportedSoldIds[item.id]) || item.status === "sold"}
                  showShopLink={showShopFilter}
                  onSelect={openItem}
                />
              ))}
            </div>
          )}
        </div>
      </div>

      {/* Mobile Filter Sheet */}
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
            Filters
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
          <FilterPanel
            idPrefix="sheet"
            showShopFilter={showShopFilter}
            shops={shops}
            selectedShop={selectedShop}
            onShopChange={setSelectedShop}
            sizes={sizes}
            selectedSize={selectedSize}
            onSizeChange={setSelectedSize}
            locations={locations}
            selectedLocation={selectedLocation}
            onLocationChange={setSelectedLocation}
            highestPrice={highestPrice}
            maxPrice={maxPrice}
            onMaxPriceChange={setMaxPrice}
            availableOnly={availableOnly}
            onAvailableOnlyChange={setAvailableOnly}
            hasActiveFilters={hasActiveFilters}
            onReset={resetFilters}
          />
        </div>

        <div className="shrink-0 border-t border-line bg-surface px-4 pb-[calc(0.75rem+var(--safe-bottom))] pt-3">
          <button
            type="button"
            onClick={() => setFilterSheetOpen(false)}
            className="inline-flex min-h-12 w-full items-center justify-center rounded-xl bg-accent px-4 text-sm font-semibold text-accent-ink transition-colors hover:bg-accent-hover tabular-nums"
          >
            Show {filteredItems.length} listing{filteredItems.length === 1 ? "" : "s"}
          </button>
        </div>
      </Dialog>

      {/* Product Detail Sheet */}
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
