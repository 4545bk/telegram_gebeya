/**
 * Phase 6B (P59) — Synthetic Scale & Regression Benchmark Harness
 * Run via: bun run bench
 * Generates 25,000 realistic multi-sector Ethiopian listings across 1,000 channels
 * and validates P50 / P95 latency against our <150ms production SLA.
 */
import { rankPersonalizedFeed } from "../src/lib/feed";
import type { CatalogItem, Category, PostType } from "../src/lib/listings";
import { annotateMarketDeals } from "../src/lib/price-intel";
import { expandTokens, parseSmartQuery, scoreItem } from "../src/lib/search";
import { scoreSemanticIntent } from "../src/lib/semantic";
import { computeChannelTrustScore } from "../src/lib/trust";

const SECTORS: PostType[] = [
  "product",
  "product",
  "product",
  "product",
  "job",
  "opportunity",
  "real_estate",
  "fitness",
  "event",
];

const CATEGORIES: Category[] = [
  "phones",
  "electronics",
  "fashion",
  "shoes",
  "furniture",
  "cosmetics",
  "cars",
  "home",
  "other",
];

const LOCATIONS = [
  "Bole",
  "Megenagna",
  "Piassa",
  "CMC",
  "Kazanchis",
  "Sarbet",
  "Jemo",
  "Ayat",
];

const SAMPLE_TITLES = [
  "iPhone 14 Pro 256GB Space Black",
  "Nike Air Force 1 White Sneakers",
  "MacBook Air M2 University Laptop",
  "Vintage Oversized Denim Jacket Bonda",
  "Senior Frontend Engineer Remote Vacancy",
  "2 Bedroom Modern Apartment for Rent",
  "Dior Sauvage Perfume Gift Box 100ml",
  "Fully Funded Masters Scholarship 2027",
  "Bole Fitness Gym Monthly Membership",
];

function generateSyntheticCatalog(count: number): CatalogItem[] {
  const nowMs = Date.now();
  const items: CatalogItem[] = new Array(count);

  for (let i = 0; i < count; i++) {
    const channelIdx = i % 1000;
    const channel = `addis_channel_${channelIdx}`;
    const postType = SECTORS[i % SECTORS.length]!;
    const category = CATEGORIES[i % CATEGORIES.length]!;
    const location = LOCATIONS[i % LOCATIONS.length]!;
    const baseTitle = SAMPLE_TITLES[i % SAMPLE_TITLES.length]!;
    const priceETB = 800 + ((i * 137) % 120000);

    items[i] = {
      id: `${channel}-${i + 1}`,
      channel,
      messageId: i + 1,
      postUrl: `https://t.me/${channel}/${i + 1}`,
      rawCaption: `${baseTitle} available around ${location}. Price ${priceETB} ETB. Call 0911223344`,
      postedAt: new Date(nowMs - (i % 720) * 3_600_000).toISOString(),
      viewsRaw: i % 5 === 0 ? "2.4K" : "420",
      images:
        postType === "job" || postType === "opportunity"
          ? []
          : [`https://pub-5b5339b09d80478aa83686b8a76f5426.r2.dev/${channel}/${i + 1}-0.webp`],
      sourcePhotoCount: postType === "job" ? 0 : 2,
      aiExtracted: true,
      postType,
      title: `${baseTitle} #${i % 97}`,
      category,
      subCategory: null,
      size: i % 3 === 0 ? "42" : "L",
      brand: i % 2 === 0 ? "Nike" : "Apple",
      color: "Black",
      condition: i % 2 === 0 ? "new" : "thrift",
      priceETB,
      currency: "ETB",
      phone: "+251911223344",
      location,
      status: i % 11 === 0 ? "sold" : "available",
      soldReports: 0,
    };
  }
  return items;
}

function measure(name: string, iterations: number, fn: () => void) {
  const times: number[] = [];
  // Warmup
  fn();
  for (let i = 0; i < iterations; i++) {
    const t0 = performance.now();
    fn();
    times.push(performance.now() - t0);
  }
  times.sort((a, b) => a - b);
  const p50 = times[Math.floor(times.length * 0.5)] ?? 0;
  const p95 = times[Math.floor(times.length * 0.95)] ?? 0;
  const max = times[times.length - 1] ?? 0;
  console.log(
    `[bench] ${name.padEnd(42)} | P50=${p50.toFixed(2)}ms | P95=${p95.toFixed(2)}ms | MAX=${max.toFixed(2)}ms`
  );
  return { p50, p95, max };
}

function main() {
  const ITEM_COUNT = 25_000;
  const WINDOW_COUNT = 2_000; // Production warm catalog window size
  console.log(
    `=== Telegram Gebeya Synthetic Scale Benchmark (${ITEM_COUNT.toLocaleString("en-US")} total items, ${WINDOW_COUNT.toLocaleString("en-US")} warm search window) ===`
  );

  const fullCatalog = generateSyntheticCatalog(ITEM_COUNT);
  const warmWindow = fullCatalog.slice(0, WINDOW_COUNT);
  const nowMs = Date.now();

  const queries = [
    "iphone bole under 70k",
    "ጫማ size 42",
    "gift for mom under 3000",
    "university laptop",
    "remote frontend job",
  ];

  const searchStats = measure("Hybrid BM25 + Semantic Search (2K window)", 40, () => {
    const q = queries[Math.floor(Math.random() * queries.length)]!;
    const parsed = parseSmartQuery(q);
    const groups = expandTokens(parsed.cleanedQuery);
    let hits = 0;
    for (const item of warmWindow) {
      const s = scoreItem(item, groups, nowMs) + scoreSemanticIntent(item, q);
      if (s > 0) hits += 1;
    }
    if (hits < 0) throw new Error("unreachable");
  });

  const feedStats = measure("Personalized For-You Feed (2K window)", 30, () => {
    rankPersonalizedFeed(
      warmWindow,
      {
        categories: { phones: 18, shoes: 12 },
        locations: { Bole: 15 },
        followedChannels: ["addis_channel_0", "addis_channel_12"],
        priceAnchorETB: 35000,
      },
      "for_you",
      12,
      nowMs
    );
  });

  const dealStats = measure("Market Price Intelligence (2K window)", 20, () => {
    annotateMarketDeals(warmWindow);
  });

  const trustStats = measure("Trust Score Engine (1,000 channels)", 15, () => {
    for (let c = 0; c < 1000; c++) {
      computeChannelTrustScore({
        claimed: c % 4 === 0,
        botConnected: c % 5 === 0,
        totalCount: 25,
        availableCount: 22,
        lastActiveAt: warmWindow[0]?.postedAt ?? null,
        items: warmWindow.slice(0, 5),
        nowMs,
      });
    }
  });

  const fullScanStats = measure("Full 25,000-item stress scan", 10, () => {
    const groups = expandTokens("iphone");
    for (const item of fullCatalog) {
      scoreItem(item, groups, nowMs);
    }
  });

  const slaFailed =
    searchStats.p95 > 150 ||
    feedStats.p95 > 150 ||
    dealStats.p95 > 150 ||
    trustStats.p95 > 150 ||
    fullScanStats.p95 > 250;

  if (slaFailed) {
    console.error("[bench] FAILED SLA threshold!");
    process.exit(1);
  }
  console.log("=== ALL BENCHMARK SLAs PASSED (<150ms P95 on warm window) ===");
}

main();
