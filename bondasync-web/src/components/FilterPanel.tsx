"use client";

import { RotateCcw } from "lucide-react";
import { formatETB } from "./categories";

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
  highestPrice: number;
  maxPrice: number;
  onMaxPriceChange: (val: number) => void;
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
  highestPrice,
  maxPrice,
  onMaxPriceChange,
  availableOnly,
  onAvailableOnlyChange,
  hasActiveFilters,
  onReset,
}: FilterPanelProps) {
  const step = highestPrice > 20000 ? 500 : 50;
  const minPrice = Math.min(200, highestPrice);

  const availabilityLabel =
    selectedSector === "job" || selectedSector === "opportunity"
      ? "Open / active only"
      : "Available only";

  const priceLegend =
    selectedSector === "job"
      ? "Max salary"
      : selectedSector === "real_estate"
        ? "Max rent / price"
        : selectedSector === "event"
          ? "Max ticket / fee"
          : "Max price";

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
          <legend className="text-xs font-semibold text-ink">
            Type / mode
          </legend>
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

      <fieldset className="space-y-2">
        <legend className="flex w-full items-center justify-between text-xs font-semibold text-ink">
          <span>{priceLegend}</span>
          <span className="font-semibold text-accent tabular-nums">
            {maxPrice >= highestPrice ? "Any" : formatETB(maxPrice)}
          </span>
        </legend>
        <div className="rounded-xl border border-line bg-surface-2 px-3.5 py-3">
          <label htmlFor={`${idPrefix}-max-price`} className="sr-only">
            Maximum amount in Ethiopian Birr
          </label>
          <input
            id={`${idPrefix}-max-price`}
            type="range"
            min={minPrice}
            max={highestPrice}
            step={step}
            value={Math.min(maxPrice, highestPrice)}
            onChange={(e) => onMaxPriceChange(Number(e.target.value))}
            className="w-full accent-[var(--accent)]"
          />
          <div className="mt-1 flex justify-between text-[11px] text-ink-3 tabular-nums">
            <span>{formatETB(minPrice)}</span>
            <span>{formatETB(highestPrice)}</span>
          </div>
        </div>
      </fieldset>

      {showShopFilter && shops.length > 1 && (
        <fieldset className="space-y-2">
          <legend className="text-xs font-semibold text-ink">
            {shopLegend}{" "}
            <span className="font-normal text-ink-3 tabular-nums">
              ({shops.length})
            </span>
          </legend>
          <div className="flex flex-wrap gap-1.5 lg:max-h-48 lg:overflow-y-auto lg:pr-1">
            <button
              type="button"
              aria-pressed={selectedShop === "all"}
              onClick={() => onShopChange("all")}
              className={chipClass(selectedShop === "all")}
            >
              All channels
            </button>
            {shops.map((shop) => (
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
            {locations.map((loc) => (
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
            {sizes.map((size) => (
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
