import type { CatalogItem } from "./listings";

export interface CategoryPriceBenchmark {
  key: string;
  medianETB: number;
  sampleCount: number;
}

export type FairPriceVerdict =
  | "great_deal"
  | "fair_price"
  | "above_average"
  | "suspicious_low";

export interface FairPriceMeter {
  scopeLabel: string;
  scopeKind: "model" | "brand" | "category";
  sampleCount: number;
  minETB: number;
  p25ETB: number;
  medianETB: number;
  p75ETB: number;
  maxETB: number;
  /** Positive = cheaper than market median; negative = above median */
  percentVsMedian: number;
  /** 0..100 marker position along [minETB..maxETB] */
  positionPercent: number;
  verdict: FairPriceVerdict;
}

export interface CrossShopMatch {
  id: string;
  channel: string;
  messageId: number;
  title: string;
  priceETB: number;
  location: string | null;
  image: string | null;
  similarity: number;
  samePhotoMatch?: boolean;
}

/**
 * Mission 41: Computes Hamming distance between two 64-bit hex perceptual hashes (dHash).
 * Distance <= 8 indicates the exact same car/phone photo reposted across competing brokers.
 */
export function dHashHammingDistance(
  a: string | null | undefined,
  b: string | null | undefined
): number {
  if (!a || !b || a.length !== 16 || b.length !== 16) return 64;
  try {
    let xor = BigInt(`0x${a}`) ^ BigInt(`0x${b}`);
    let dist = 0;
    while (xor > BigInt(0)) {
      dist += Number(xor & BigInt(1));
      xor >>= BigInt(1);
    }
    return dist;
  } catch {
    return 64;
  }
}

function percentile(sortedNumbers: number[], p: number): number {
  const len = sortedNumbers.length;
  if (len === 0) return 0;
  if (len === 1) return sortedNumbers[0]!;
  const idx = (len - 1) * p;
  const lo = Math.floor(idx);
  const hi = Math.ceil(idx);
  if (lo === hi) return sortedNumbers[lo]!;
  const weight = idx - lo;
  return Math.round(sortedNumbers[lo]! * (1 - weight) + sortedNumbers[hi]! * weight);
}

function median(sortedNumbers: number[]): number {
  return percentile(sortedNumbers, 0.5);
}

const MODEL_STOP_WORDS = new Set([
  "new",
  "used",
  "clean",
  "fresh",
  "original",
  "brand",
  "price",
  "etb",
  "birr",
  "br",
  "addis",
  "ababa",
  "bole",
  "sale",
  "for",
  "the",
  "and",
  "with",
  "box",
  "make",
  "model",
  "available",
  "call",
  "contact",
  "inbox",
  "dm",
  "size",
  "color",
  "pcs",
  "set",
]);

function extractMeaningfulTokens(text: string): string[] {
  return text
    .toLowerCase()
    .replace(/[^\p{L}\p{N}\s]+/gu, " ")
    .split(/\s+/)
    .filter((tok) => tok.length >= 2 && !MODEL_STOP_WORDS.has(tok) && !/^\d{5,}$/.test(tok));
}

/**
 * Extracts a specific model cluster key (e.g., "iphone 15", "toyota corolla", "nike air")
 * for sharper model-level ETB benchmarking and cross-shop comparison.
 */
export function extractPriceClusterKey(item: Pick<CatalogItem, "title" | "brand" | "category">): {
  key: string | null;
  label: string | null;
} {
  const titleLower = item.title.toLowerCase();

  // High-precision Ethiopian commerce model patterns
  const patterns: Array<[RegExp, (m: RegExpMatchArray) => string]> = [
    [/\b(iphone\s*(?:1[1-6]|x[rs]?|se)(?:\s*(?:pro\s*max|pro|plus|mini))?)\b/i, (m) => m[1]!.replace(/\s+/g, " ").trim()],
    [/\b(galaxy\s*[sa]\d{1,2}(?:\s*(?:ultra|plus|fe))?|s2[0-5]\s*(?:ultra|plus)?)\b/i, (m) => `Samsung ${m[1]!.replace(/\s+/g, " ").trim()}`],
    [/\b(redmi\s*(?:note\s*)?\d{1,2}[a-z]?|tecno\s*[a-z]+\s*\d{1,2})\b/i, (m) => m[1]!.replace(/\s+/g, " ").trim()],
    [/\b(macbook\s*(?:air|pro)(?:\s*m[1-4])?|thinkpad|elitebook|latitude|legion|rog\s*strix|pavilion)\b/i, (m) => m[1]!.replace(/\s+/g, " ").trim()],
    [/\b(toyota\s*(?:vitz|corolla|yaris|rav4|hilux|prado|revo|rush)|suzuki\s*(?:dzire|swift|alto|celerio|vitara)|hyundai\s*(?:tucson|elantra|i10|atos|santa\s*fe)|byd\s*(?:e2|seagull|dolphin|yuan|song|qin))\b/i, (m) => m[1]!.replace(/\s+/g, " ").trim()],
    [/\b(air\s*force\s*1|jordan\s*\d{1,2}|dunk\s*low|air\s*max|yeezy|samba|campus\s*00s?)\b/i, (m) => m[1]!.replace(/\s+/g, " ").trim()],
  ];

  for (const [regex, formatter] of patterns) {
    const match = titleLower.match(regex);
    if (match) {
      const pretty = formatter(match)
        .split(" ")
        .map((w) => {
          const low = w.toLowerCase();
          if (low === "iphone") return "iPhone";
          if (low === "macbook") return "MacBook";
          if (low === "byd" || low === "rog") return low.toUpperCase();
          return low[0]!.toUpperCase() + low.slice(1);
        })
        .join(" ");
      return { key: `${item.category}:${pretty.toLowerCase()}`, label: pretty };
    }
  }

  return { key: null, label: null };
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

export function extractStorageSpec(
  item: Pick<CatalogItem, "title" | "size">
): string | null {
  const hay = `${item.title} ${item.size ?? ""}`;
  const m = hay.match(/\b(32|64|128|256|512)\s*gb\b|\b([12])\s*tb\b/i);
  if (!m) return null;
  if (m[2]) return `${m[2]}TB`;
  return `${m[1]}GB`;
}

/**
 * Guardrail for flagship smartphones frequently targeted by Dubai clone/scam posts in Ethiopia.
 * If an S23 Ultra / S24 Ultra / iPhone 15 Pro is listed below realistic Ethiopian used floors,
 * NEVER label it a green "Great deal" — flag it `suspicious_low`.
 */
export function detectFlagshipFloorETB(
  item: Pick<CatalogItem, "title" | "category">
): number | null {
  if (item.category === "phones") {
    const t = item.title.toLowerCase();
    if (/\b(?:iphone\s*16\s*pro|iphone\s*15\s*pro|s24\s*ultra|s25\s*ultra)\b/i.test(t)) {
      return 70_000;
    }
    if (/\b(?:iphone\s*15|iphone\s*14\s*pro|s23\s*ultra|s22\s*ultra)\b/i.test(t)) {
      return 55_000;
    }
  }
  return null;
}

/**
 * Stage 3 (Hardened): Computes a model (with storage & condition) -> brand -> category
 * Ethiopia Fair Market Price Meter with strict clone/bait-price anomaly detection.
 */
export function computeFairPriceMeter(
  target: CatalogItem,
  pool: CatalogItem[]
): FairPriceMeter | null {
  if (typeof target.priceETB !== "number" || target.priceETB <= 0) return null;
  const targetPostType = target.postType ?? "product";
  if (targetPostType !== "product" && targetPostType !== "real_estate") return null;

  const comparable = pool.filter(
    (item) =>
      (item.postType ?? "product") === targetPostType &&
      item.category === target.category &&
      typeof item.priceETB === "number" &&
      item.priceETB >= 150
  );

  const flagshipFloor = detectFlagshipFloorETB(target);
  const targetCluster = extractPriceClusterKey(target);
  const targetStorage = extractStorageSpec(target);
  const targetCond = target.condition !== "unknown" ? target.condition : null;

  let selectedPrices: number[] = [];
  let scopeLabel = target.category.charAt(0).toUpperCase() + target.category.slice(1);
  let scopeKind: FairPriceMeter["scopeKind"] = "category";

  // 1. Model-level comps (strictly same model; refine by same storage & condition when >= 3 exist)
  if (targetCluster.key && targetCluster.label) {
    const modelMatches = comparable.filter(
      (c) => extractPriceClusterKey(c).key === targetCluster.key
    );
    const exactStorageCond = modelMatches.filter((c) => {
      const sOk = !targetStorage || extractStorageSpec(c) === targetStorage;
      const cOk = !targetCond || c.condition === targetCond || c.condition === "unknown";
      return sOk && cOk;
    });

    if (exactStorageCond.length >= 3) {
      selectedPrices = exactStorageCond.map((c) => c.priceETB!).sort((a, b) => a - b);
      scopeLabel = targetStorage
        ? `${targetCluster.label} ${targetStorage}`
        : targetCluster.label;
      scopeKind = "model";
    } else if (modelMatches.length >= 3) {
      selectedPrices = modelMatches.map((c) => c.priceETB!).sort((a, b) => a - b);
      scopeLabel = targetCluster.label;
      scopeKind = "model";
    } else if (flagshipFloor !== null) {
      // Flagship phone with < 3 exact model comps: NEVER mix with cheap budget phones of the same brand!
      if (target.priceETB < flagshipFloor) {
        const estMedian = Math.round(flagshipFloor * 1.45);
        return {
          scopeLabel: targetStorage
            ? `${targetCluster.label} ${targetStorage}`
            : targetCluster.label,
          scopeKind: "model",
          sampleCount: Math.max(1, modelMatches.length),
          minETB: flagshipFloor,
          p25ETB: flagshipFloor,
          medianETB: estMedian,
          p75ETB: Math.round(flagshipFloor * 1.8),
          maxETB: Math.round(flagshipFloor * 2.1),
          percentVsMedian: Math.round(((estMedian - target.priceETB) / estMedian) * 100),
          positionPercent: 4,
          verdict: "suspicious_low",
        };
      }
      return null;
    }
  }

  // 2. Brand-level comps (>= 4 priced listings in same category + brand)
  if (selectedPrices.length === 0 && target.brand && target.brand.trim().length >= 2) {
    const brandLower = target.brand.trim().toLowerCase();
    const brandPrices = comparable
      .filter((c) => (c.brand ?? "").trim().toLowerCase() === brandLower)
      .map((c) => c.priceETB!)
      .sort((a, b) => a - b);
    if (brandPrices.length >= 4) {
      selectedPrices = brandPrices;
      scopeLabel = `${target.brand.trim()} ${scopeLabel}`;
      scopeKind = "brand";
    }
  }

  // 3. Category-level comps (>= 5 priced listings)
  if (selectedPrices.length === 0) {
    const catPrices = comparable.map((c) => c.priceETB!).sort((a, b) => a - b);
    if (catPrices.length < 5) return null;
    selectedPrices = catPrices;
  }

  const p25ETB = percentile(selectedPrices, 0.25);
  const medianETB = percentile(selectedPrices, 0.5);
  const p75ETB = percentile(selectedPrices, 0.75);
  const minETB = selectedPrices[0]!;
  const maxETB = selectedPrices[selectedPrices.length - 1]!;
  if (medianETB < 200) return null;

  const percentVsMedian = Math.round(
    ((medianETB - target.priceETB) / medianETB) * 100
  );

  // Clamp bar visual span to [p10..p90] so extreme outliers don't squish the gauge
  const barMin = percentile(selectedPrices, 0.1);
  const barMax = Math.max(barMin + 1, percentile(selectedPrices, 0.9));
  const rawPos = ((target.priceETB - barMin) / (barMax - barMin)) * 100;
  const positionPercent = Math.max(4, Math.min(96, Math.round(rawPos)));

  let verdict: FairPriceVerdict = "fair_price";
  if (
    (flagshipFloor !== null && target.priceETB < flagshipFloor) ||
    target.priceETB < medianETB * 0.55 ||
    percentVsMedian >= 45
  ) {
    verdict = "suspicious_low";
  } else if (target.priceETB <= p25ETB && percentVsMedian >= 10) {
    verdict = "great_deal";
  } else if (target.priceETB > p75ETB && percentVsMedian <= -15) {
    verdict = "above_average";
  }

  return {
    scopeLabel,
    scopeKind,
    sampleCount: selectedPrices.length,
    minETB,
    p25ETB,
    medianETB,
    p75ETB,
    maxETB,
    percentVsMedian,
    positionPercent,
    verdict,
  };
}

/**
 * Stage 3: Finds competing priced listings of the same/closest product from OTHER Ethiopian Telegram shops
 * so buyers can compare ETB prices across sellers in 1 tap.
 */
export function findCrossShopMatches(
  target: CatalogItem,
  pool: CatalogItem[],
  limit = 4
): CrossShopMatch[] {
  const targetPostType = target.postType ?? "product";
  if (targetPostType !== "product" && targetPostType !== "real_estate") return [];

  const targetCluster = extractPriceClusterKey(target);
  const targetTokens = new Set(extractMeaningfulTokens(target.title));
  if (!targetCluster.key && targetTokens.size < 2) return [];

  const targetBrand = target.brand?.trim().toLowerCase() ?? "";
  const scored: CrossShopMatch[] = [];

  for (const cand of pool) {
    if (cand.id === target.id) continue;
    if (cand.channel === target.channel) continue; // strictly OTHER shops
    if (cand.status !== "available") continue;
    if ((cand.postType ?? "product") !== targetPostType) continue;
    if (cand.category !== target.category) continue;
    if (typeof cand.priceETB !== "number" || cand.priceETB <= 0) continue;

    // Price sanity guard: ignore unrelated accessories (e.g., 500 ETB case vs 85,000 ETB iPhone)
    if (target.priceETB && target.priceETB > 0) {
      const ratio = cand.priceETB / target.priceETB;
      if (ratio < 0.35 || ratio > 2.8) continue;
    }

    const candCluster = extractPriceClusterKey(cand);
    const sameModel = Boolean(targetCluster.key && candCluster.key === targetCluster.key);
    const samePhotoMatch =
      Boolean(target.imageHash && cand.imageHash) &&
      dHashHammingDistance(target.imageHash, cand.imageHash) <= 8;

    const candTokens = new Set(extractMeaningfulTokens(cand.title));
    let overlap = 0;
    for (const tok of targetTokens) {
      if (candTokens.has(tok)) overlap += 1;
    }
    const union = targetTokens.size + candTokens.size - overlap;
    const jaccard = union > 0 ? overlap / union : 0;
    const brandBonus =
      targetBrand && (cand.brand ?? "").trim().toLowerCase() === targetBrand ? 0.18 : 0;
    const similarity = Math.min(
      1,
      (samePhotoMatch ? 0.96 : 0) + (sameModel ? 0.85 : 0) + jaccard * 0.75 + brandBonus
    );

    if (samePhotoMatch || sameModel || (overlap >= 2 && jaccard >= 0.42)) {
      scored.push({
        id: cand.id,
        channel: cand.channel,
        messageId: cand.messageId,
        title: cand.title,
        priceETB: cand.priceETB,
        location: cand.location,
        image: cand.images[0] ?? null,
        similarity,
        samePhotoMatch,
      });
    }
  }

  // Keep best match per competing shop, then sort lowest ETB price first
  const byShop = new Map<string, CrossShopMatch>();
  for (const m of scored) {
    const prev = byShop.get(m.channel);
    if (!prev || m.similarity > prev.similarity || (m.similarity === prev.similarity && m.priceETB < prev.priceETB)) {
      byShop.set(m.channel, m);
    }
  }

  return Array.from(byShop.values())
    .sort((a, b) => a.priceETB - b.priceETB || b.similarity - a.similarity)
    .slice(0, limit);
}
