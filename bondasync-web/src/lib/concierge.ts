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
        ? `ለ"${prompt.trim()}" አሁን የተመዘገበ ተዛማጅ አልተገኘም። ሌላ ቃል ይሞክሩ ወይም ዋጋውን ያስፋፉ።`
        : `No live matches found for "${prompt.trim()}" right now. Try broadening your budget or switching keywords.`;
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
        `STRICT INTEGRITY RULE: Only cite titles, @shops, and ETB prices that appear verbatim in the LIVE INVENTORY below. Never invent prices or items.`,
      ].join(" "),
      userPrompt: [
        `Shopper asked: "${prompt.trim()}"`,
        resolvedCity ? `Shopper city: ${resolvedCity}` : "",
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

  return {
    intent,
    summary,
    items: search.items,
    totalMatches: search.total,
    searchUrl,
    aiProvider,
    followUps: buildConciergeFollowUps(intent, search.items, locale),
  };
}
