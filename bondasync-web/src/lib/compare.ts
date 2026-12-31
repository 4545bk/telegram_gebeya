import { parseCaptionKeyValues } from "./caption-parser";
import { inferItemCity } from "./cities";
import type { CatalogItem } from "./listings";

export const MAX_COMPARE_ITEMS = 3;

export function toggleCompareList(
  current: CatalogItem[],
  item: CatalogItem
): CatalogItem[] {
  const exists = current.some((entry) => entry.id === item.id);
  if (exists) {
    return current.filter((entry) => entry.id !== item.id);
  }
  const next = [...current, item];
  return next.length > MAX_COMPARE_ITEMS
    ? next.slice(next.length - MAX_COMPARE_ITEMS)
    : next;
}

export function findLowestPriceItemId(items: CatalogItem[]): string | null {
  const priced = items.filter(
    (item): item is CatalogItem & { priceETB: number } =>
      typeof item.priceETB === "number" && item.priceETB > 0
  );
  if (priced.length < 2) return null;
  priced.sort((a, b) => a.priceETB - b.priceETB);
  const lowest = priced[0]!;
  const second = priced[1]!;
  // Only highlight a winner when one is strictly cheaper
  return lowest.priceETB < second.priceETB ? lowest.id : null;
}

export interface ComparisonSpecRow {
  label: string;
  values: Array<string | null>;
}

/**
 * Builds structured side-by-side spec rows (Location/City, Size, Brand, Condition,
 * plus shared/top parsed Key:Value Telegram specs like Year, Mileage, Battery, RAM).
 */
export function buildComparisonSpecRows(
  items: CatalogItem[]
): ComparisonSpecRow[] {
  if (items.length === 0) return [];

  const rows: ComparisonSpecRow[] = [];
  const pushRowIfAny = (label: string, values: Array<string | null>) => {
    if (values.some((v) => v && v.trim().length > 0)) {
      rows.push({ label, values });
    }
  };

  pushRowIfAny(
    "Shop",
    items.map((item) => `@${item.channel}`)
  );
  pushRowIfAny(
    "City / Location",
    items.map((item) => item.location ?? inferItemCity(item))
  );
  pushRowIfAny(
    "Brand",
    items.map((item) => item.brand)
  );
  pushRowIfAny(
    "Size / Storage",
    items.map((item) => item.size)
  );
  pushRowIfAny(
    "Condition",
    items.map((item) =>
      item.condition && item.condition !== "unknown"
        ? item.condition.charAt(0).toUpperCase() + item.condition.slice(1)
        : null
    )
  );

  // Extract inline Telegram Key:Value specs per item and surface up to 6 key rows
  const parsedMaps = items.map((item) => {
    const map = new Map<string, { label: string; value: string }>();
    for (const pair of parseCaptionKeyValues(item.rawCaption ?? "")) {
      const key = pair.label.toLowerCase();
      if (
        key === "contact" ||
        key === "phone" ||
        key === "price" ||
        key === "total price"
      ) {
        continue;
      }
      if (!map.has(key)) {
        map.set(key, pair);
      }
    }
    return map;
  });

  const labelScores = new Map<string, { label: string; freq: number }>();
  for (const map of parsedMaps) {
    for (const [key, entry] of map.entries()) {
      const existing = labelScores.get(key);
      if (existing) {
        existing.freq += 1;
      } else {
        labelScores.set(key, { label: entry.label, freq: 1 });
      }
    }
  }

  const topDynamicKeys = Array.from(labelScores.entries())
    .sort((a, b) => b[1].freq - a[1].freq)
    .slice(0, 6);

  for (const [key, meta] of topDynamicKeys) {
    pushRowIfAny(
      meta.label,
      parsedMaps.map((m) => m.get(key)?.value ?? null)
    );
  }

  return rows;
}
