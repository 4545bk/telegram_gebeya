"use client";

import Link from "next/link";
import { useMemo, useState } from "react";
import {
  ChevronLeft,
  ChevronRight,
  ExternalLink,
  Eye,
  Flag,
  Images,
  Loader2,
  Search,
  SlidersHorizontal,
  Sparkles,
  Store,
  Tag,
  X,
} from "lucide-react";
import type { CatalogItem } from "@/lib/listings";

interface CatalogBrowserProps {
  items: CatalogItem[];
  showShopFilter?: boolean;
}

type SortOption = "newest" | "price-asc" | "price-desc";

function formatPrice(priceETB: number | null): string {
  if (priceETB === null) return "DM for price";
  return `${priceETB.toLocaleString("en-US")} ETB`;
}

function formatDate(iso: string | null): string {
  if (!iso) return "Recent";
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return "Recent";
  return date.toLocaleDateString("en-US", {
    month: "short",
    day: "numeric",
    year: "numeric",
  });
}

export function CatalogBrowser({
  items,
  showShopFilter = true,
}: CatalogBrowserProps) {
  const [query, setQuery] = useState("");
  const [selectedShop, setSelectedShop] = useState<string>("all");
  const [selectedCategory, setSelectedCategory] = useState<string>("all");
  const [selectedSize, setSelectedSize] = useState<string>("all");
  const [availableOnly, setAvailableOnly] = useState(false);
  const [sortBy, setSortBy] = useState<SortOption>("newest");
  const [reportedSoldIds, setReportedSoldIds] = useState<Record<string, boolean>>({});
  const [reportingId, setReportingId] = useState<string | null>(null);
  const [activeItem, setActiveItem] = useState<CatalogItem | null>(null);
  const [modalPhotoIdx, setModalPhotoIdx] = useState(0);

  const highestPrice = useMemo(() => {
    const prices = items
      .map((i) => i.priceETB)
      .filter((p): p is number => typeof p === "number");
    return prices.length > 0 ? Math.max(...prices) : 5000;
  }, [items]);

  const [maxPrice, setMaxPrice] = useState<number>(highestPrice);

  const shops = useMemo(() => {
    return Array.from(new Set(items.map((i) => i.channel))).sort();
  }, [items]);

  const categories = useMemo(() => {
    return Array.from(new Set(items.map((i) => i.category))).sort();
  }, [items]);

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
    const q = query.trim().toLowerCase();

    const matches = items.filter((item) => {
      const effectiveStatus = reportedSoldIds[item.id] ? "sold" : item.status;

      if (showShopFilter && selectedShop !== "all" && item.channel !== selectedShop) {
        return false;
      }
      if (selectedCategory !== "all" && item.category !== selectedCategory) {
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
        return (a.priceETB ?? Number.MAX_SAFE_INTEGER) - (b.priceETB ?? Number.MAX_SAFE_INTEGER);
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
    query,
    selectedShop,
    selectedCategory,
    selectedSize,
    availableOnly,
    maxPrice,
    highestPrice,
    sortBy,
    showShopFilter,
    reportedSoldIds,
  ]);

  const openModal = (item: CatalogItem) => {
    setActiveItem(item);
    setModalPhotoIdx(0);
  };

  const handleReportSold = async (item: CatalogItem) => {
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
        setReportedSoldIds((prev) => ({ ...prev, [item.id]: true }));
      }
    } finally {
      setReportingId(null);
    }
  };

  const resetFilters = () => {
    setQuery("");
    setSelectedShop("all");
    setSelectedCategory("all");
    setSelectedSize("all");
    setAvailableOnly(false);
    setMaxPrice(highestPrice);
    setSortBy("newest");
  };

  const hasActiveFilters =
    query.trim().length > 0 ||
    selectedShop !== "all" ||
    selectedCategory !== "all" ||
    selectedSize !== "all" ||
    availableOnly ||
    maxPrice < highestPrice;

  return (
    <div className="space-y-6">
      {/* Search & Controls Bar */}
      <div className="rounded-2xl border border-[#e7e5df] bg-white p-4 shadow-2xs">
        <div className="flex flex-col gap-3 md:flex-row md:items-center">
          <div className="relative flex-1">
            <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-[#7a7973]" />
            <input
              type="text"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search phones, jackets, shoes, sofas, sizes, or @shop..."
              className="w-full rounded-xl border border-[#e7e5df] bg-[#fafaf8] py-2.5 pl-10 pr-9 text-sm text-[#111110] placeholder:text-[#8c8a84] focus:border-teal-600 focus:bg-white focus:outline-none"
            />
            {query && (
              <button
                type="button"
                onClick={() => setQuery("")}
                className="absolute right-3 top-1/2 -translate-y-1/2 text-[#7a7973] hover:text-[#111110]"
                aria-label="Clear search"
              >
                <X className="h-4 w-4" />
              </button>
            )}
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            <label className="inline-flex cursor-pointer items-center gap-2 rounded-xl border border-[#e7e5df] bg-[#fafaf8] px-3.5 py-2.5 text-sm font-medium text-[#111110] transition hover:bg-[#f3f2ed]">
              <input
                type="checkbox"
                checked={availableOnly}
                onChange={(e) => setAvailableOnly(e.target.checked)}
                className="h-4 w-4 rounded accent-teal-700"
              />
              Available only
            </label>

            <select
              value={sortBy}
              onChange={(e) => setSortBy(e.target.value as SortOption)}
              className="rounded-xl border border-[#e7e5df] bg-[#fafaf8] px-3.5 py-2.5 text-sm font-medium text-[#111110] focus:border-teal-600 focus:outline-none"
            >
              <option value="newest">Sort: Newest</option>
              <option value="price-asc">Price: Low to High</option>
              <option value="price-desc">Price: High to Low</option>
            </select>
          </div>
        </div>

        {/* Filter Chips & Price Slider */}
        <div className="mt-4 flex flex-col gap-3 border-t border-[#f0eee9] pt-4 lg:flex-row lg:items-center lg:justify-between">
          <div className="flex flex-wrap items-center gap-2">
            {showShopFilter && shops.length > 1 && (
              <>
                <span className="inline-flex items-center gap-1 text-xs font-semibold uppercase tracking-wider text-[#7a7973]">
                  <Store className="h-3.5 w-3.5" />
                  Shop:
                </span>
                <button
                  type="button"
                  onClick={() => setSelectedShop("all")}
                  className={`rounded-full px-3 py-1 text-xs font-semibold transition ${
                    selectedShop === "all"
                      ? "bg-[#111110] text-white"
                      : "bg-[#f3f2ed] text-[#4a4945] hover:bg-[#e8e6df]"
                  }`}
                >
                  All ({items.length})
                </button>
                {shops.map((shop) => (
                  <button
                    key={shop}
                    type="button"
                    onClick={() => setSelectedShop(shop)}
                    className={`rounded-full px-3 py-1 text-xs font-semibold transition ${
                      selectedShop === shop
                        ? "bg-teal-700 text-white"
                        : "bg-[#f3f2ed] text-[#4a4945] hover:bg-[#e8e6df]"
                    }`}
                  >
                    @{shop}
                  </button>
                ))}
              </>
            )}

            {categories.length > 1 && (
              <div className="flex flex-wrap items-center gap-1.5">
                <span className="ml-1 inline-flex items-center gap-1 text-xs font-semibold uppercase tracking-wider text-[#7a7973]">
                  <Tag className="h-3 w-3" />
                  Type:
                </span>
                <button
                  type="button"
                  onClick={() => setSelectedCategory("all")}
                  className={`rounded-full px-2.5 py-1 text-xs font-semibold transition ${
                    selectedCategory === "all"
                      ? "bg-[#111110] text-white"
                      : "bg-[#f3f2ed] text-[#4a4945] hover:bg-[#e8e6df]"
                  }`}
                >
                  All
                </button>
                {categories.map((cat) => (
                  <button
                    key={cat}
                    type="button"
                    onClick={() => setSelectedCategory(cat)}
                    className={`rounded-full px-2.5 py-1 text-xs font-semibold capitalize transition ${
                      selectedCategory === cat
                        ? "bg-teal-700 text-white"
                        : "bg-[#f3f2ed] text-[#4a4945] hover:bg-[#e8e6df]"
                    }`}
                  >
                    {cat}
                  </button>
                ))}
              </div>
            )}

            {sizes.length > 0 && (
              <div className="flex flex-wrap items-center gap-1.5">
                <span className="ml-1 inline-flex items-center gap-1 text-xs font-semibold uppercase tracking-wider text-[#7a7973]">
                  <SlidersHorizontal className="h-3 w-3" />
                  Size:
                </span>
                <button
                  type="button"
                  onClick={() => setSelectedSize("all")}
                  className={`rounded-full px-2.5 py-1 text-xs font-semibold transition ${
                    selectedSize === "all"
                      ? "bg-[#111110] text-white"
                      : "bg-[#f3f2ed] text-[#4a4945] hover:bg-[#e8e6df]"
                  }`}
                >
                  Any
                </button>
                {sizes.map((size) => (
                  <button
                    key={size}
                    type="button"
                    onClick={() => setSelectedSize(size)}
                    className={`rounded-full px-2.5 py-1 text-xs font-semibold transition ${
                      selectedSize === size
                        ? "bg-teal-700 text-white"
                        : "bg-[#f3f2ed] text-[#4a4945] hover:bg-[#e8e6df]"
                    }`}
                  >
                    {size}
                  </button>
                ))}
              </div>
            )}
          </div>

          {/* Max Price Slider */}
          <div className="flex items-center gap-3 self-start lg:self-auto">
            <span className="whitespace-nowrap text-xs font-semibold text-[#575651]">
              Max:{" "}
              <span className="text-[#111110]">
                {maxPrice >= highestPrice
                  ? "Any ETB"
                  : `${maxPrice.toLocaleString("en-US")} ETB`}
              </span>
            </span>
            <input
              type="range"
              min={200}
              max={highestPrice}
              step={50}
              value={maxPrice}
              onChange={(e) => setMaxPrice(Number(e.target.value))}
              className="w-32 accent-teal-700"
            />
          </div>
        </div>
      </div>

      {/* Results Header */}
      <div className="flex items-center justify-between text-sm text-[#575651]">
        <p>
          Showing{" "}
          <span className="font-semibold text-[#111110]">
            {filteredItems.length}
          </span>{" "}
          of {items.length} synced item{items.length === 1 ? "" : "s"}
        </p>
        {hasActiveFilters && (
          <button
            type="button"
            onClick={resetFilters}
            className="font-semibold text-teal-700 hover:underline"
          >
            Reset filters
          </button>
        )}
      </div>

      {/* Product Grid */}
      {filteredItems.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-[#d9d7cf] bg-white px-6 py-16 text-center">
          <p className="text-base font-semibold text-[#111110]">
            No items match your current filters
          </p>
          <p className="mt-1 text-sm text-[#64635e]">
            Try clearing your search or enabling sold listings to see all scraped drops.
          </p>
          <button
            type="button"
            onClick={resetFilters}
            className="mt-4 rounded-full bg-[#111110] px-4 py-2 text-sm font-semibold text-white hover:bg-[#2a2a28]"
          >
            Clear Filters
          </button>
        </div>
      ) : (
        <div className="grid grid-cols-2 gap-3.5 sm:gap-5 md:grid-cols-3 lg:grid-cols-4">
          {filteredItems.map((item) => {
            const isSold = Boolean(reportedSoldIds[item.id]) || item.status === "sold";
            const cover = item.images[0];

            return (
              <article
                key={item.id}
                className="group flex flex-col overflow-hidden rounded-2xl border border-[#e7e5df] bg-white transition hover:-translate-y-0.5 hover:border-[#d3d0c7] hover:shadow-md"
              >
                <button
                  type="button"
                  onClick={() => openModal(item)}
                  className="relative aspect-[4/5] w-full overflow-hidden bg-[#f0eee9] text-left"
                >
                  {cover ? (
                    <img
                      src={cover}
                      alt={item.title}
                      referrerPolicy="no-referrer"
                      loading="lazy"
                      className={`h-full w-full object-cover transition duration-300 group-hover:scale-[1.03] ${
                        isSold ? "opacity-70 grayscale-[35%]" : ""
                      }`}
                    />
                  ) : (
                    <div className="flex h-full w-full items-center justify-center text-xs text-[#8c8a84]">
                      No photo
                    </div>
                  )}

                  {/* Top Badges */}
                  <div className="absolute left-2.5 top-2.5 flex flex-wrap gap-1.5">
                    {isSold ? (
                      <span className="rounded-full bg-rose-600/95 px-2.5 py-0.5 text-[11px] font-bold tracking-wide text-white shadow-xs">
                        SOLD · ተሽጧል
                      </span>
                    ) : (
                      <span className="rounded-full bg-emerald-600/95 px-2.5 py-0.5 text-[11px] font-bold tracking-wide text-white shadow-xs">
                        Available
                      </span>
                    )}
                  </div>

                  {item.images.length > 1 && (
                    <span className="absolute bottom-2.5 right-2.5 inline-flex items-center gap-1 rounded-full bg-black/70 px-2 py-0.5 text-[11px] font-semibold text-white backdrop-blur-xs">
                      <Images className="h-3 w-3" />
                      {item.images.length}
                    </span>
                  )}
                </button>

                <div className="flex flex-1 flex-col p-3.5">
                  <div className="flex items-baseline justify-between gap-2">
                    <p className="text-base font-bold text-[#111110]">
                      {formatPrice(item.priceETB)}
                    </p>
                    {item.size && (
                      <span className="rounded-md bg-[#f3f2ed] px-2 py-0.5 text-xs font-bold text-[#302f2c]">
                        {item.size}
                      </span>
                    )}
                  </div>

                  <button
                    type="button"
                    onClick={() => openModal(item)}
                    className="mt-1 line-clamp-1 text-left text-sm font-semibold text-[#2d2c29] hover:text-teal-700"
                  >
                    {item.title}
                  </button>

                  {(item.color || item.brand || item.category !== "other" || item.subCategory) && (
                    <div className="mt-1.5 flex flex-wrap gap-1">
                      {item.category !== "other" && (
                        <span className="rounded bg-[#f3f2ed] px-1.5 py-0.5 text-[10px] font-semibold capitalize text-[#575651]">
                          {item.subCategory ?? item.category}
                        </span>
                      )}
                      {item.color && (
                        <span className="rounded bg-[#f3f2ed] px-1.5 py-0.5 text-[10px] font-semibold text-[#575651]">
                          {item.color}
                        </span>
                      )}
                      {item.brand && (
                        <span className="rounded bg-teal-50 px-1.5 py-0.5 text-[10px] font-semibold text-teal-800">
                          {item.brand}
                        </span>
                      )}
                    </div>
                  )}

                  <p className="mt-1 line-clamp-2 text-xs leading-relaxed text-[#64635e]">
                    {item.rawCaption}
                  </p>

                  <div className="mt-auto pt-3">
                    <div className="flex items-center justify-between text-[11px] text-[#7a7973]">
                      {showShopFilter ? (
                        <Link
                          href={`/s/${item.channel}`}
                          className="truncate font-semibold text-teal-700 hover:underline"
                        >
                          @{item.channel}
                        </Link>
                      ) : (
                        <span>{formatDate(item.postedAt)}</span>
                      )}
                      {item.viewsRaw && (
                        <span className="inline-flex items-center gap-1">
                          <Eye className="h-3 w-3" />
                          {item.viewsRaw}
                        </span>
                      )}
                    </div>

                    <div className="mt-2.5 flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() => openModal(item)}
                        className="flex-1 rounded-xl border border-[#e7e5df] bg-[#fafaf8] py-1.5 text-xs font-semibold text-[#111110] transition hover:bg-[#f0eee9]"
                      >
                        Inspect
                      </button>
                      <a
                        href={item.postUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex flex-1 items-center justify-center gap-1 rounded-xl bg-[#111110] py-1.5 text-xs font-semibold text-white transition hover:bg-teal-700"
                      >
                        Telegram
                        <ExternalLink className="h-3 w-3" />
                      </a>
                    </div>
                  </div>
                </div>
              </article>
            );
          })}
        </div>
      )}

      {/* Detail Modal */}
      {activeItem && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4 backdrop-blur-xs"
          onClick={() => setActiveItem(null)}
        >
          <div
            className="grid max-h-[90vh] w-full max-w-3xl grid-cols-1 overflow-hidden rounded-2xl border border-[#e7e5df] bg-white shadow-2xl md:grid-cols-2"
            onClick={(e) => e.stopPropagation()}
          >
            {/* Photo Viewer */}
            <div className="relative flex flex-col bg-[#141413]">
              <div className="relative aspect-[4/5] w-full flex-1 overflow-hidden">
                {activeItem.images[modalPhotoIdx] ? (
                  <img
                    src={activeItem.images[modalPhotoIdx]}
                    alt={activeItem.title}
                    referrerPolicy="no-referrer"
                    className="h-full w-full object-contain"
                  />
                ) : (
                  <div className="flex h-full items-center justify-center text-sm text-neutral-400">
                    No photo available
                  </div>
                )}

                {activeItem.images.length > 1 && (
                  <>
                    <button
                      type="button"
                      onClick={() =>
                        setModalPhotoIdx((prev) =>
                          prev === 0 ? activeItem.images.length - 1 : prev - 1
                        )
                      }
                      className="absolute left-3 top-1/2 -translate-y-1/2 rounded-full bg-black/60 p-2 text-white transition hover:bg-black/80"
                      aria-label="Previous photo"
                    >
                      <ChevronLeft className="h-4 w-4" />
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        setModalPhotoIdx(
                          (prev) => (prev + 1) % activeItem.images.length
                        )
                      }
                      className="absolute right-3 top-1/2 -translate-y-1/2 rounded-full bg-black/60 p-2 text-white transition hover:bg-black/80"
                      aria-label="Next photo"
                    >
                      <ChevronRight className="h-4 w-4" />
                    </button>
                  </>
                )}
              </div>

              {activeItem.images.length > 1 && (
                <div className="flex items-center justify-center gap-2 bg-black/80 p-2.5">
                  {activeItem.images.map((img, idx) => (
                    <button
                      key={img}
                      type="button"
                      onClick={() => setModalPhotoIdx(idx)}
                      className={`h-11 w-11 overflow-hidden rounded-lg border-2 transition ${
                        idx === modalPhotoIdx
                          ? "border-teal-400"
                          : "border-transparent opacity-60 hover:opacity-100"
                      }`}
                    >
                      <img
                        src={img}
                        alt=""
                        referrerPolicy="no-referrer"
                        className="h-full w-full object-cover"
                      />
                    </button>
                  ))}
                </div>
              )}
            </div>

            {/* Info Panel */}
            <div className="flex max-h-[90vh] flex-col overflow-y-auto p-6">
              <div className="flex items-start justify-between gap-3">
                <div>
                  <Link
                    href={`/s/${activeItem.channel}`}
                    onClick={() => setActiveItem(null)}
                    className="text-xs font-bold uppercase tracking-wider text-teal-700 hover:underline"
                  >
                    @{activeItem.channel}
                  </Link>
                  <h2 className="mt-1 text-xl font-bold text-[#111110]">
                    {activeItem.title}
                  </h2>
                </div>
                <button
                  type="button"
                  onClick={() => setActiveItem(null)}
                  className="rounded-full p-1.5 text-[#64635e] hover:bg-[#f3f2ed] hover:text-[#111110]"
                  aria-label="Close"
                >
                  <X className="h-5 w-5" />
                </button>
              </div>

              <div className="mt-3 flex flex-wrap items-center gap-2">
                <span className="text-2xl font-extrabold text-[#111110]">
                  {formatPrice(activeItem.priceETB)}
                </span>
                {activeItem.size && (
                  <span className="rounded-lg bg-[#f3f2ed] px-2.5 py-1 text-xs font-bold text-[#111110]">
                    Size {activeItem.size}
                  </span>
                )}
                {(reportedSoldIds[activeItem.id] || activeItem.status === "sold") ? (
                  <span className="rounded-full bg-rose-100 px-2.5 py-1 text-xs font-bold text-rose-700">
                    SOLD · ተሽጧል
                  </span>
                ) : (
                  <span className="rounded-full bg-emerald-100 px-2.5 py-1 text-xs font-bold text-emerald-700">
                    Available
                  </span>
                )}
              </div>

              {/* Raw Caption Box */}
              <div className="mt-5 rounded-xl border border-[#e7e5df] bg-[#fafaf8] p-3.5">
                <p className="text-[11px] font-semibold uppercase tracking-wider text-[#7a7973]">
                  Original Telegram Caption
                </p>
                <p className="mt-1.5 whitespace-pre-wrap text-sm leading-relaxed text-[#1f1e1c]">
                  {activeItem.rawCaption}
                </p>
              </div>

              {/* Metadata Grid */}
              <dl className="mt-4 grid grid-cols-2 gap-2.5 text-xs">
                <div className="rounded-xl bg-[#f7f6f2] p-2.5">
                  <dt className="text-[#7a7973]">Posted</dt>
                  <dd className="mt-0.5 font-semibold text-[#111110]">
                    {formatDate(activeItem.postedAt)}
                  </dd>
                </div>
                <div className="rounded-xl bg-[#f7f6f2] p-2.5">
                  <dt className="text-[#7a7973]">Views</dt>
                  <dd className="mt-0.5 font-semibold text-[#111110]">
                    {activeItem.viewsRaw ?? "—"}
                  </dd>
                </div>
                <div className="rounded-xl bg-[#f7f6f2] p-2.5">
                  <dt className="text-[#7a7973]">Category</dt>
                  <dd className="mt-0.5 font-semibold capitalize text-[#111110]">
                    {activeItem.category}
                  </dd>
                </div>
                {activeItem.color && (
                  <div className="rounded-xl bg-[#f7f6f2] p-2.5">
                    <dt className="text-[#7a7973]">Color</dt>
                    <dd className="mt-0.5 font-semibold text-[#111110]">
                      {activeItem.color}
                    </dd>
                  </div>
                )}
                {activeItem.brand && (
                  <div className="rounded-xl bg-[#f7f6f2] p-2.5">
                    <dt className="text-[#7a7973]">Brand</dt>
                    <dd className="mt-0.5 font-semibold text-[#111110]">
                      {activeItem.brand}
                    </dd>
                  </div>
                )}
                <div className="rounded-xl bg-[#f7f6f2] p-2.5">
                  <dt className="text-[#7a7973]">Extraction</dt>
                  <dd className="mt-0.5 inline-flex items-center gap-1 font-semibold text-[#111110]">
                    <Sparkles className="h-3 w-3 text-teal-700" />
                    {activeItem.aiExtracted ? "Gemini AI" : "Scrape Fallback"}
                  </dd>
                </div>
              </dl>

              {/* Actions */}
              <div className="mt-auto space-y-2.5 pt-6">
                <a
                  href={activeItem.postUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="flex w-full items-center justify-center gap-2 rounded-xl bg-[#111110] px-4 py-3 text-sm font-bold text-white transition hover:bg-teal-700"
                >
                  Open Post on Telegram
                  <ExternalLink className="h-4 w-4" />
                </a>

                <button
                  type="button"
                  disabled={
                    reportingId === activeItem.id ||
                    Boolean(reportedSoldIds[activeItem.id]) ||
                    activeItem.status === "sold"
                  }
                  onClick={() => void handleReportSold(activeItem)}
                  className="flex w-full items-center justify-center gap-1.5 rounded-xl border border-[#e7e5df] bg-white px-4 py-2.5 text-xs font-semibold text-[#575651] transition hover:border-rose-300 hover:text-rose-700 disabled:cursor-default disabled:opacity-60"
                >
                  {reportingId === activeItem.id ? (
                    <Loader2 className="h-3.5 w-3.5 animate-spin" />
                  ) : (
                    <Flag className="h-3.5 w-3.5" />
                  )}
                  {reportedSoldIds[activeItem.id] || activeItem.status === "sold"
                    ? "Marked as Sold"
                    : "Report as Sold"}
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
