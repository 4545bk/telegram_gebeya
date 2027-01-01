import { describe, expect, it } from "bun:test";
import {
  chunkItems,
  mergeWithIntegrityGuards,
  polishListingTitle,
  quantizeEmbedding,
  splitBatchEligiblePosts,
} from "./batch-ai";
import {
  classifyDiscoveredChannel,
  extractCandidateHandlesFromText,
  extractForwardedHandlesFromHtml,
  hasEthiopianMarketSignal,
  shouldAutoPromoteDiscoveredChannel,
} from "./discover";
import { extractExplicitPriceETB, tryFastExtract } from "./extract-fast";
import {
  classifyChannelTier,
  computeChannelShard,
  computeContentHash,
  extractBackgroundImageUrl,
  mergeAdjacentAlbums,
  normalizeHandle,
} from "./index";
import {
  normalizeAddisLocation,
  normalizeCategory,
  normalizePhoneET,
  sanitizePriceETB,
} from "./normalize";

describe("normalizeHandle", () => {
  it("strips @, https://t.me/, /s/, query strings, and lowercases", () => {
    expect(normalizeHandle("@BinaBonda")).toBe("binabonda");
    expect(normalizeHandle("https://t.me/s/GojoGebeya?before=123")).toBe("gojogebeya");
    expect(normalizeHandle("t.me/Addis_Thrifty/42")).toBe("addis_thrifty");
  });
});

describe("Ethiopian field normalizers", () => {
  it("normalizes 09/07/251 phone numbers to +251 format", () => {
    expect(normalizePhoneET("0911223344")).toBe("+251911223344");
    expect(normalizePhoneET("0712345678")).toBe("+251712345678");
    expect(normalizePhoneET("+251 911-22-33-44")).toBe("+251911223344");
    expect(normalizePhoneET("invalid")).toBeNull();
  });

  it("canonicalizes Addis Ababa English and Amharic neighborhoods", () => {
    expect(normalizeAddisLocation("bole medhanialem", "")).toBe("Bole");
    expect(normalizeAddisLocation(null, "Available around መገናኛ")).toBe("Megenagna");
    expect(normalizeAddisLocation(null, "Pick up at ፒያሳ")).toBe("Piassa");
  });

  it("maps legacy bonda categories into canonical 10-category taxonomy", () => {
    expect(normalizeCategory("jacket")).toEqual({
      category: "fashion",
      subCategory: "jacket",
    });
    expect(normalizeCategory("phones", "iphone")).toEqual({
      category: "phones",
      subCategory: "iphone",
    });
  });

  it("rejects phone numbers accidentally parsed as ETB prices", () => {
    expect(sanitizePriceETB(911223344)).toBeNull();
    expect(sanitizePriceETB(251911223344)).toBeNull();
    expect(sanitizePriceETB(45000)).toBe(45000);
    expect(sanitizePriceETB(10)).toBeNull();
  });
});

describe("Tier-1 deterministic fast-path extractor", () => {
  it("extracts rich structured phone captions without calling Gemini", () => {
    const caption = [
      "iPhone 13 Pro 256GB Graphite",
      "Brand new sealed box",
      "Price: 82,000 Birr",
      "Location: Bole",
      "Call 0911223344",
    ].join("\n");

    const extracted = tryFastExtract(caption);
    expect(extracted.matched).toBe(true);
    if (!extracted.matched) return;
    expect(extracted.listing.category).toBe("phones");
    expect(extracted.listing.priceETB).toBe(82000);
    expect(extracted.listing.size).toBe("256GB");
    expect(extracted.listing.condition).toBe("new");
    expect(extracted.listing.phone).toBe("+251911223344");
    expect(extracted.listing.location).toBe("Bole");
    expect(extracted.listing.status).toBe("available");
  });

  it("defers minimalist captions to multimodal Gemini Vision", () => {
    expect(tryFastExtract("👑1800").matched).toBe(false);
    expect(tryFastExtract("Size L\n1200 birr").matched).toBe(false);
  });

  it("detects explicit price edits and SOLD markers", () => {
    expect(extractExplicitPriceETB("Price: 3,500 Birr")).toBe(3500);
    expect(extractExplicitPriceETB("ዋጋ 12,000 ብር")).toBe(12000);
    const soldCaption = "Nike Air Force 1 Sneakers\nSize 42\nPrice 4500 ETB\nተሽጧል";
    const parsed = tryFastExtract(soldCaption);
    expect(parsed.matched).toBe(true);
    if (!parsed.matched) return;
    expect(parsed.listing.status).toBe("sold");
    expect(parsed.listing.category).toBe("shoes");
    expect(parsed.listing.postType).toBe("product");
  });

  it("classifies Ethiopian Jobs, Opportunities, Real Estate & Fitness without calling Gemini", () => {
    const job = tryFastExtract(
      [
        "Vacancy: Senior Frontend Engineer",
        "Company: Addis FinTech PLC",
        "Employment: Remote Full-time",
        "Salary: 65,000 Birr",
        "Deadline: Jan 20, 2027",
        "Location: Bole",
        "Apply: https://addisfintech.et/careers",
      ].join("\n")
    );
    expect(job.matched).toBe(true);
    if (job.matched) {
      expect(job.listing.postType).toBe("job");
      expect(job.listing.organization).toBe("Addis FinTech PLC");
      expect(job.listing.employmentType).toBe("Remote");
      expect(job.listing.priceETB).toBe(65000);
      expect(job.listing.deadline).toBe("Jan 20, 2027");
      expect(job.listing.applyUrl).toBe("https://addisfintech.et/careers");
    }

    const opp = tryFastExtract(
      "Fully Funded Mastercard Scholarship Program 2027\nDeadline: Feb 10, 2027\nApply at https://scholars.example.org"
    );
    expect(opp.matched).toBe(true);
    if (opp.matched) {
      expect(opp.listing.postType).toBe("opportunity");
      expect(opp.listing.employmentType).toBe("Fully Funded");
    }

    const apt = tryFastExtract(
      "2 Bedroom Modern Apartment for Rent in CMC\nPrice: 45,000 ETB\nCall 0911223344"
    );
    expect(apt.matched).toBe(true);
    if (apt.matched) {
      expect(apt.listing.postType).toBe("real_estate");
      expect(apt.listing.employmentType).toBe("For Rent");
      expect(apt.listing.size).toBe("2 Bed");
      expect(apt.listing.location).toBe("CMC");
    }
  });
});

describe("Album merging & HTML helpers", () => {
  it("extracts background-image URLs cleanly", () => {
    expect(
      extractBackgroundImageUrl("background-image:url('https://cdn4.telesco.pe/file/abc.jpg')")
    ).toBe("https://cdn4.telesco.pe/file/abc.jpg");
  });

  it("merges adjacent captionless album photos posted within 3 seconds", () => {
    const t = "2026-12-29T10:00:00.000Z";
    const posts = [
      {
        channel: "binabonda",
        messageId: 100,
        postUrl: "https://t.me/binabonda/100",
        rawCaption: "Nike Jacket Price 2500",
        contentHash: computeContentHash("Nike Jacket Price 2500", 1),
        postedAt: t,
        viewsRaw: "1.2K",
        photos: ["https://cdn.example/1.jpg"],
      },
      {
        channel: "binabonda",
        messageId: 101,
        postUrl: "https://t.me/binabonda/101",
        rawCaption: "",
        contentHash: computeContentHash("", 1),
        postedAt: "2026-12-29T10:00:01.000Z",
        viewsRaw: "1.2K",
        photos: ["https://cdn.example/2.jpg"],
      },
    ];

    const { posts: merged, mergedAlbumPhotos } = mergeAdjacentAlbums(posts);
    expect(merged.length).toBe(1);
    expect(mergedAlbumPhotos).toBe(1);
    expect(merged[0]?.photos).toEqual([
      "https://cdn.example/1.jpg",
      "https://cdn.example/2.jpg",
    ]);
  });
});

describe("Automated Ethiopian channel discovery", () => {
  it("extracts public t.me and @channel handles while filtering bots and system links", () => {
    const sample = [
      "Follow our main shop https://t.me/AddisPhonesET and partner @BoleLaptops",
      "Message @myhelper_bot or https://t.me/joinchat/abc or @admin",
    ].join("\n");
    const handles = extractCandidateHandlesFromText(sample);
    expect(handles).toContain("addisphoneset");
    expect(handles).toContain("bolelaptops");
    expect(handles).not.toContain("myhelper_bot");
    expect(handles).not.toContain("joinchat");
    expect(handles).not.toContain("admin");
  });

  it("classifies text-first job channels and rejects betting/scam channels (P53)", () => {
    const jobResult = classifyDiscoveredChannel({
      channel: "addisdevjobs",
      name: "Addis Tech Vacancies",
      bio: "Daily remote & Addis Ababa software engineering jobs",
      captions: [
        "Vacancy: Senior React Developer. Salary: 70,000 ETB. Full-time.",
        "Hiring: Backend Node.js Engineer. Apply now! Deadline Jan 20.",
        "Job opening: Product Designer in Bole. Competitive salary.",
      ],
      totalPosts: 3,
      photoPosts: 0,
    });
    expect(jobResult.accepted).toBe(true);
    expect(jobResult.sector).toBe("job");
    expect(jobResult.qualityScore).toBeGreaterThanOrEqual(60);

    const spamResult = classifyDiscoveredChannel({
      channel: "addis1xbettips",
      name: "1xbet Aviator Jackpot VIP",
      bio: "Guaranteed profit fixed match betting tips",
      captions: ["Join 1xbet now for 200% bonus", "Aviator jackpot signal"],
      totalPosts: 5,
      photoPosts: 5,
    });
    expect(spamResult.accepted).toBe(false);
    expect(spamResult.rejectedReason).toBe("spam_or_prohibited");
  });
});

describe("500K-channel tiering & sharding", () => {
  it("classifies channel syncTier into hot (<=36h), warm (<=10d), and cold (>10d)", () => {
    const now = Date.parse("2026-12-29T12:00:00.000Z");
    expect(classifyChannelTier("2026-12-29T06:00:00.000Z", now)).toBe("hot");
    expect(classifyChannelTier("2026-12-25T12:00:00.000Z", now)).toBe("warm");
    expect(classifyChannelTier("2026-11-01T12:00:00.000Z", now)).toBe("cold");
  });

  it("partitions channel handles deterministically across shards 1..N", () => {
    const s1 = computeChannelShard("hahujobs", 4);
    const s2 = computeChannelShard("@HaHuJobs", 4);
    expect(s1).toBe(s2);
    expect(s1).toBeGreaterThanOrEqual(1);
    expect(s1).toBeLessThanOrEqual(4);
  });

  it("normalizes Ethiopian regional cities alongside Addis Ababa neighborhoods", () => {
    expect(normalizeAddisLocation(null, "Fresh laptops available in Hawassa / ሀዋሳ")).toBe(
      "Hawassa"
    );
    expect(normalizeAddisLocation(null, "Delivery inside Harar / ሀረር")).toBe("Harar");
    expect(normalizeAddisLocation(null, "Adama / ናዝሬት electronics shop")).toBe("Adama");
    expect(normalizeAddisLocation(null, "ባህር ዳር mobile center")).toBe("Bahir Dar");
  });
});

describe("Phase 1: 10x Gemini Batching, Title Polish & Integrity Guards", () => {
  it("polishes messy car Key:Value and emoji-spam Telegram titles cleanly", () => {
    const bydCaption =
      "Bank 50%50 Make: BYD Model: e2 Generation: 1St Trim: Flying Year: 2025/3 Total price: 4,900,000 Birr";
    expect(polishListingTitle("Make BYD", bydCaption)).toBe("BYD e2 Flying 2025");

    expect(
      polishListingTitle(
        "🔥🔥 NEW ARRIVAL: iPhone 13 Pro 256GB 68,000 birr DM 0911223344",
        "iPhone 13 Pro 256GB 68,000 ETB",
        { brand: "Apple", category: "phones" }
      )
    ).toBe("Apple iPhone 13 Pro 256GB");
  });

  it("splits text-rich posts for 10x batching while keeping photo-only captions on Multimodal Vision", () => {
    const { batchText, visionOnly } = splitBatchEligiblePosts([
      {
        channel: "addisphones",
        messageId: 1,
        rawCaption:
          "Clean Samsung Galaxy S23 Ultra 256GB with box and original charger in Bole",
        photos: ["https://example.com/1.jpg"],
      },
      {
        channel: "bonda_shop",
        messageId: 2,
        rawCaption: "2500 birr inbox",
        photos: ["https://example.com/2.jpg"],
      },
    ]);
    expect(batchText.map((p) => p.messageId)).toEqual([1]);
    expect(visionOnly.map((p) => p.messageId)).toEqual([2]);
    expect(chunkItems([1, 2, 3, 4, 5], 2)).toEqual([[1, 2], [3, 4], [5]]);
  });

  it("enforces deterministic ETB price, phone, and SOLD integrity over AI hallucinations", () => {
    const guarded = mergeWithIntegrityGuards(
      {
        title: "🔥🔥 HOT DEAL Dell XPS 13",
        category: "electronics",
        priceETB: 911223344,
        phone: "invalid",
        status: "available",
      },
      "Dell XPS 13 Core i7 16GB RAM Price: 85,000 ETB in Hawassa Call 0911223344 SOLD OUT"
    );
    expect(guarded.priceETB).toBe(85000);
    expect(guarded.phone).toBe("+251911223344");
    expect(guarded.location).toBe("Hawassa");
    expect(guarded.status).toBe("sold");
    expect(guarded.title).toBe("Dell XPS 13");
    expect(quantizeEmbedding([3, 4, 0], 3)).toEqual([0.6, 0.8, 0]);
  });

  it("mines forwarded Telegram channels and applies strict Ethiopian quality gates before auto-promotion (Stage 1)", () => {
    const html = `
      <div class="tgme_widget_message">
        <a class="tgme_widget_message_forwarded_from_name" href="https://t.me/AddisFurnitureHub/42">Addis Furniture</a>
        <a class="tgme_widget_message_forwarded_from_name" href="https://t.me/helper_bot/1">Bot</a>
      </div>
    `;
    const forwarded = extractForwardedHandlesFromHtml(html);
    expect(forwarded).toEqual(["addisfurniturehub"]);

    expect(hasEthiopianMarketSignal("Sofa in Bole 45,000 ETB 0911223344")).toBe(true);
    expect(hasEthiopianMarketSignal("አዲስ ጫማ 3500 ብር")).toBe(true);
    expect(hasEthiopianMarketSignal("Random US newsletter without local context")).toBe(false);

    const strongShop = {
      channel: "addisfurniturehub",
      name: "Addis Furniture Hub",
      bio: "Sofas & beds in Bole",
      subscribersRaw: "4.2K",
      sector: "product" as const,
      qualityScore: 86,
      totalPosts: 14,
      photoPosts: 12,
      commercePosts: 12,
      commerceScore: 86,
      discoveredFrom: ["sofacoverss"],
      discoveredAt: "2027-01-01T00:00:00.000Z",
    };
    expect(
      shouldAutoPromoteDiscoveredChannel({ candidate: strongShop, ethiopianSignal: true })
    ).toBe(true);
    expect(
      shouldAutoPromoteDiscoveredChannel({ candidate: strongShop, ethiopianSignal: false })
    ).toBe(false);
    expect(
      shouldAutoPromoteDiscoveredChannel({
        candidate: { ...strongShop, qualityScore: 68 },
        ethiopianSignal: true,
      })
    ).toBe(false);
    expect(
      shouldAutoPromoteDiscoveredChannel({
        candidate: { ...strongShop, photoPosts: 3 },
        ethiopianSignal: true,
      })
    ).toBe(false);
  });
});
