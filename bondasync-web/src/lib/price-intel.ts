import type { CatalogItem } from "./listings";

export interface CategoryPriceBenchmark {
  key: string;
  medianETB: number;
  sampleCount: number;
}

function median(sortedNumbers: number[]): number {
  const len = sortedNumbers.length;
  if (len === 0) return 0;
  const mid = Math.floor(len / 2);
  if (len % 2 === 1) return sortedNumbers[mid]!;
  return Math.round((sortedNumbers[mid - 1]! + sortedNumbers[mid]!) / 2);
}

/**
 * P41: Computes statistically sound rolling median ETB prices per (postType, category) bucket.
 * Requires at least 4 priced items in a bucket so medians are never distorted by tiny samples.
 */
export function computeCategoryBenchmarks(
  items: CatalogItem[]
): Map<string, CategoryPriceBenchmark> {
  const buckets = new Map<string, number[]>();

  for (const item of items) {
    if (typeof item.priceETB !== "number" || item.priceETB <= 0) continue;
    const postType = item.postType ?? "product";
    // Only benchmark physical shopping goods & real estate where ETB prices are comparable
    if (postType !== "product" && postType !== "real_estate") continue;
    const key = `${postType}:${item.category}`;
    const list = buckets.get(key) ?? [];
    list.push(item.priceETB);
    buckets.set(key, list);
  }

  const benchmarks = new Map<string, CategoryPriceBenchmark>();
  for (const [key, prices] of buckets.entries()) {
    if (prices.length < 4) continue;
    prices.sort((a, b) => a - b);
    const med = median(prices);
    if (med >= 200) {
      benchmarks.set(key, {
        key,
        medianETB: med,
        sampleCount: prices.length,
      });
    }
  }

  return benchmarks;
}

export function annotateMarketDeals(items: CatalogItem[]): CatalogItem[] {
  const benchmarks = computeCategoryBenchmarks(items);
  if (benchmarks.size === 0) return items;

  return items.map((item) => {
    const postType = item.postType ?? "product";
    const key = `${postType}:${item.category}`;
    const bench = benchmarks.get(key);
    if (!bench || item.priceETB === null || item.status !== "available") {
      return item;
    }

    const diffRatio = (bench.medianETB - item.priceETB) / bench.medianETB;
    const pctBelow = Math.round(diffRatio * 100);

    return {
      ...item,
      marketMedianETB: bench.medianETB,
      dealPercentBelowMedian:
        pctBelow >= 15 && pctBelow <= 65 ? pctBelow : null,
    };
  });
}
