import { describe, expect, it } from "bun:test";
import { getPaginationWindow } from "../components/PaginationBar";
import { resolveTelegramStartParam } from "../components/TelegramBridge";
import { getConfiguredAiProviders } from "./ai-router";
import { maskAuditIp } from "./admin-audit";
import {
  createAdminOtpChallenge,
  verifyAdminOtpChallenge,
} from "./admin-auth";
import { normalizeSearchDemandQuery } from "./analytics";
import {
  decodeAlertStartPayload,
  encodeAlertStartPayload,
} from "./alert-deeplink";
import {
  CATEGORIES,
  buildMobileCategoryHref,
  buildMobileCategoryStats,
  mapItemToMobileCategoryKey,
} from "./categories";
import { clearMemoryCache, getCachedJson, setCachedJson } from "./cache";
import {
  buildSellerDmUrl,
  extractSellerDmHandle,
  parseCaptionKeyValues,
} from "./caption-parser";
import {
  formatTelegramDealCaption,
  selectDailyDigestDeals,
} from "./channel-broadcast";
import {
  isBlockedChannelContent,
  parseSubmittedHandle,
} from "./channel-submit";
import { detectEthiopianCity, inferItemCity, normalizeCityParam } from "./cities";
import {
  buildComparisonSpecRows,
  findLowestPriceItemId,
  toggleCompareList,
} from "./compare";
import {
  buildConciergeFollowUps,
  detectConciergeIntent,
} from "./concierge";
import { buildMongoSearchFilter, buildMongoSortSpec } from "./db-search";
import {
  normalizeAndQuantizeEmbedding,
  scoreVectorSimilarity,
} from "./embeddings";
import { computeCentroidVector, isNonShoppingItem, rankPersonalizedFeed } from "./feed";
import { filterShoppingShops, type CatalogItem, type ShopSummary } from "./listings";
import {
  createMerchantMagicToken,
  createMerchantSessionToken,
  verifyMerchantMagicToken,
  verifyMerchantSessionToken,
} from "./merchant-auth";
import { buildOsmEmbedUrl, ETHIOPIA_MAP_SPOTS, matchItemMapSpot } from "./neighborhood-coords";
import {
  computeFairPriceMeter,
  dHashHammingDistance,
  extractPriceClusterKey,
  findCrossShopMatches,
} from "./price-intel";
import {
  cleanPaymentReference,
  isPlausibleTelebirrCode,
  normalizeTelebirrCode,
  parseTelebirrReceiptHtml,
} from "./telebirr-verifier";
import { EAST_AFRICA_MARKETS, getActiveMarkets } from "./countries";
import { convertFromETB, formatDiasporaUsdEstimate } from "./currency";
import { buildProductPageJsonLd } from "./product-schema";
import {
  buildBuyerContactLink,
  buildOfferTelegramDeepLink,
  validateOfferPayload,
} from "./offers";
import { validatePushSubscription } from "./push";
import {
  buildRssFeedXml,
  collectPrioritySeoUrls,
  escapeXml,
} from "./seo-indexnow";
import {
  isIpOrInternalHost,
  isSafeMediaUrl,
  isSafePublicHttpsUrl,
} from "./ssrf-guard";
import { annotateMarketDeals } from "./price-intel";
import { checkRateLimit, resetRateLimitStoreForTests } from "./rate-limit";
import {
  buildFacets,
  expandTokens,
  interleaveDiverseCatalog,
  isWithinEditDistanceOne,
  parseSmartQuery,
  parseViewsCount,
  scoreItem,
} from "./search";
import { cosineSimilarity, scoreSemanticIntent } from "./semantic";
import { parseAlertCommand } from "./telegram-bot";
import { evaluateGroupMessage, parseGroupPriceETB } from "./telegram-group";
import { computeChannelTrustScore, detectSuspiciousListing } from "./trust";

function makeItem(overrides: Partial<CatalogItem>): CatalogItem {
  return {
    id: "shop-1",
    channel: "addisshop",
    messageId: 1,
    postUrl: "https://t.me/addisshop/1",
    rawCaption: "Great item",
    postedAt: new Date("2026-12-28T10:00:00.000Z").toISOString(),
    viewsRaw: "500",
    images: ["https://pub.r2.dev/addisshop/1-0.webp"],
    sourcePhotoCount: 1,
    aiExtracted: true,
    title: "Sample Product",
    category: "other",
    subCategory: null,
    size: null,
    brand: null,
    color: null,
    condition: "unknown",
    priceETB: 1500,
    currency: "ETB",
    phone: null,
    location: "Bole",
    status: "available",
    soldReports: 0,
    ...overrides,
  };
}

describe("Amharic query expansion & typo tolerance", () => {
  it("expands Amharic keywords into English synonyms", () => {
    const groups = expandTokens("ጫማ");
    expect(groups[0]).toContain("shoes");
    expect(groups[0]).toContain("sneakers");

    const phoneGroups = expandTokens("ስልክ");
    expect(phoneGroups[0]).toContain("phones");
    expect(phoneGroups[0]).toContain("iphone");
  });

  it("matches edit-distance-1 typos and rejects distant words", () => {
    expect(isWithinEditDistanceOne("ipone", "iphone")).toBe(true);
    expect(isWithinEditDistanceOne("jaket", "jacket")).toBe(true);
    expect(isWithinEditDistanceOne("sofa", "laptop")).toBe(false);
  });

  it("parses Telegram K/M view counts accurately", () => {
    expect(parseViewsCount("1.4K")).toBe(1400);
    expect(parseViewsCount("2.5M")).toBe(2500000);
    expect(parseViewsCount("320")).toBe(320);
    expect(parseViewsCount(null)).toBe(0);
  });
});

describe("Search ranking & facets", () => {
  const nowMs = Date.parse("2026-12-29T12:00:00.000Z");

  it("ranks exact title matches above caption-only matches and available above sold", () => {
    const titleMatch = makeItem({
      id: "a-1",
      title: "iPhone 13 Pro 256GB",
      category: "phones",
      brand: "Apple",
      status: "available",
    });
    const captionMatch = makeItem({
      id: "a-2",
      title: "Protective Silicone Case",
      category: "electronics",
      rawCaption: "Fits iPhone 13 Pro neatly",
      status: "available",
    });
    const soldTitleMatch = makeItem({
      id: "a-3",
      title: "iPhone 13 Pro 256GB",
      category: "phones",
      brand: "Apple",
      status: "sold",
    });

    const groups = expandTokens("iphone");
    const s1 = scoreItem(titleMatch, groups, nowMs);
    const s2 = scoreItem(captionMatch, groups, nowMs);
    const s3 = scoreItem(soldTitleMatch, groups, nowMs);

    expect(s1).toBeGreaterThan(s2);
    expect(s1).toBeGreaterThan(s3);
  });

  it("matches Amharic ጫማ against English Sneakers title", () => {
    const shoe = makeItem({
      title: "Adidas Campus Sneakers",
      category: "shoes",
      subCategory: "sneakers",
    });
    const score = scoreItem(shoe, expandTokens("ጫማ"), nowMs);
    expect(score).toBeGreaterThan(0);
  });

  it("computes accurate facets, sectors, and price bounds", () => {
    const items = [
      makeItem({ id: "1", postType: "product", category: "phones", priceETB: 45000, location: "Bole", size: "128GB" }),
      makeItem({ id: "2", postType: "job", category: "other", organization: "Addis Tech", priceETB: 60000, location: "Bole" }),
      makeItem({ id: "3", postType: "product", category: "shoes", priceETB: 4800, location: "Megenagna", size: "43" }),
    ];
    const facets = buildFacets(items);
    expect(facets.totalCatalogCount).toBe(3);
    expect(facets.sectors[0]).toEqual({ value: "product", count: 2 });
    expect(facets.sectors[1]).toEqual({ value: "job", count: 1 });
    expect(facets.priceBounds).toEqual({ min: 4800, max: 60000 });
    expect(facets.locations[0]).toEqual({ value: "Bole", count: 2 });

    // Amharic job search matches job postType & organization
    const jobGroups = expandTokens("ስራ");
    expect(jobGroups[0]).toContain("job");
    expect(scoreItem(items[1]!, jobGroups, Date.now())).toBeGreaterThan(0);
  });
});

describe("Sliding-window IP rate limiter", () => {
  it("allows up to limit and blocks subsequent requests with retryAfterSeconds", () => {
    resetRateLimitStoreForTests();
    const req = new Request("http://localhost:3000/api/events", {
      headers: { "x-forwarded-for": "196.188.10.20" },
    });
    const opts = { namespace: "test-ns", limit: 2, windowMs: 60_000 };
    const t0 = 1_700_000_000_000;

    expect(checkRateLimit(req, opts, t0).allowed).toBe(true);
    expect(checkRateLimit(req, opts, t0 + 100).allowed).toBe(true);
    const blocked = checkRateLimit(req, opts, t0 + 200);
    expect(blocked.allowed).toBe(false);
    expect(blocked.retryAfterSeconds).toBeGreaterThan(0);

    // After window passes, requests are allowed again
    expect(checkRateLimit(req, opts, t0 + 61_000).allowed).toBe(true);
  });
});

describe("Telegram Bot commands & Mini App deep-links", () => {
  it("parses /alert commands with optional max ETB budget", () => {
    expect(parseAlertCommand("/alert iphone 13 75000")).toEqual({
      keyword: "iphone 13",
      maxPriceETB: 75000,
    });
    expect(parseAlertCommand("/alert ጫማ 4,000ETB")).toEqual({
      keyword: "ጫማ",
      maxPriceETB: 4000,
    });
    expect(parseAlertCommand("/alert velvet sofa")).toEqual({
      keyword: "velvet sofa",
      maxPriceETB: null,
    });
    expect(parseAlertCommand("/alert")).toBeNull();
  });

  it("resolves Telegram Mini App startapp deep-link params safely", () => {
    expect(resolveTelegramStartParam("shop_binabonda")).toBe("/s/binabonda");
    expect(resolveTelegramStartParam("p_thriftcartel_bonda_27057")).toBe(
      "/p/thriftcartel_bonda/27057"
    );
    expect(resolveTelegramStartParam("cat_phones")).toBe("/?category=phones");
    expect(resolveTelegramStartParam("invalid/../etc")).toBeNull();
  });
});

describe("Smart Query Parser & Windowed Pagination (P36.1 & P36.5)", () => {
  it("extracts inline budget, location, and size from natural queries", () => {
    expect(parseSmartQuery("iphone 13 bole under 70k")).toEqual({
      cleanedQuery: "iphone 13",
      extractedMinPrice: null,
      extractedMaxPrice: 70000,
      extractedLocation: "Bole",
      extractedSize: null,
    });
    expect(parseSmartQuery("ጫማ size 42 under 5000")).toEqual({
      cleanedQuery: "ጫማ",
      extractedMinPrice: null,
      extractedMaxPrice: 5000,
      extractedLocation: null,
      extractedSize: "42",
    });
    // Transliterations + English plural stemming
    expect(expandTokens("chama")[0]).toContain("shoes");
    expect(expandTokens("jackets")[0]).toContain("jacket");
  });

  it("generates clean Prev 1 2 3 4 5 ... N Next pagination windows", () => {
    expect(getPaginationWindow(1, 5)).toEqual([1, 2, 3, 4, 5]);
    expect(getPaginationWindow(2, 18)).toEqual([1, 2, 3, 4, 5, "ellipsis", 18]);
    expect(getPaginationWindow(9, 18)).toEqual([1, "ellipsis", 8, 9, 10, "ellipsis", 18]);
    expect(getPaginationWindow(17, 18)).toEqual([1, "ellipsis", 14, 15, 16, 17, 18]);
  });
});

describe("AI Personalization Feed & Gebeya Concierge (P37-P40)", () => {
  const nowMs = Date.parse("2026-12-29T15:00:00.000Z");

  it("ranks items matching user taste & followed channels higher and enforces shop diversity", () => {
    const pool = [
      makeItem({ id: "a-1", channel: "spamshop", category: "fashion", priceETB: 1000, viewsRaw: "5K" }),
      makeItem({ id: "a-2", channel: "spamshop", category: "fashion", priceETB: 1000, viewsRaw: "5K" }),
      makeItem({ id: "a-3", channel: "spamshop", category: "fashion", priceETB: 1000, viewsRaw: "5K" }),
      makeItem({ id: "b-1", channel: "phoneshop", category: "phones", location: "Bole", priceETB: 55000, viewsRaw: "300" }),
    ];

    const feed = rankPersonalizedFeed(
      pool,
      {
        categories: { phones: 15 },
        locations: { Bole: 10 },
        followedChannels: ["phoneshop"],
        priceAnchorETB: 60000,
      },
      "for_you",
      4,
      nowMs
    );

    expect(feed[0]?.item.id).toBe("b-1");
    const spamCount = feed.filter((f) => f.item.channel === "spamshop").length;
    expect(spamCount).toBeLessThanOrEqual(2);
  });

  it("detects natural-language sector, mode, location, and budget intent", () => {
    const jobIntent = detectConciergeIntent("Find me remote jobs in Bole");
    expect(jobIntent.sector).toBe("job");
    expect(jobIntent.mode).toBe("Remote");
    expect(jobIntent.location).toBe("Bole");

    const phoneIntent = detectConciergeIntent("Show me laptop in Bole under 50k");
    expect(phoneIntent.cleanedQuery).toBe("laptop");
    expect(phoneIntent.location).toBe("Bole");
    expect(phoneIntent.maxPrice).toBe(50000);
  });

  it("computes category median ETB benchmarks and flags below-market Great Deals (P41)", () => {
    const items = [
      makeItem({ id: "p1", category: "phones", priceETB: 40000 }),
      makeItem({ id: "p2", category: "phones", priceETB: 50000 }),
      makeItem({ id: "p3", category: "phones", priceETB: 52000 }),
      makeItem({ id: "p4", category: "phones", priceETB: 58000 }),
      makeItem({ id: "p5", category: "phones", priceETB: 35000 }), // ~30% below median 50,000
    ];
    const annotated = annotateMarketDeals(items);
    const deal = annotated.find((i) => i.id === "p5");
    const pricey = annotated.find((i) => i.id === "p4");
    expect(deal?.marketMedianETB).toBe(50000);
    expect(deal?.dealPercentBelowMedian).toBe(30);
    expect(pricey?.dealPercentBelowMedian).toBeNull();
  });
});

describe("Merchant OS HMAC magic & session tokens (P45)", () => {
  it("creates, verifies, and rejects tampered, expired, or wrong-kind tokens", () => {
    const prevSecret = process.env.MERCHANT_AUTH_SECRET;
    process.env.MERCHANT_AUTH_SECRET = "test_merchant_signing_secret_12345";
    try {
      const t0 = 1_750_000_000_000;
      const magic = createMerchantMagicToken("@BinaBonda", t0);
      expect(magic).not.toBeNull();
      expect(verifyMerchantMagicToken(magic ?? undefined, t0 + 60_000)).toEqual({
        channel: "binabonda",
      });
      // Expired after 15 minutes
      expect(
        verifyMerchantMagicToken(magic ?? undefined, t0 + 20 * 60 * 1000)
      ).toBeNull();
      // Tampered payload rejected
      const tampered = (magic ?? "").replace("binabonda", "otherchan");
      expect(verifyMerchantMagicToken(tampered, t0 + 1000)).toBeNull();
      // Magic token cannot be reused as session cookie
      expect(verifyMerchantSessionToken(magic ?? undefined, t0 + 1000)).toBeNull();

      // Session token works for 14 days
      const session = createMerchantSessionToken("binabonda", t0);
      expect(session).not.toBeNull();
      expect(
        verifyMerchantSessionToken(session ?? undefined, t0 + 7 * 24 * 60 * 60 * 1000)
      ).toEqual({ channel: "binabonda" });
      expect(
        verifyMerchantSessionToken(session ?? undefined, t0 + 15 * 24 * 60 * 60 * 1000)
      ).toBeNull();
    } finally {
      if (prevSecret === undefined) {
        delete process.env.MERCHANT_AUTH_SECRET;
      } else {
        process.env.MERCHANT_AUTH_SECRET = prevSecret;
      }
    }
  });
});

describe("Fast Negotiation Offers & Buyer Contact Deep-Links (P49-P50)", () => {
  it("validates offer payloads and builds pre-filled Telegram deep-links", () => {
    const valid = validateOfferPayload({
      channel: "@BinaBonda",
      messageId: 412,
      offeredPriceETB: 3200,
      buyerName: "Dawit",
      buyerContact: "@dawit_addis",
      note: "Can meet in Bole today",
    });
    expect(valid.ok).toBe(true);
    if (valid.ok) {
      expect(valid.data.channel).toBe("binabonda");
      expect(valid.data.offeredPriceETB).toBe(3200);
    }

    const badPrice = validateOfferPayload({
      channel: "binabonda",
      messageId: 412,
      offeredPriceETB: 10,
      buyerContact: "@dawit",
    });
    expect(badPrice.ok).toBe(false);

    const link = buildOfferTelegramDeepLink({
      channel: "@BinaBonda",
      messageId: 412,
      title: "Nike Air Force 1",
      offeredPriceETB: 3200,
      note: "Bole pickup",
    });
    expect(link).toContain("https://t.me/binabonda?text=");
    expect(decodeURIComponent(link)).toContain("3,200 ETB");
    expect(decodeURIComponent(link)).toContain("Nike Air Force 1");

    expect(buildBuyerContactLink("@dawit_addis")).toBe("https://t.me/dawit_addis");
    expect(buildBuyerContactLink("0911 22 33 44")).toBe("tel:0911223344");
  });
});

describe("Trust Engine, Semantic Search & Multi-Region Cache (P54-P56)", () => {
  it("computes 0-100 channel trust scores and flags scam/bait listings", () => {
    const cleanItems = Array.from({ length: 12 }, (_, idx) =>
      makeItem({ id: `ok-${idx}`, phone: "+251911223344", location: "Bole" })
    );
    const highTrust = computeChannelTrustScore({
      claimed: true,
      botConnected: true,
      totalCount: 12,
      availableCount: 10,
      lastActiveAt: new Date("2026-12-29T10:00:00.000Z").toISOString(),
      items: cleanItems,
      nowMs: Date.parse("2026-12-30T10:00:00.000Z"),
    });
    expect(highTrust.trustScore).toBeGreaterThanOrEqual(85);
    expect(highTrust.trustTier).toBe("high");

    const scamItem = makeItem({
      title: "Guaranteed profit crypto doubler",
      rawCaption: "Send deposit first for 1xbet vip signal",
      category: "other",
    });
    expect(detectSuspiciousListing(scamItem)).toBe("prohibited_or_scam_keywords");

    const baitPhone = makeItem({
      title: "iPhone 15 Pro Max",
      category: "phones",
      priceETB: 10,
    });
    expect(detectSuspiciousListing(baitPhone)).toBe("suspicious_bait_price");
  });

  it("scores conceptual Ethiopian queries semantically and calculates cosine similarity", () => {
    const perfume = makeItem({
      title: "Dior Sauvage Perfume 100ml",
      category: "cosmetics",
      rawCaption: "Original fragrance sealed box",
    });
    const boost = scoreSemanticIntent(perfume, "gift for mom birthday");
    expect(boost).toBeGreaterThanOrEqual(18);

    expect(cosineSimilarity([1, 0, 0], [1, 0, 0])).toBeCloseTo(1, 5);
    expect(cosineSimilarity([1, 0], [0, 1])).toBeCloseTo(0, 5);
  });

  it("stores and retrieves JSON cleanly via the multi-region cache adapter", async () => {
    clearMemoryCache();
    await setCachedJson("test:phase6a", { ok: true, count: 42 }, 30);
    const hit = await getCachedJson<{ ok: boolean; count: number }>("test:phase6a");
    expect(hit).toEqual({ ok: true, count: 42 });
    clearMemoryCache();
    const miss = await getCachedJson("test:phase6a");
    expect(miss).toBeNull();
  });
});

describe("Multi-Shop Diversity Interleaver & Silent Cross-Store Feed (UI-1)", () => {
  it("prevents a single shop from taking consecutive cards or 2 rows in global All mode", () => {
    const entries = [
      { item: makeItem({ id: "a1", channel: "shop_a" }), score: 100 },
      { item: makeItem({ id: "a2", channel: "shop_a" }), score: 99 },
      { item: makeItem({ id: "a3", channel: "shop_a" }), score: 98 },
      { item: makeItem({ id: "b1", channel: "shop_b" }), score: 90 },
      { item: makeItem({ id: "c1", channel: "shop_c" }), score: 85 },
      { item: makeItem({ id: "d1", channel: "shop_d" }), score: 80 },
      { item: makeItem({ id: "e1", channel: "shop_e" }), score: 75 },
      { item: makeItem({ id: "f1", channel: "shop_f" }), score: 70 },
    ];
    const mixed = interleaveDiverseCatalog(entries, 6);
    expect(mixed.length).toBe(entries.length);
    const firstSixChannels = mixed.slice(0, 6).map((e) => e.item.channel);
    expect(new Set(firstSixChannels).size).toBe(6);
  });

  it("excludes text-only jobs from default visual discovery feed and omits 'Because you browse' labels", () => {
    const pool = [
      makeItem({ id: "job-1", channel: "hahujobs", postType: "job", images: [] }),
      makeItem({ id: "p-1", channel: "shop1", category: "phones", priceETB: 45000 }),
      makeItem({ id: "p-2", channel: "shop2", category: "phones", priceETB: 46000 }),
    ];
    const feed = rankPersonalizedFeed(
      pool,
      { categories: { phones: 20 } },
      "for_you",
      6
    );
    expect(feed.some((f) => f.item.id === "job-1")).toBe(false);
    expect(feed.every((f) => !f.reason.includes("Because you browse"))).toBe(true);
  });

  it("extracts inline Key:Value car/electronics specs from dense Telegram captions", () => {
    const bydCaption =
      "Bank 50%50 በ1ሳምንት ይመቻቻል Make: BYD Model: e2 Generation: 1St Trim: Flying Year: 2025/3 👉Battery health 98%🔋 Body Type: Hatchback Seats: 5 Engine: 55KW 74HP Battery Capacity: 38.88KWh Drive Type: Single Motor FWD Transmission: Automatic Top Speed: 130KM/H1 Fuel: Electric Plate:code2 AA* አዲሱ ታርጋ Range: 405KM Condition almost new Mileage: 45,000 Km 👈 Condition:Excellent Bank 2,500,000 ይመቻቻል Cash 2,400,000 BiRR Total price:4,900,000 Bir CONTACT 0900043276 https://t.me/+hxT4RM9g5gU2MDF";
    const specs = parseCaptionKeyValues(bydCaption);
    const map = new Map(specs.map((s) => [s.label.toLowerCase(), s.value]));
    expect(map.get("make")).toBe("BYD");
    expect(map.get("model")).toBe("e2");
    expect(map.get("year")).toBe("2025/3");
    expect(map.get("body type")).toBe("Hatchback");
    expect(map.get("transmission")).toBe("Automatic");
    expect(map.get("fuel")).toBe("Electric");
    expect(map.get("range")).toBe("405KM");
    expect(map.get("mileage")).toBe("45,000 Km");
    expect(map.get("battery health")).toBe("98%");
    expect(map.get("contact")).toBe("0900043276");
  });
});

describe("All-Ethiopia Multi-City Engine & Open Buy/Sell Group Ingestion", () => {
  it("detects English & Amharic Ethiopian regional cities and maps Addis neighborhoods cleanly", () => {
    expect(detectEthiopianCity("Delivering iPhones in Hawassa / ሀዋሳ")).toBe("Hawassa");
    expect(detectEthiopianCity("Fresh laptops in ሀረር city")).toBe("Harar");
    expect(detectEthiopianCity("Nazret / Adama auto market")).toBe("Adama");
    expect(detectEthiopianCity("ባህር ዳር electronics")).toBe("Bahir Dar");
    expect(detectEthiopianCity("Bole Medhanialem")).toBe("Addis Ababa");
    expect(normalizeCityParam("dire-dawa")).toBe("Dire Dawa");
    expect(normalizeCityParam("all")).toBeNull();

    const hawassaItem = makeItem({
      id: "hw-1",
      channel: "hawassaphones",
      location: "Hawassa",
    });
    const addisItem = makeItem({
      id: "aa-1",
      channel: "bole_tech",
      location: "Bole",
    });
    expect(inferItemCity(hawassaItem)).toBe("Hawassa");
    expect(inferItemCity(addisItem)).toBe("Addis Ababa");

    const facets = buildFacets([hawassaItem, addisItem]);
    expect(facets.cities.find((c) => c.value === "Hawassa")?.count).toBe(1);
    expect(facets.cities.find((c) => c.value === "Addis Ababa")?.count).toBe(1);

    const parsed = parseSmartQuery("iphone 13 hawassa under 55k");
    expect(parsed.extractedLocation).toBe("Hawassa");
    expect(parsed.extractedMaxPrice).toBe(55000);
  });

  it("accepts real Buy/Sell Telegram group listings and rejects chat, WTB, and betting spam", () => {
    expect(parseGroupPriceETB("Price 68,000 ETB negotiable 0911223344")).toBe(68000);
    expect(parseGroupPriceETB("iPhone 13 65k birr")).toBe(65000);

    const validPost = evaluateGroupMessage({
      text: "iPhone 13 Pro 256GB clean used for sale, Price 68,000 ETB, Hawassa, call 0911223344",
      hasPhoto: true,
      senderUsername: "dawit_et",
    });
    expect(validPost.accepted).toBe(true);
    expect(validPost.priceETB).toBe(68000);
    expect(validPost.city).toBe("Hawassa");
    expect(validPost.phone).toBe("+251911223344");
    expect(validPost.sellerHandle).toBe("dawit_et");

    const wtbQuestion = evaluateGroupMessage({
      text: "Looking for iPhone 13 under 60,000 birr anyone selling in Bole?",
      hasPhoto: false,
      senderUsername: "buyer1",
    });
    expect(wtbQuestion.accepted).toBe(false);
    expect(wtbQuestion.reason).toBe("wtb_or_question");

    const bettingSpam = evaluateGroupMessage({
      text: "Join 1xbet aviator VIP signal channel win 50,000 birr every day!",
      hasPhoto: true,
      senderUsername: "spammer",
    });
    expect(bettingSpam.accepted).toBe(false);
    expect(bettingSpam.reason).toBe("spam_rejected");

    const shortChat = evaluateGroupMessage({
      text: "Selam bro?",
      hasPhoto: false,
      senderUsername: "chat1",
    });
    expect(shortChat.accepted).toBe(false);
    expect(shortChat.reason).toBe("too_short");
  });

  it("validates public Telegram channel submissions and blocks private links, bots, and spam", () => {
    expect(parseSubmittedHandle("https://t.me/s/HawassaPhones").handle).toBe("hawassaphones");
    expect(parseSubmittedHandle("@addis_laptops").handle).toBe("addis_laptops");
    expect(parseSubmittedHandle("https://t.me/+AYeGYsGXdjM4YmVk").handle).toBeNull();
    expect(parseSubmittedHandle("@HuluTeraBot").handle).toBeNull();
    expect(isBlockedChannelContent("addis1xbet", "1xbet VIP Tips", "Betting")).toBe(true);
    expect(isBlockedChannelContent("hawassaphones", "Hawassa Phones", "iPhone & Samsung")).toBe(
      false
    );
  });

  it("round-trips 1-tap Telegram Bot /start alert deep-link payloads safely", () => {
    const payload = encodeAlertStartPayload("iPhone 13 Pro", 75000);
    expect(payload).toBe("alert_iphone_13_pro__75000");
    expect(payload && payload.length <= 64).toBe(true);
    expect(decodeAlertStartPayload(payload!)).toEqual({
      keyword: "iphone 13 pro",
      maxPriceETB: 75000,
    });

    const noBudget = encodeAlertStartPayload("Honda Fit", null);
    expect(noBudget).toBe("alert_honda_fit");
    expect(decodeAlertStartPayload(noBudget!)).toEqual({
      keyword: "honda fit",
      maxPriceETB: null,
    });
    expect(decodeAlertStartPayload("random_payload")).toBeNull();
  });

  it("manages 3-item side-by-side comparison, highlights lowest ETB price, and aligns Telegram specs", () => {
    const carA = makeItem({
      id: "car-a",
      channel: "abyssiniaauto",
      title: "BYD e2 2025",
      priceETB: 4_900_000,
      location: "Addis Ababa",
      rawCaption: "Make: BYD Year: 2025 Transmission: Automatic Range: 405KM",
    });
    const carB = makeItem({
      id: "car-b",
      channel: "rideaddis",
      title: "Toyota Vitz 2019",
      priceETB: 2_350_000,
      location: "Hawassa",
      rawCaption: "Make: Toyota Year: 2019 Transmission: Automatic Fuel: Petrol",
    });
    const carC = makeItem({ id: "car-c", priceETB: 3_100_000 });
    const carD = makeItem({ id: "car-d", priceETB: 2_800_000 });

    let list = toggleCompareList([], carA);
    list = toggleCompareList(list, carB);
    list = toggleCompareList(list, carC);
    list = toggleCompareList(list, carD); // caps cleanly at 3 (drops oldest carA)
    expect(list.map((i) => i.id)).toEqual(["car-b", "car-c", "car-d"]);
    expect(findLowestPriceItemId(list)).toBe("car-b");

    // Toggle removes existing item
    expect(toggleCompareList(list, carC).map((i) => i.id)).toEqual(["car-b", "car-d"]);

    const rows = buildComparisonSpecRows([carA, carB]);
    const yearRow = rows.find((r) => r.label.toLowerCase() === "year");
    expect(yearRow?.values).toEqual(["2025", "2019"]);
    const shopRow = rows.find((r) => r.label === "Shop");
    expect(shopRow?.values).toEqual(["@abyssiniaauto", "@rideaddis"]);
  });

  it("generates smart AI Concierge follow-up chips and inspects configured AI providers safely", () => {
    const intent = detectConciergeIntent("laptop for university");
    const items = [
      makeItem({ id: "l1", title: "HP EliteBook", category: "electronics", priceETB: 32000 }),
      makeItem({ id: "l2", title: "Dell Latitude", category: "electronics", priceETB: 45000 }),
      makeItem({ id: "l3", title: "MacBook Air", category: "electronics", priceETB: 78000 }),
    ];
    const followUps = buildConciergeFollowUps(intent, items, "en");
    expect(followUps.length).toBeGreaterThanOrEqual(2);
    expect(followUps.some((c) => /under\s+[\d,]+\s+ETB/i.test(c))).toBe(true);
    expect(Array.isArray(getConfiguredAiProviders())).toBe(true);
  });

  it("normalizes compact 256-dim BGE-M3 embeddings and scores high-confidence vector matches (Phase 3)", () => {
    const vecA = normalizeAndQuantizeEmbedding([3, 4, 0, 0], 4);
    expect(vecA).toEqual([0.6, 0.8, 0, 0]);
    const sameBoost = scoreVectorSimilarity(vecA, [0.6, 0.8, 0, 0]);
    expect(sameBoost).toBeGreaterThanOrEqual(40);
    const orthogonalBoost = scoreVectorSimilarity(vecA, [0, 0, 1, 0]);
    expect(orthogonalBoost).toBe(0);
  });

  it("validates Web Push subscriptions securely and formats diverse Telegram daily deal broadcasts (M4)", () => {
    const validSub = validatePushSubscription({
      endpoint: "https://fcm.googleapis.com/fcm/send/example-token-12345",
      keys: {
        p256dh: "BNcRdreALRFXTkOOUHK1EtK2wtaz5Ry4YfYCA_0QTpQtUbVlUls0VJXg7A8u-Ts1XbjhazAkj7I99e8QcYP7DkM",
        auth: "tBHItJI5svbpez7KI4CCXg",
      },
    });
    expect(validSub?.endpoint).toContain("https://fcm.googleapis.com/");
    expect(
      validatePushSubscription({
        endpoint: "http://fcm.googleapis.com/insecure",
        keys: { p256dh: "A".repeat(40), auth: "B".repeat(20) },
      })
    ).toBeNull();
    expect(
      validatePushSubscription({
        endpoint: "https://127.0.0.1/ssrf",
        keys: { p256dh: "A".repeat(40), auth: "B".repeat(20) },
      })
    ).toBeNull();
    expect(
      validatePushSubscription({
        endpoint: "https://localhost:8080/ssrf",
        keys: { p256dh: "A".repeat(40), auth: "B".repeat(20) },
      })
    ).toBeNull();

    const digest = selectDailyDigestDeals(
      [
        makeItem({
          id: "deal-1",
          channel: "shop_alpha",
          messageId: 100,
          title: "iPhone 15 <Pro> & Max",
          priceETB: 95000,
          priceDropPercent: 18,
          location: "Addis Ababa",
        }),
        makeItem({
          id: "deal-dup-shop",
          channel: "shop_alpha",
          title: "Second item same shop",
          priceETB: 40000,
          priceDropPercent: 15,
        }),
        makeItem({
          id: "deal-2",
          channel: "shop_beta",
          title: "MacBook Air M2",
          priceETB: 112000,
          dealPercentBelowMedian: 14,
          location: "Hawassa",
        }),
        makeItem({
          id: "job-skip",
          channel: "jobs_ch",
          postType: "job",
          images: [],
          priceETB: 25000,
          priceDropPercent: 30,
        }),
      ],
      3
    );
    expect(digest.map((d) => d.id)).toEqual(["deal-1", "deal-2"]);

    const formatted = formatTelegramDealCaption(digest[0], "https://hulutera.com");
    expect(formatted.productUrl).toBe("https://hulutera.com/p/shop_alpha/100");
    expect(formatted.caption).toContain("iPhone 15 &lt;Pro&gt; &amp; Max");
    expect(formatted.caption).toContain("95,000 ETB");
    expect(formatted.caption).toContain("-18%");
  });

  it("generates canonical IndexNow priority URLs and valid RSS 2.0 XML for fast indexing (Step 2)", () => {
    expect(escapeXml(`Phones & <Deals> "ET"`)).toBe("Phones &amp; &lt;Deals&gt; &quot;ET&quot;");

    const shops = [
      {
        channel: "abyssiniaauto",
        name: "Abyssinia Auto",
        totalCount: 20,
        availableCount: 18,
        featured: true,
        verified: true,
        categories: ["cars" as const],
        lastActiveAt: null,
        avgPriceETB: 4_000_000,
      },
    ];
    const items = [
      makeItem({
        id: "rss-1",
        channel: "abyssiniaauto",
        messageId: 777,
        title: "BYD e2 & Charger <2025>",
        priceETB: 4_900_000,
        location: "Addis Ababa",
        images: ["https://cdn.hulutera.com/car.webp"],
      }),
      makeItem({
        id: "rss-job-skip",
        channel: "hahujobs",
        messageId: 888,
        postType: "job",
        images: [],
      }),
    ];

    const priorityUrls = collectPrioritySeoUrls("https://www.hulutera.com", shops, items, 100);
    expect(priorityUrls).toContain("https://www.hulutera.com/");
    expect(priorityUrls).toContain("https://www.hulutera.com/feed.xml");
    expect(priorityUrls).toContain("https://www.hulutera.com/city/addis-ababa");
    expect(priorityUrls).toContain("https://www.hulutera.com/c/phones");
    expect(priorityUrls).toContain("https://www.hulutera.com/s/abyssiniaauto");
    expect(priorityUrls).toContain("https://www.hulutera.com/p/abyssiniaauto/777");

    const xml = buildRssFeedXml(items, "https://www.hulutera.com", 20);
    expect(xml).toContain(`<?xml version="1.0" encoding="UTF-8"?>`);
    expect(xml).toContain(`<rss version="2.0"`);
    expect(xml).toContain("BYD e2 &amp; Charger &lt;2025&gt;");
    expect(xml).toContain("https://cdn.hulutera.com/car.webp");
    expect(xml).not.toContain("hahujobs/888");
  });

  it("blocks SSRF IP/hex/octal/localhost/metadata URLs and allows trusted R2 & Telegram media (Step 3)", () => {
    expect(isIpOrInternalHost("localhost")).toBe(true);
    expect(isIpOrInternalHost("127.0.0.1")).toBe(true);
    expect(isIpOrInternalHost("169.254.169.254")).toBe(true);
    expect(isIpOrInternalHost("[::1]")).toBe(true);
    expect(isIpOrInternalHost("0x7f000001")).toBe(true);
    expect(isIpOrInternalHost("2130706433")).toBe(true);
    expect(isIpOrInternalHost("0177.0.0.1")).toBe(true);
    expect(isIpOrInternalHost("cdn.hulutera.com")).toBe(false);

    expect(isSafePublicHttpsUrl("https://www.hulutera.com/shops")).toBe(true);
    expect(isSafePublicHttpsUrl("http://www.hulutera.com/shops")).toBe(false);
    expect(isSafePublicHttpsUrl("https://user:pass@www.hulutera.com")).toBe(false);
    expect(isSafePublicHttpsUrl("https://169.254.169.254/latest/meta-data")).toBe(false);

    expect(isSafeMediaUrl("https://cdn.hulutera.com/shop/123.webp")).toBe(true);
    expect(isSafeMediaUrl("https://pub-5b5339b09d80478aa83686b8a76f5426.r2.dev/a.webp")).toBe(true);
    expect(isSafeMediaUrl("https://evil-example.com/a.webp")).toBe(false);
  });

  it("extracts personal seller DM handles like 'Dm📥@nahom_bn' and builds direct Ask Price links", () => {
    const caption =
      "BK COMPUTERS\nNEW ARRIVAL\nAsus ROG Strix Core i9\nJoin @bkcomputers\nDm📥@nahom_bn\nCall 0911223344";
    expect(extractSellerDmHandle(caption, "bkcomputers")).toBe("nahom_bn");
    expect(extractSellerDmHandle("Join @bkcomputers only", "bkcomputers")).toBeNull();
    expect(extractSellerDmHandle("Contact @HuluTeraBot", "bkcomputers")).toBeNull();

    const dmUrl = buildSellerDmUrl(
      "nahom_bn",
      "Asus ROG Strix Core i9",
      "https://www.hulutera.com/p/bkcomputers/12262",
      true
    );
    expect(dmUrl).toContain("https://t.me/nahom_bn?text=");
    expect(decodeURIComponent(dmUrl)).toContain("How much is");
    expect(decodeURIComponent(dmUrl)).toContain("via HuluTera");
  });

  it("maps existing listings into read-only mobile category slugs with unknowns under more/other", () => {
    const polo = makeItem({ id: "m1", category: "fashion", title: "Lacoste Polo Shirt", images: ["https://cdn.hulutera.com/polo.webp"] });
    const sneakers = makeItem({ id: "m2", category: "shoes", title: "Nike Air Force 1", images: ["https://cdn.hulutera.com/shoe.webp"] });
    const phone = makeItem({ id: "m3", category: "phones", title: "iPhone 15 Pro", images: ["https://cdn.hulutera.com/phone.webp"] });
    const laptop = makeItem({ id: "m4", category: "electronics", title: "Asus ROG Laptop", images: ["https://cdn.hulutera.com/laptop.webp"] });
    const car = makeItem({ id: "m5", category: "cars", title: "Toyota Corolla 2018", images: ["https://cdn.hulutera.com/car.webp"] });
    const sofa = makeItem({ id: "m6", category: "furniture", title: "L-Shape Sofa", images: ["https://cdn.hulutera.com/sofa.webp"] });
    const perfume = makeItem({ id: "m7", category: "cosmetics", title: "Dior Sauvage Perfume", images: ["https://cdn.hulutera.com/perfume.webp"] });
    const mystery = makeItem({ id: "m8", category: "other", title: "Vintage Collectible Box", images: ["https://cdn.hulutera.com/box.webp"] });
    const job = makeItem({ id: "m9", category: "other", postType: "job", title: "Senior Engineer", images: [] });

    expect(mapItemToMobileCategoryKey(polo)).toBe("fashion/polo-shirts");
    expect(mapItemToMobileCategoryKey(sneakers)).toBe("shoes/sneakers");
    expect(mapItemToMobileCategoryKey(phone)).toBe("phones/smartphones");
    expect(mapItemToMobileCategoryKey(laptop)).toBe("electronics/laptops");
    expect(mapItemToMobileCategoryKey(car)).toBe("cars/cars");
    expect(mapItemToMobileCategoryKey(sofa)).toBe("home/furniture");
    expect(mapItemToMobileCategoryKey(perfume)).toBe("beauty/perfume");
    expect(mapItemToMobileCategoryKey(mystery)).toBe("more/other");

    const stats = buildMobileCategoryStats([polo, sneakers, phone, laptop, car, sofa, perfume, mystery, job]);
    expect(stats["fashion/polo-shirts"]?.count).toBe(1);
    expect(stats["fashion/polo-shirts"]?.image).toBe("https://cdn.hulutera.com/polo.webp");
    expect(stats["more/other"]?.count).toBe(1); // job excluded cleanly
    expect(stats["fashion/dresses"]).toBeUndefined();

    const homeGroup = CATEGORIES.find((g) => g.slug === "home")!;
    const furnSub = homeGroup.subs.find((s) => s.slug === "furniture")!;
    expect(buildMobileCategoryHref(homeGroup)).toBe("/c/home");
    expect(buildMobileCategoryHref(homeGroup, furnSub)).toBe("/c/furniture");
  });

  it("emits Google Merchant-compliant Product JSON-LD for priced visual items and clean WebPage for price-on-request/jobs", () => {
    const pricedPhone = makeItem({
      id: "seo-1",
      channel: "bole_phones",
      messageId: 501,
      title: "iPhone 15 Pro 256GB",
      category: "phones",
      brand: "Apple",
      priceETB: 98000,
      images: ["https://cdn.hulutera.com/iphone15.webp"],
      condition: "new",
    });
    const pricedSchema = buildProductPageJsonLd(
      pricedPhone,
      null,
      "https://www.hulutera.com",
      new Date("2027-01-01T00:00:00.000Z")
    ) as { "@graph": Array<Record<string, unknown>> };
    const productNode = pricedSchema["@graph"].find((n) => n["@type"] === "Product") as Record<string, unknown>;
    const breadcrumbNode = pricedSchema["@graph"].find((n) => n["@type"] === "BreadcrumbList");
    expect(productNode).toBeDefined();
    expect(breadcrumbNode).toBeDefined();
    expect(productNode.image).toEqual(["https://cdn.hulutera.com/iphone15.webp"]);
    expect(productNode.sku).toBe("bole_phones-501");
    expect(productNode.brand).toEqual({ "@type": "Brand", name: "Apple" });
    const offers = productNode.offers as Record<string, unknown>;
    expect(offers.price).toBe(98000);
    expect(offers.priceCurrency).toBe("ETB");
    expect(offers.url).toBe("https://www.hulutera.com/p/bole_phones/501");
    expect(offers.shippingDetails).toBeDefined();
    expect(offers.hasMerchantReturnPolicy).toBeDefined();

    // Price-on-request item must NOT emit incomplete Product with missing offers.price
    const porItem = makeItem({
      id: "seo-2",
      channel: "bkcomputers",
      messageId: 502,
      priceETB: null,
      images: ["https://cdn.hulutera.com/rog.webp"],
    });
    const porSchema = buildProductPageJsonLd(porItem, null, "https://www.hulutera.com") as {
      "@graph": Array<Record<string, unknown>>;
    };
    expect(porSchema["@graph"].some((n) => n["@type"] === "Product")).toBe(false);
    expect(porSchema["@graph"].some((n) => n["@type"] === "WebPage")).toBe(true);
    expect(porSchema["@graph"].some((n) => n["@type"] === "BreadcrumbList")).toBe(true);

    // Photo-less or job post must NOT emit Product with missing image
    const noPhotoItem = makeItem({
      id: "seo-3",
      channel: "hahujobs",
      messageId: 503,
      postType: "job",
      priceETB: 40000,
      images: [],
    });
    const jobSchema = buildProductPageJsonLd(noPhotoItem, null, "https://www.hulutera.com") as {
      "@graph": Array<Record<string, unknown>>;
    };
    expect(jobSchema["@graph"].some((n) => n["@type"] === "Product")).toBe(false);
    expect(jobSchema["@graph"].some((n) => n["@type"] === "WebPage")).toBe(true);
  });

  it("builds indexed MongoDB search filters and sort specs for 100k+ listing pushdown (Stage 2)", () => {
    const { filter, hasTextSearch } = buildMongoSearchFilter({
      tokenGroups: [["ጫማ", "shoes", "sneakers"]],
      shoppingDefaultMode: true,
      category: "fashion",
      availableOnly: true,
      minPrice: 1000,
      maxPrice: 6000,
      location: "Bole",
      activeHandles: ["binabonda", "geze205"],
    });
    expect(hasTextSearch).toBe(true);
    const clauses = (filter as { $and?: Array<Record<string, unknown>> }).$and ?? [];
    expect(clauses.some((c) => "$text" in c)).toBe(true);
    expect(clauses.some((c) => "priceETB" in c)).toBe(true);
    expect(clauses.some((c) => "status" in c && c.status === "available")).toBe(true);
    expect(
      clauses.some(
        (c) =>
          "category" in c &&
          Array.isArray((c.category as { $in?: string[] }).$in) &&
          (c.category as { $in: string[] }).$in.includes("jacket")
      )
    ).toBe(true);

    expect(buildMongoSortSpec("price_asc", false)).toEqual({ priceETB: 1, postedAt: -1 });
    expect(buildMongoSortSpec("relevance", true, "bkcomputers")).toEqual({
      pinned: -1,
      score: { $meta: "textScore" },
      postedAt: -1,
    });
    expect(buildMongoSortSpec("newest", false)).toEqual({ postedAt: -1, messageId: -1 });
  });

  it("computes model-level Fair Market ETB Price Meters, cross-shop comparisons, and vector Taste Centroids (Stage 3)", () => {
    expect(
      extractPriceClusterKey({
        title: "Clean iPhone 15 Pro Max 256GB Bole",
        brand: "Apple",
        category: "phones",
      }).label
    ).toBe("iPhone 15 Pro Max");

    const pool = [
      makeItem({ id: "p-1", channel: "shop_a", title: "iPhone 13 128GB Clean", category: "phones", brand: "Apple", priceETB: 48000 }),
      makeItem({ id: "p-2", channel: "shop_b", title: "iPhone 13 128GB Box", category: "phones", brand: "Apple", priceETB: 58000 }),
      makeItem({ id: "p-3", channel: "shop_c", title: "iPhone 13 256GB", category: "phones", brand: "Apple", priceETB: 60000 }),
      makeItem({ id: "p-4", channel: "shop_d", title: "iPhone 13 128GB Sealed", category: "phones", brand: "Apple", priceETB: 64000 }),
      makeItem({ id: "p-5", channel: "shop_e", title: "iPhone 13 Silicone Case", category: "phones", brand: "Apple", priceETB: 800 }),
    ];

    const dealMeter = computeFairPriceMeter(pool[0]!, pool);
    expect(dealMeter?.scopeKind).toBe("model");
    expect(dealMeter?.verdict).toBe("great_deal");
    // Only exact 128GB iPhone 13 comparables are included (excludes 256GB & Silicone Case!)
    expect(dealMeter?.sampleCount).toBe(3);

    const comps = findCrossShopMatches(pool[1]!, pool, 4);
    expect(comps.map((c) => c.channel)).toEqual(["shop_a", "shop_c", "shop_d"]);
    expect(comps[0]?.priceETB).toBe(48000); // sorted lowest ETB first; 800 ETB case excluded!

    // Vector Taste Centroid lifts semantically matching unseen items in For You
    const centroid = computeCentroidVector([
      [1, 0, 0],
      [1, 0, 0],
    ]);
    expect(centroid).toEqual([1, 0, 0]);

    const vecPool = [
      makeItem({ id: "v-seed", channel: "s0", title: "Viewed Item", embedding: [1, 0, 0] }),
      makeItem({ id: "v-match", channel: "s1", title: "Matching Style", embedding: [0.98, 0.2, 0] }),
      makeItem({ id: "v-other", channel: "s2", title: "Unrelated Style", embedding: [0, 0, 1] }),
    ];
    const ranked = rankPersonalizedFeed(
      vecPool,
      { recentItemIds: ["v-seed"] },
      "for_you",
      3
    );
    expect(ranked[0]?.item.id).toBe("v-match");
  });

  it("blocks job/vacancy/event channels like @effoyjobs from visual shopping feeds even if mistagged as product (Mission 6)", () => {
    const jobLeak = makeItem({
      id: "leak-1",
      channel: "effoyjobs",
      postType: "product",
      title: "Bright Paints Vacancy Announcement",
      priceETB: null,
      images: ["https://cdn.hulutera.com/brightpaints.webp"],
    });
    const eventLeak = makeItem({
      id: "leak-2",
      channel: "eventsethiopia",
      postType: "product",
      title: "Weekend Event Poster",
      images: ["https://cdn.hulutera.com/event.webp"],
    });
    const realShoes = makeItem({
      id: "shop-ok-1",
      channel: "geze205",
      postType: "product",
      category: "shoes",
      title: "Nike Air Force 1 White",
      priceETB: 4500,
    });
    const realFurniture = makeItem({
      id: "shop-ok-2",
      channel: "artisticfurniture13",
      postType: "product",
      category: "furniture",
      title: "Modern L-Shape Sofa",
      priceETB: 68000,
    });

    expect(isNonShoppingItem(jobLeak)).toBe(true);
    expect(isNonShoppingItem(eventLeak)).toBe(true);
    expect(isNonShoppingItem(realShoes)).toBe(false);
    expect(isNonShoppingItem(realFurniture)).toBe(false);

    const feed = rankPersonalizedFeed(
      [jobLeak, eventLeak, realShoes, realFurniture],
      {},
      "for_you",
      6
    );
    const ids = feed.map((entry) => entry.item.id);
    expect(ids).toContain("shop-ok-1");
    expect(ids).toContain("shop-ok-2");
    expect(ids).not.toContain("leak-1");
    expect(ids).not.toContain("leak-2");
  });

  it("masks IPv4 and IPv6 addresses cleanly for privacy-safe admin audit logs (Mission 12)", () => {
    expect(maskAuditIp("196.188.45.212")).toBe("196.188.45.xxx");
    expect(maskAuditIp("196.188.45.212, 10.0.0.1")).toBe("196.188.45.xxx");
    expect(maskAuditIp("2001:db8:85a3:0:0:8a2e:370:7334")).toBe("2001:db8:85a3:xxxx");
    expect(maskAuditIp(null)).toBe("unknown");
    expect(maskAuditIp("not-an-ip")).toBe("unknown");
  });

  it("normalizes buyer search demand queries cleanly for the zero-result goldmine (Mission 22)", () => {
    expect(normalizeSearchDemandQuery("  iPhone   15 Pro  ")).toBe("iphone 15 pro");
    expect(normalizeSearchDemandQuery("ጫማ 42")).toBe("ጫማ 42");
    expect(normalizeSearchDemandQuery("a")).toBeNull();
    expect(normalizeSearchDemandQuery("https://evil.com/spam")).toBeNull();
  });

  it("matches Addis neighborhoods & Ethiopian cities to $0 OSM map spots and expands Oromoo/Tigrinya/Real Estate synonyms (Missions 31, 34-37)", () => {
    const boleCondo = makeItem({
      id: "map-1",
      postType: "real_estate",
      title: "2BR Apartment for rent in CMC Ayat",
      location: "CMC",
    });
    const spot = matchItemMapSpot(boleCondo);
    expect(spot?.slug).toBe("cmc");
    expect(buildOsmEmbedUrl(ETHIOPIA_MAP_SPOTS[0]!)).toContain("openstreetmap.org/export/embed.html");

    const deal = formatTelegramDealCaption(
      makeItem({ id: "utm-1", channel: "shop_z", messageId: 99, title: "iPhone 15", priceETB: 85000 }),
      "https://www.hulutera.com"
    );
    expect(deal.trackedUrl).toContain("utm_source=telegram");
    expect(deal.trackedUrl).toContain("utm_campaign=daily_deals");

    // Afaan Oromoo & Tigrinya + Real Estate search synonyms
    expect(expandTokens("kophee")[0]).toContain("shoes");
    expect(expandTokens("bilbila")[0]).toContain("phones");
    expect(expandTokens("konkolaataa")[0]).toContain("cars");
    expect(expandTokens("ኪራይ")[0]).toContain("rent");
  });

  it("supports Diaspora USD conversion, dHash photo deduplication, real Google aggregateRating, and East Africa config (Missions 36, 41, 43, 45)", () => {
    expect(convertFromETB(130_000, "USD")).toBeGreaterThan(0);
    expect(formatDiasporaUsdEstimate(5_000)).toBeNull();
    expect(formatDiasporaUsdEstimate(65_000)).toContain("USD");

    expect(dHashHammingDistance("0000000000000000", "0000000000000000")).toBe(0);
    expect(dHashHammingDistance("0000000000000000", "000000000000000f")).toBe(4);
    expect(dHashHammingDistance("invalid", "0000000000000000")).toBe(64);

    // Cross-broker dHash match connects same car photo across two different shops
    const brokerA = makeItem({
      id: "b-a",
      channel: "broker_one",
      category: "cars",
      title: "Clean White SUV",
      priceETB: 4_500_000,
      imageHash: "abcd1234abcd1234",
    });
    const brokerB = makeItem({
      id: "b-b",
      channel: "broker_two",
      category: "cars",
      title: "Urgent Sale Vehicle",
      priceETB: 4_200_000,
      imageHash: "abcd1234abcd1235", // 1-bit Hamming distance!
    });
    const photoMatches = findCrossShopMatches(brokerA, [brokerA, brokerB], 4);
    expect(photoMatches[0]?.channel).toBe("broker_two");
    expect(photoMatches[0]?.samePhotoMatch).toBe(true);

    // Real buyer reviews unlock compliant Google aggregateRating & review
    const ratedSchema = buildProductPageJsonLd(
      makeItem({ id: "r-1", priceETB: 55_000, images: ["https://cdn.hulutera.com/p.webp"] }),
      null,
      "https://www.hulutera.com",
      new Date("2027-01-01T00:00:00.000Z"),
      {
        ratingValue: 4.8,
        reviewCount: 12,
        recentReviews: [
          {
            authorName: "Dawit",
            rating: 5,
            comment: "Fast delivery in Bole",
            createdAt: "2027-01-01T10:00:00.000Z",
          },
        ],
      }
    ) as { "@graph": Array<Record<string, unknown>> };
    const prod = ratedSchema["@graph"].find((n) => n["@type"] === "Product") as Record<string, unknown>;
    expect((prod.aggregateRating as Record<string, unknown>).ratingValue).toBe(4.8);
    expect((prod.aggregateRating as Record<string, unknown>).reviewCount).toBe(12);

    // East Africa config has Ethiopia active by default
    expect(EAST_AFRICA_MARKETS.ET.active).toBe(true);
    expect(getActiveMarkets().map((m) => m.code)).toEqual(["ET"]);
  });

  it("flags suspiciously low flagship phone prices (32,000 ETB S23 Ultra), filters job channels from shops, verifies Admin 2FA OTP & Telebirr receipts (Pre-Launch Audit)", () => {
    // 1. Flagship price sanity guard: 32,000 ETB Samsung S23 Ultra 512GB must NEVER be a 'great_deal'
    const s23Low = makeItem({
      id: "s23-low",
      channel: "electronicsmarket111",
      title: "Samsung Galaxy S23 Ultra 512GB",
      category: "phones",
      brand: "Samsung",
      condition: "used",
      priceETB: 32_000,
    });
    const s23Pool = [
      s23Low,
      makeItem({ id: "s23-1", channel: "shop1", title: "Samsung Galaxy S23 Ultra 512GB", category: "phones", brand: "Samsung", condition: "used", priceETB: 105_000 }),
      makeItem({ id: "s23-2", channel: "shop2", title: "Samsung Galaxy S23 Ultra 512GB", category: "phones", brand: "Samsung", condition: "used", priceETB: 112_000 }),
      makeItem({ id: "s23-3", channel: "shop3", title: "Samsung Galaxy S23 Ultra 512GB", category: "phones", brand: "Samsung", condition: "used", priceETB: 118_000 }),
      makeItem({ id: "s23-budget", channel: "shop4", title: "Samsung Galaxy A14 64GB", category: "phones", brand: "Samsung", condition: "used", priceETB: 14_000 }),
    ];
    const meter = computeFairPriceMeter(s23Low, s23Pool);
    expect(meter?.verdict).toBe("suspicious_low");
    expect(meter?.verdict).not.toBe("great_deal");

    // Even with zero peer comparables, flagship floor catches 32,000 ETB S23 Ultra
    const soloMeter = computeFairPriceMeter(s23Low, [s23Low]);
    expect(soloMeter?.verdict).toBe("suspicious_low");

    // 2. Job/event/scholarship channels stay strictly out of shopping Shop directories
    const rawShops: ShopSummary[] = [
      { channel: "bkcomputers", name: "BK Computers", totalCount: 40, availableCount: 38, featured: false, verified: true, categories: ["electronics"], lastActiveAt: null, avgPriceETB: 85_000 },
      { channel: "effoyjobs", name: "Effoy Jobs", totalCount: 30, availableCount: 30, featured: false, verified: false, categories: ["other"], lastActiveAt: null, avgPriceETB: null },
      { channel: "hahujobs", name: "Hahu Jobs", totalCount: 25, availableCount: 25, featured: false, verified: false, categories: ["other"], lastActiveAt: null, avgPriceETB: null },
      { channel: "eventsethiopia", name: "Events Ethiopia", totalCount: 18, availableCount: 18, featured: false, verified: false, categories: ["other"], lastActiveAt: null, avgPriceETB: null },
      { channel: "ethioscholarships", name: "Ethio Scholarships", totalCount: 12, availableCount: 12, featured: false, verified: false, categories: ["other"], lastActiveAt: null, avgPriceETB: null },
      { channel: "geze205", name: "Geze Shoes", totalCount: 22, availableCount: 20, featured: false, verified: false, categories: ["shoes"], lastActiveAt: null, avgPriceETB: 4_500 },
    ];
    const shoppingOnly = filterShoppingShops(rawShops);
    expect(shoppingOnly.map((s) => s.channel)).toEqual(["bkcomputers", "geze205"]);

    // 3. Admin 2FA HMAC OTP challenge/verification (valid, wrong code, expired)
    const prevAdminPw = process.env.ADMIN_PASSWORD;
    process.env.ADMIN_PASSWORD = "TestAdminStrongPassword99!";
    try {
      const t0 = 1_760_000_000_000;
      const challenge = createAdminOtpChallenge(t0);
      expect(challenge).not.toBeNull();
      expect(challenge?.otp).toMatch(/^\d{6}$/);
      expect(verifyAdminOtpChallenge(challenge!.challengeToken, challenge!.otp, t0 + 30_000)).toBe(true);
      expect(verifyAdminOtpChallenge(challenge!.challengeToken, "000000", t0 + 30_000)).toBe(false);
      expect(verifyAdminOtpChallenge(challenge!.challengeToken, challenge!.otp, t0 + 10 * 60_000)).toBe(false);
    } finally {
      if (prevAdminPw === undefined) delete process.env.ADMIN_PASSWORD;
      else process.env.ADMIN_PASSWORD = prevAdminPw;
    }

    // 4. Telebirr OCR code normalizer, plausibility guard, and official Ethio Telecom HTML parser
    expect(normalizeTelebirrCode("0J48KLM912")).toBe("DJ48KLM912");
    expect(normalizeTelebirrCode("D187654321")).toBe("DI87654321");
    expect(isPlausibleTelebirrCode("DJ48KLM912")).toBe(true);
    expect(isPlausibleTelebirrCode("DJ12345678")).toBe(false);
    expect(isPlausibleTelebirrCode("FT2612345678")).toBe(false);
    expect(cleanPaymentReference("Txn: FT26012ABCDE QR Code")).toBe("FT26012ABCDE");
    expect(cleanPaymentReference("Ref: 0K92MN4411")).toBe("DK92MN4411");

    const sampleTelebirrHtml = `
      <html><body>
        <table>
          <tr><td>Transaction Status</td><td>Completed</td></tr>
          <tr><td>Credited Party name</td><td>Biruh Hulutera Gebeya</td></tr>
          <tr><td>Credited party account no</td><td>2519****1432</td></tr>
          <tr><td>Settled Amount</td><td>1,500.00 Birr</td></tr>
        </table>
      </body></html>
    `;
    const parsedReceipt = parseTelebirrReceiptHtml(sampleTelebirrHtml, "DK92MN4411");
    expect(parsedReceipt?.completed).toBe(true);
    expect(parsedReceipt?.recipientName).toBe("Biruh Hulutera Gebeya");
    expect(parsedReceipt?.recipientAccount).toBe("2519****1432");
    expect(parsedReceipt?.amountETB).toBe(1500);
  });
});
