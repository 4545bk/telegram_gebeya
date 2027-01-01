import { generateGroundedText, type AiProviderId } from "./ai-router";
import { normalizeCityParam } from "./cities";
import type { CatalogItem, PostType } from "./listings";
import { parseSmartQuery, searchCatalog } from "./search";

export interface ConciergeIntent {
  sector: PostType | "all";
  mode: string | null;
  cleanedQuery: string;
  minPrice: number | null;
  maxPrice: number | null;
  location: string | null;
  size: string | null;
}

export interface ConciergeResult {
  intent: ConciergeIntent;
  summary: string;
  items: CatalogItem[];
  totalMatches: number;
  searchUrl: string;
  aiProvider?: AiProviderId | "deterministic";
  followUps?: string[];
  /** True when exact lexical matches were 0 and AI expanded into related live Ethiopian inventory */
  relatedFallback?: boolean;
}

const RELATED_FALLBACK_MAP: Array<{ pattern: RegExp; keywords: string[] }> = [
  {
    pattern: /\b(?:oil|oils|olive|argan|castor|coconut|engine\s*oil|essential)\b|ዘይት/i,
    keywords: ["hair", "serum", "perfume", "cream", "kitchen"],
  },
  {
    pattern: /\b(?:watch|watches|smartwatch|rolex|casio)\b|ሰዓት/i,
    keywords: ["watch", "apple", "samsung", "fashion", "jewelry"],
  },
  {
    pattern: /\b(?:gift|present|birthday|anniversary|mom|dad|wife|husband)\b|ስጦታ/i,
    keywords: ["perfume", "bag", "watch", "dress", "cream"],
  },
  {
    pattern: /\b(?:bag|bags|backpack|purse|handbag|suitcase|luggage)\b|ቦርሳ/i,
    keywords: ["bag", "leather", "fashion", "shoes"],
  },
  {
    pattern: /\b(?:chair|table|desk|bed|sofa|mattress|cabinet|shelf)\b|ወንበር|ጠረጴዛ|አልጋ/i,
    keywords: ["sofa", "furniture", "home", "decor"],
  },
  {
    pattern: /\b(?:charger|cable|powerbank|adapter|earphone|earbud|headphone)\b|ቻርጀር/i,
    keywords: ["airpods", "phone", "samsung", "iphone", "speaker"],
  },
  {
    pattern: /\b(?:skin|lotion|soap|shampoo|conditioner|makeup|lipstick|sunscreen)\b|ሳሙና|ክሬም/i,
    keywords: ["cream", "serum", "perfume", "hair", "beauty"],
  },
  {
    pattern: /\b(?:gym|workout|protein|dumbbell|sport|football|jersey)\b|ስፖርት/i,
    keywords: ["sneakers", "hoodie", "shoes", "fitness"],
  },
];

async function expandRelatedKeywords(prompt: string): Promise<string[]> {
  const keywords: string[] = [];
  for (const entry of RELATED_FALLBACK_MAP) {
    if (entry.pattern.test(prompt)) {
      keywords.push(...entry.keywords);
    }
  }

  if (keywords.length === 0) {
    const aiKeywords = await generateGroundedText({
      systemPrompt:
        "You help an Ethiopian online marketplace find related products when an exact search returns zero items. Reply ONLY with 3 to 5 single English marketplace keywords separated by commas (from phones, laptops, fashion, shoes, cars, furniture, kitchen, perfume, hair, cream, beauty, electronics, home). No sentences or extra text.",
      userPrompt: `User searched: "${prompt.trim()}"`,
      maxTokens: 32,
      temperature: 0.2,
      timeoutMs: 2500,
    });
    if (aiKeywords?.text) {
      const parsed = aiKeywords.text
        .split(/[,\n/|]+/)
        .map((w) => w.replace(/[^a-zA-Z0-9\s-]/g, "").trim().toLowerCase())
        .filter((w) => w.length >= 2 && w.length <= 24);
      keywords.push(...parsed);
    }
  }

  return Array.from(new Set(keywords)).slice(0, 4);
}

const STOP_PHRASES = [
  /\b(?:find\s+me|show\s+me|i\s+want|i\s+need|looking\s+for|search\s+for|can\s+you\s+find|please|best|good|cheap|nice|clean|fresh|affordable|budget|quality|original|around|for\s+university|in\s+addis\s+ababa|in\s+ethiopia|ethiopian)\b/gi,
  /\b(?:a|an|the|some|any|for|me|my|with|that|is|are|or|and)\b/gi,
];

export function detectConciergeIntent(rawPrompt: string): ConciergeIntent {
  const prompt = rawPrompt.trim();
  const smart = parseSmartQuery(prompt);

  let sector: PostType | "all" = "all";
  if (/\b(?:jobs?|vacanc(?:y|ies)|hiring|career|developer|accountant|engineer|work)\b|ስራ|ክፍት/i.test(prompt)) {
    sector = "job";
  } else if (/\b(?:scholarships?|fellowships?|grants?|internships?|opportunit(?:y|ies))\b|ስኮላርሺፕ/i.test(prompt)) {
    sector = "opportunity";
  } else if (/\b(?:apartments?|condos?|condominium|villas?|houses?|rent|real\s*estate|bedrooms?)\b|ቤት|ኪራይ/i.test(prompt)) {
    sector = "real_estate";
  } else if (/\b(?:gym|fitness|workout|yoga|trainer)\b|ጂም|ፊትነስ/i.test(prompt)) {
    sector = "fitness";
  } else if (/\b(?:events?|concerts?|festivals?|workshops?|summits?|tickets?)\b|ዝግጅት/i.test(prompt)) {
    sector = "event";
  } else if (/\b(?:courses?|bootcamps?|training|ielts)\b|ኮርስ|ስልጠና/i.test(prompt)) {
    sector = "education";
  }

  let mode: string | null = null;
  if (/\bremote\b/i.test(prompt)) mode = "Remote";
  else if (/\bfull[\s-]*time\b/i.test(prompt)) mode = "Full-time";
  else if (/\bfully\s+funded\b/i.test(prompt)) mode = "Fully Funded";
  else if (/\binternship\b/i.test(prompt)) mode = "Internship";
  else if (/\bfor\s+rent\b|ኪራይ/i.test(prompt)) mode = "For Rent";
  else if (/\bfor\s+sale\b/i.test(prompt)) mode = "For Sale";

  let cleaned = smart.cleanedQuery;
  for (const pat of STOP_PHRASES) {
    cleaned = cleaned.replace(pat, " ");
  }
  // Remove generic sector nouns if we already locked the sector filter, so broad queries like "remote jobs" match every job!
  if (sector === "job") {
    cleaned = cleaned.replace(/\b(?:jobs?|vacanc(?:y|ies)|hiring|remote|full[\s-]*time|part[\s-]*time)\b|ስራ/gi, " ");
  } else if (sector === "opportunity") {
    cleaned = cleaned.replace(/\b(?:scholarships?|opportunit(?:y|ies)|fully\s+funded)\b|ስኮላርሺፕ/gi, " ");
  } else if (sector === "real_estate") {
    cleaned = cleaned.replace(/\b(?:real\s*estate|for\s+rent|for\s+sale)\b/gi, " ");
  } else if (sector === "event") {
    cleaned = cleaned.replace(/\b(?:events?)\b|ዝግጅት/gi, " ");
  }

  cleaned = cleaned.replace(/\s+/g, " ").trim();

  return {
    sector,
    mode,
    cleanedQuery: cleaned,
    minPrice: smart.extractedMinPrice,
    maxPrice: smart.extractedMaxPrice,
    location: smart.extractedLocation,
    size: smart.extractedSize,
  };
}

export function buildConciergeFollowUps(
  intent: ConciergeIntent,
  items: CatalogItem[],
  locale: "en" | "am"
): string[] {
  const chips: string[] = [];
  const priced = items
    .map((i) => i.priceETB)
    .filter((p): p is number => typeof p === "number" && p > 0)
    .sort((a, b) => a - b);

  const baseTopic = intent.cleanedQuery || (items[0]?.category ?? "deals");

  if (priced.length >= 2 && intent.maxPrice === null) {
    const mid = priced[Math.floor(priced.length / 2)]!;
    const rounded = Math.max(500, Math.round(mid / 500) * 500);
    chips.push(
      locale === "am"
        ? `${baseTopic} ከ${rounded.toLocaleString("en-US")} ብር በታች`
        : `${baseTopic} under ${rounded.toLocaleString("en-US")} ETB`
    );
  }
  if (!intent.location) {
    chips.push(
      locale === "am" ? `${baseTopic} ቦሌ` : `${baseTopic} in Bole`
    );
  }
  if (intent.sector === "all") {
    chips.push(
      locale === "am" ? "የዛሬ ምርጥ ቅናሾች" : "Best deals under 5,000 ETB"
    );
  }

  return chips.slice(0, 3);
}

export async function runGebeyaConcierge(
  prompt: string,
  locale: "en" | "am" = "en",
  preferredCity?: string | null
): Promise<ConciergeResult> {
  const intent = detectConciergeIntent(prompt);
  const resolvedCity = normalizeCityParam(preferredCity);

  let search = await searchCatalog({
    q: intent.cleanedQuery || undefined,
    sector: intent.sector,
    mode: intent.mode ?? undefined,
    location: intent.location ?? undefined,
    city: resolvedCity ?? undefined,
    size: intent.size ?? undefined,
    minPrice: intent.minPrice ?? undefined,
    maxPrice: intent.maxPrice ?? undefined,
    availableOnly: true,
    sort: intent.cleanedQuery ? "relevance" : "newest",
    limit: 6,
  });

  // Relax mode/location if zero strict hits so user still gets helpful nearby picks
  if (search.total === 0 && (intent.mode || intent.location)) {
    search = await searchCatalog({
      q: intent.cleanedQuery || undefined,
      sector: intent.sector,
      city: resolvedCity ?? undefined,
      minPrice: intent.minPrice ?? undefined,
      maxPrice: intent.maxPrice ?? undefined,
      availableOnly: true,
      sort: intent.cleanedQuery ? "relevance" : "newest",
      limit: 6,
    });
  }

  // Smart AI zero-result expansion: if exact query (e.g. "oil") has 0 hits, search related live inventory
  let relatedFallback = false;
  let expandedTerms: string[] = [];
  if (search.total === 0 && intent.cleanedQuery.length >= 2) {
    expandedTerms = await expandRelatedKeywords(prompt);
    if (expandedTerms.length > 0) {
      const relatedRuns = await Promise.all(
        expandedTerms.map((term) =>
          searchCatalog({
            q: term,
            city: resolvedCity ?? undefined,
            minPrice: intent.minPrice ?? undefined,
            maxPrice: intent.maxPrice ?? undefined,
            availableOnly: true,
            sort: "relevance",
            limit: 3,
          })
        )
      );
      const merged: CatalogItem[] = [];
      const seen = new Set<string>();
      for (const run of relatedRuns) {
        for (const item of run.items) {
          if (!seen.has(item.id) && merged.length < 6) {
            seen.add(item.id);
            merged.push(item);
          }
        }
      }
      if (merged.length > 0) {
        relatedFallback = true;
        search = {
          ...search,
          items: merged,
          total: merged.length,
        };
      }
    }
  }

  const sp = new URLSearchParams();
  if (intent.cleanedQuery) sp.set("q", intent.cleanedQuery);
  if (intent.sector !== "all") sp.set("sector", intent.sector);
  if (intent.mode) sp.set("mode", intent.mode);
  if (intent.location) sp.set("location", intent.location);
  if (resolvedCity) sp.set("city", resolvedCity);
  if (intent.minPrice !== null) sp.set("minPrice", String(intent.minPrice));
  if (intent.maxPrice !== null) sp.set("maxPrice", String(intent.maxPrice));
  sp.set("available", "1");

  const searchUrl = `/${sp.toString() ? `?${sp.toString()}` : ""}`;

  const priced = search.items
    .map((i) => i.priceETB)
    .filter((p): p is number => typeof p === "number");
  const minP = priced.length > 0 ? Math.min(...priced) : null;
  const maxP = priced.length > 0 ? Math.max(...priced) : null;

  let summary: string;
  if (search.total === 0) {
    summary =
      locale === "am"
        ? `ለ"${prompt.trim()}" አሁን የተመዘገበ እቃ አልተገኘም። ሲመጣ በቴሌግራም እንዲነገርዎ ከታች ማንቂያ ያዘጋጁ ወይም ሌላ ቃል ይሞክሩ።`
        : `No exact listing for "${prompt.trim()}" is indexed right now. Set a free Telegram alert below so we notify you the moment one drops, or try another keyword.`;
  } else if (relatedFallback) {
    const topPick = search.items[0];
    summary =
      locale === "am"
        ? `ለ"${prompt.trim()}" ቀጥተኛ እቃ ገና አልተመዘገበም፤ ነገር ግን ተቀራራቢ ${search.items.length} እቃዎችን አግኝቻለሁ (ለምሳሌ "${topPick?.title}" ከ@${topPick?.channel})።`
        : `No exact "${prompt.trim()}" listing is indexed yet, so HuluTera AI found ${search.items.length} closest related live picks (like "${topPick?.title}" from @${topPick?.channel}).`;
  } else {
    const priceBit =
      minP !== null && maxP !== null
        ? minP === maxP
          ? ` around ${minP.toLocaleString("en-US")} ETB`
          : ` ranging from ${minP.toLocaleString("en-US")} to ${maxP.toLocaleString("en-US")} ETB`
        : "";
    const topPick = search.items[0];
    summary =
      locale === "am"
        ? `${search.total} ንቁ ውጤቶችን ከኢትዮጵያ ቴሌግራም ቻናሎች አግኝቻለሁ${priceBit}። ቀዳሚው ምርጫ፦ "${topPick?.title}" (@${topPick?.channel})።`
        : `Found ${search.total} live match${search.total === 1 ? "" : "es"} across Ethiopian Telegram channels${priceBit}. Top pick: "${topPick?.title}" from @${topPick?.channel}.`;
  }

  let aiProvider: AiProviderId | "deterministic" = "deterministic";

  // Grounded soulful advisor response via Multi-Provider AI Router (Groq -> Gemini -> Cloudflare)
  if (search.items.length > 0) {
    const hasEthiopic = /[\u1200-\u137F]/.test(prompt);
    const replyLang = locale === "am" || hasEthiopic ? "Amharic" : "English";
    const inventoryBrief = search.items
      .slice(0, 5)
      .map((item, idx) => {
        const pText =
          item.priceETB !== null
            ? `${item.priceETB.toLocaleString("en-US")} ETB`
            : "Price on request";
        const extras = [
          item.location,
          item.size,
          item.condition !== "unknown" ? item.condition : null,
          item.dealPercentBelowMedian
            ? `${item.dealPercentBelowMedian}% below market`
            : null,
        ]
          .filter(Boolean)
          .join(", ");
        return `${idx + 1}. "${item.title}" — ${pText} from @${item.channel}${extras ? ` (${extras})` : ""}`;
      })
      .join("\n");

    const aiReply = await generateGroundedText({
      systemPrompt: [
        `You are HuluTera AI (ሁሉ ተራ), a warm, sharp Ethiopian shopping advisor helping buyers compare real Telegram shop listings.`,
        `Respond in ${replyLang} in 2–3 concise sentences (max 55 words, plain text, no markdown bullets).`,
        relatedFallback
          ? `Be honest that no exact "${prompt.trim()}" post is indexed yet, and highlight the closest related items from LIVE INVENTORY below.`
          : ``,
        `STRICT INTEGRITY RULE: Only cite titles, @shops, and ETB prices that appear verbatim in the LIVE INVENTORY below. Never invent prices or items.`,
      ]
        .filter(Boolean)
        .join(" "),
      userPrompt: [
        `Shopper asked: "${prompt.trim()}"`,
        resolvedCity ? `Shopper city: ${resolvedCity}` : "",
        relatedFallback ? `Related keywords searched: ${expandedTerms.join(", ")}` : "",
        `Total live matches: ${search.total}`,
        `LIVE INVENTORY:\n${inventoryBrief}`,
      ]
        .filter(Boolean)
        .join("\n"),
      maxTokens: 160,
      temperature: 0.35,
      timeoutMs: 4200,
    });

    if (aiReply?.text) {
      summary = aiReply.text;
      aiProvider = aiReply.provider;
    }
  }

  const followUps =
    relatedFallback && expandedTerms.length > 0
      ? expandedTerms.slice(0, 3)
      : buildConciergeFollowUps(intent, search.items, locale);

  return {
    intent,
    summary,
    items: search.items,
    totalMatches: search.total,
    searchUrl,
    aiProvider,
    followUps,
    relatedFallback,
  };
}
