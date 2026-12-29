"use client";

import { useMemo, useState } from "react";
import { RotateCcw, Search } from "lucide-react";

interface BudgetPreset {
  label: string;
  min: number | null;
  max: number | null;
}

const BUDGET_PRESETS: BudgetPreset[] = [
  { label: "≤ 1,000", min: null, max: 1000 },
  { label: "1K – 5K", min: 1000, max: 5000 },
  { label: "5K – 25K", min: 5000, max: 25000 },
  { label: "25K – 100K", min: 25000, max: 100000 },
  { label: "100K+", min: 100000, max: null },
];

interface FilterPanelProps {
  idPrefix: string;
  selectedSector?: string;
  modes?: string[];
  selectedMode?: string;
  onModeChange?: (mode: string) => void;
  showShopFilter: boolean;
  shops: string[];
  selectedShop: string;
  onShopChange: (shop: string) => void;
  sizes: string[];
  selectedSize: string;
  onSizeChange: (size: string) => void;
  locations: string[];
  selectedLocation: string;
  onLocationChange: (loc: string) => void;
  minPrice: number | null;
  maxPrice: number | null;
  onPriceRangeChange: (min: number | null, max: number | null) => void;
  availableOnly: boolean;
  onAvailableOnlyChange: (val: boolean) => void;
  hasActiveFilters: boolean;
  onReset: () => void;
}

export function FilterPanel({
  idPrefix,
  selectedSector = "all",
  modes = [],
  selectedMode = "all",
  onModeChange,
  showShopFilter,
  shops,
  selectedShop,
  onShopChange,
  sizes,
  selectedSize,
  onSizeChange,
  locations,
  selectedLocation,
  onLocationChange,
  minPrice,
  maxPrice,
  onPriceRangeChange,
  availableOnly,
  onAvailableOnlyChange,
  hasActiveFilters,
  onReset,
}: FilterPanelProps) {
  const [shopSearch, setShopSearch] = useState("");
  const [showAllShops, setShowAllShops] = useState(false);

  const filteredShops = useMemo(() => {
    const q = shopSearch.trim().replace(/^@/, "").toLowerCase();
    const list = q ? shops.filter((s) => s.toLowerCase().includes(q)) : shops;
    if (showAllShops || q.length > 0) return list.slice(0, 40);
    return list.slice(0, 12);
  }, [shops, shopSearch, showAllShops]);

  const availabilityLabel =
    selectedSector === "job" || selectedSector === "opportunity"
      ? "Open / active only"
      : "Available only";

  const priceLegend =
    selectedSector === "job"
      ? "Salary range (ETB)"
      : selectedSector === "real_estate"
        ? "Rent / price (ETB)"
        : selectedSector === "event"
          ? "Ticket / fee (ETB)"
          : "Price range (ETB)";

  const sizeLegend =
    selectedSector === "real_estate" ? "Bedrooms / spec" : "Size / spec";

  const shopLegend =
    selectedSector === "job" ||
    selectedSector === "opportunity" ||
    selectedSector === "event"
      ? "Channel"
      : "Shop";

  const chipClass = (active: boolean) =>
    `inline-flex min-h-11 items-center rounded-full border px-3 text-xs font-medium transition-colors lg:min-h-9 ${
      active
        ? "border-accent bg-accent text-accent-ink"
        : "border-line bg-surface-2 text-ink-2 hover:border-line-strong hover:text-ink"
    }`;

  const parseInputNum = (val: string): number | null => {
    const cleaned = val.replace(/[^\d]/g, "");
    if (!cleaned) return null;
    const n = Number.parseInt(cleaned, 10);
    return Number.isFinite(n) && n >= 0 ? n : null;
  };

  return (
    <div className="space-y-5">
      <fieldset className="space-y-2">
        <legend className="text-xs font-semibold text-ink">Availability</legend>
        <label
          htmlFor={`${idPrefix}-available`}
          className="flex min-h-11 cursor-pointer items-center justify-between gap-3 rounded-xl border border-line bg-surface-2 px-3.5 text-sm font-medium text-ink transition-colors hover:border-line-strong"
        >
          <span>{availabilityLabel}</span>
          <input
            id={`${idPrefix}-available`}
            type="checkbox"
            checked={availableOnly}
            onChange={(e) => onAvailableOnlyChange(e.target.checked)}
            className="h-4 w-4 rounded accent-[var(--accent)]"
          />
        </label>
      </fieldset>

      {modes.length > 0 && onModeChange && (
        <fieldset className="space-y-2">
          <legend className="text-xs font-semibold text-ink">Type / mode</legend>
          <div className="flex flex-wrap gap-1.5">
            <button
              type="button"
              aria-pressed={selectedMode === "all"}
              onClick={() => onModeChange("all")}
              className={chipClass(selectedMode === "all")}
            >
              All types
            </button>
            {modes.map((m) => (
              <button
                key={m}
                type="button"
                aria-pressed={selectedMode.toLowerCase() === m.toLowerCase()}
                onClick={() => onModeChange(m)}
                className={chipClass(selectedMode.toLowerCase() === m.toLowerCase())}
              >
                {m}
              </button>
            ))}
          </div>
        </fieldset>
      )}

      {/* P36.4: Scalable Min/Max ETB Inputs + Smart Budget Presets */}
      <fieldset className="space-y-2.5">
        <legend className="text-xs font-semibold text-ink">{priceLegend}</legend>

        <div className="grid grid-cols-2 gap-2">
          <div>
            <label htmlFor={`${idPrefix}-min-price`} className="sr-only">
              Minimum price in ETB
            </label>
            <input
              id={`${idPrefix}-min-price`}
              type="text"
              inputMode="numeric"
              placeholder="Min ETB"
              value={minPrice ?? ""}
              onChange={(e) => onPriceRangeChange(parseInputNum(e.target.value), maxPrice)}
              className="min-h-11 w-full rounded-xl border border-line bg-surface-2 px-3 text-xs font-medium text-ink placeholder:text-ink-3 focus:border-accent focus:bg-surface tabular-nums"
            />
          </div>
          <div>
            <label htmlFor={`${idPrefix}-max-price`} className="sr-only">
              Maximum price in ETB
            </label>
            <input
              id={`${idPrefix}-max-price`}
              type="text"
              inputMode="numeric"
              placeholder="Max ETB"
              value={maxPrice ?? ""}
              onChange={(e) => onPriceRangeChange(minPrice, parseInputNum(e.target.value))}
              className="min-h-11 w-full rounded-xl border border-line bg-surface-2 px-3 text-xs font-medium text-ink placeholder:text-ink-3 focus:border-accent focus:bg-surface tabular-nums"
            />
          </div>
        </div>

        <div className="flex flex-wrap gap-1.5">
          {BUDGET_PRESETS.map((preset) => {
            const active = minPrice === preset.min && maxPrice === preset.max;
            return (
              <button
                key={preset.label}
                type="button"
                aria-pressed={active}
                onClick={() =>
                  active
                    ? onPriceRangeChange(null, null)
                    : onPriceRangeChange(preset.min, preset.max)
                }
                className={chipClass(active)}
              >
                {preset.label}
              </button>
            );
          })}
        </div>
      </fieldset>

      {/* P36.4: Scalable Searchable Top-12 Channel Picker (500K-channel ready) */}
      {showShopFilter && shops.length > 1 && (
        <fieldset className="space-y-2">
          <legend className="text-xs font-semibold text-ink">
            {shopLegend}{" "}
            <span className="font-normal text-ink-3 tabular-nums">
              ({shops.length})
            </span>
          </legend>

          {shops.length > 10 && (
            <div className="relative">
              <Search
                aria-hidden="true"
                className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-ink-3"
              />
              <input
                type="search"
                value={shopSearch}
                onChange={(e) => setShopSearch(e.target.value)}
                placeholder="Find @channel…"
                aria-label="Filter channels list"
                className="min-h-10 w-full rounded-xl border border-line bg-surface-2 pl-8 pr-3 text-xs text-ink placeholder:text-ink-3 focus:border-accent focus:bg-surface"
              />
            </div>
          )}

          <div className="flex flex-wrap gap-1.5 lg:max-h-44 lg:overflow-y-auto lg:pr-1">
            <button
              type="button"
              aria-pressed={selectedShop === "all"}
              onClick={() => onShopChange("all")}
              className={chipClass(selectedShop === "all")}
            >
              All channels
            </button>
            {filteredShops.map((shop) => (
              <button
                key={shop}
                type="button"
                aria-pressed={selectedShop === shop}
                onClick={() => onShopChange(shop)}
                translate="no"
                className={chipClass(selectedShop === shop)}
              >
                @{shop}
              </button>
            ))}
          </div>

          {!shopSearch && shops.length > 12 && (
            <button
              type="button"
              onClick={() => setShowAllShops((prev) => !prev)}
              className="text-xs font-semibold text-accent hover:underline"
            >
              {showAllShops ? "Show fewer" : `Show more channels (${shops.length})`}
            </button>
          )}
        </fieldset>
      )}

      {locations.length > 0 && (
        <fieldset className="space-y-2">
          <legend className="text-xs font-semibold text-ink">Location</legend>
          <div className="flex flex-wrap gap-1.5">
            <button
              type="button"
              aria-pressed={selectedLocation === "all"}
              onClick={() => onLocationChange("all")}
              className={chipClass(selectedLocation === "all")}
            >
              All areas
            </button>
            {locations.slice(0, 14).map((loc) => (
              <button
                key={loc}
                type="button"
                aria-pressed={selectedLocation === loc}
                onClick={() => onLocationChange(loc)}
                className={chipClass(selectedLocation === loc)}
              >
                {loc}
              </button>
            ))}
          </div>
        </fieldset>
      )}

      {sizes.length > 0 && (
        <fieldset className="space-y-2">
          <legend className="text-xs font-semibold text-ink">{sizeLegend}</legend>
          <div className="flex flex-wrap gap-1.5">
            <button
              type="button"
              aria-pressed={selectedSize === "all"}
              onClick={() => onSizeChange("all")}
              className={chipClass(selectedSize === "all")}
            >
              Any
            </button>
            {sizes.slice(0, 16).map((size) => (
              <button
                key={size}
                type="button"
                aria-pressed={selectedSize === size}
                onClick={() => onSizeChange(size)}
                className={chipClass(selectedSize === size)}
              >
                {size}
              </button>
            ))}
          </div>
        </fieldset>
      )}

      {hasActiveFilters && (
        <button
          type="button"
          onClick={onReset}
          className="inline-flex min-h-11 w-full items-center justify-center gap-2 rounded-xl border border-line bg-surface px-4 text-xs font-semibold text-ink-2 transition-colors hover:border-line-strong hover:text-ink"
        >
          <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
          Reset all filters
        </button>
      )}
    </div>
  );
}
