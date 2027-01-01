import {
  normalizeAddisLocation,
  normalizePhoneET,
  sanitizePriceETB,
  type Category,
  type Condition,
  type ListingStatus,
  type PostType,
} from "./normalize";

export interface FastExtractedListing {
  isProduct: true;
  postType: PostType;
  title: string;
  category: Category;
  subCategory: string | null;
  size: string | null;
  brand: string | null;
  color: string | null;
  condition: Condition;
  priceETB: number | null;
  phone: string | null;
  location: string | null;
  organization: string | null;
  deadline: string | null;
  employmentType: string | null;
  applyUrl: string | null;
  status: ListingStatus;
}

export type FastExtractResult =
  | { matched: true; listing: FastExtractedListing }
  | { matched: false; reason: string };

const SOLD_REGEX = /sold\s*out|\bsold\b|ተሽጧል|ተሸጧል|\bclosed\b|\bexpired\b/i;

/**
 * Mission 34: Extracts bedroom count (Studio, 1BR..4BR+) and Rent vs Sale mode
 * from Ethiopian Real Estate Telegram posts.
 */
export function extractRealEstateMeta(text: string): {
  bedrooms: string | null;
  dealMode: "For Rent" | "For Sale" | null;
} {
  let bedrooms: string | null = null;
  if (/\bstudio\b|ስቱዲዮ/i.test(text)) {
    bedrooms = "Studio";
  } else {
    const brMatch = text.match(/\b([1-6])\s*(?:br\b|bed(?:room)?s?\b|መኝታ)/i);
    if (brMatch?.[1]) {
      const n = Number.parseInt(brMatch[1], 10);
      bedrooms = n >= 4 ? "4+ Bed" : `${n} Bed`;
    }
  }

  let dealMode: "For Rent" | "For Sale" | null = null;
  if (/\b(?:for\s*rent|rental|renting|per\s*month|monthly|\/month)\b|የሚከራይ|ኪራይ/i.test(text)) {
    dealMode = "For Rent";
  } else if (/\b(?:for\s*sale|selling|buy|title\s*deed|carta|ካርታ)\b|የሚሸጥ|ሽያጭ/i.test(text)) {
    dealMode = "For Sale";
  }

  return { bedrooms, dealMode };
}

const KNOWN_BRANDS: Array<{ name: string; pattern: RegExp }> = [
  { name: "Apple", pattern: /\b(?:iphone|ipad|macbook|airpods|apple\s*watch)\b/i },
  { name: "Samsung", pattern: /\b(?:samsung|galaxy)\b/i },
  { name: "Xiaomi", pattern: /\b(?:xiaomi|redmi|poco)\b/i },
  { name: "Tecno", pattern: /\btecno\b/i },
  { name: "Infinix", pattern: /\binfinix\b/i },
  { name: "Google", pattern: /\bpixel\s*\d/i },
  { name: "HP", pattern: /\b(?:hp\s+(?:elitebook|probook|pavilion|envy|spectre|omen|victus|laptop))\b/i },
  { name: "Dell", pattern: /\b(?:dell\s+(?:xps|latitude|inspiron|precision|vostro))\b/i },
  { name: "Lenovo", pattern: /\b(?:lenovo|thinkpad|ideapad|legion)\b/i },
  { name: "Asus", pattern: /\b(?:asus|zenbook|vivobook|rog)\b/i },
  { name: "Sony", pattern: /\b(?:sony|playstation|ps4|ps5)\b/i },
  { name: "Nike", pattern: /\b(?:nike|air\s*force|air\s*max|jordan|dunk)\b/i },
  { name: "Adidas", pattern: /\b(?:adidas|yeezy|campus|samba|gazelle)\b/i },
  { name: "Puma", pattern: /\bpuma\b/i },
  { name: "New Balance", pattern: /\bnew\s*balance\b/i },
  { name: "Zara", pattern: /\bzara\b/i },
  { name: "Gucci", pattern: /\bgucci\b/i },
  { name: "Levi's", pattern: /\blevi'?s\b/i },
  { name: "Toyota", pattern: /\b(?:toyota|vitz|corolla|yaris|rav4|hilux|land\s*cruiser|bz4x)\b/i },
  { name: "Suzuki", pattern: /\b(?:suzuki|dzire|swift|alto|ertiga|vitara)\b/i },
  { name: "Hyundai", pattern: /\b(?:hyundai|tucson|elantra|i10|accent)\b/i },
  { name: "BYD", pattern: /\b(?:byd|seagull|yuan|dolphin|song)\b/i },
  { name: "Volkswagen", pattern: /\b(?:volkswagen|vw\s*id\.?\d)\b/i },
];

const CATEGORY_RULES: Array<{
  category: Category;
  subCategory: string;
  pattern: RegExp;
}> = [
  { category: "phones", subCategory: "smartphone", pattern: /\b(?:iphone|galaxy\s*[sazm]|redmi|tecno|infinix|pixel\s*\d|smartphone)\b/i },
  { category: "electronics", subCategory: "laptop", pattern: /\b(?:macbook|laptop|elitebook|probook|thinkpad|ideapad|dell\s*xps|latitude|asus\s*rog|core\s*i[3579]|ryzen\s*[3579])\b/i },
  { category: "electronics", subCategory: "audio", pattern: /\b(?:airpods|headphone|earbuds|jbl|speaker|smart\s*tv|playstation|ps5|ps4)\b/i },
  { category: "cars", subCategory: "vehicle", pattern: /\b(?:toyota|vitz|corolla|suzuki|dzire|hyundai|byd|volkswagen|tucson|rav4|hilux|automatic\s*gear|mileage|መኪና)\b/i },
  { category: "furniture", subCategory: "sofa", pattern: /\b(?:sofa|sectional|couch|sofa\s*cover|ሶፋ)\b/i },
  { category: "furniture", subCategory: "furniture", pattern: /\b(?:wardrobe|dining\s*table|coffee\s*table|dressing\s*table|mattress|bed\s*frame|አልጋ)\b/i },
  { category: "cosmetics", subCategory: "perfume", pattern: /\b(?:perfume|eau\s*de\s*parfum|edp|cologne|body\s*mist|ሽቶ)\b/i },
  { category: "cosmetics", subCategory: "skincare", pattern: /\b(?:serum|sunscreen|cleanser|moisturizer|foundation|lipstick|makeup|cosmetics|skincare)\b/i },
  { category: "shoes", subCategory: "sneakers", pattern: /\b(?:sneakers?|boots?|heels?|loafers?|sandals?|air\s*force|air\s*max|jordan|campus|samba|converse|vans|ጫማ)\b/i },
  { category: "fashion", subCategory: "jacket", pattern: /\b(?:jacket|bomber|hoodie|puffer|windbreaker|blazer|coat|cardigan|sweater|ጃኬት)\b/i },
  { category: "fashion", subCategory: "pants", pattern: /\b(?:jeans|cargo\s*pants|trousers?|chinos|shorts|wide[\s-]*leg\s*pants|ሱሪ)\b/i },
  { category: "fashion", subCategory: "dress", pattern: /\b(?:dress|gown|maxi\s*dress|midi\s*dress|skirt|ቀሚስ)\b/i },
  { category: "fashion", subCategory: "shirt", pattern: /\b(?:shirt|t-?shirt|polo|blouse|jersey|flannel|ሸሚዝ)\b/i },
  { category: "fashion", subCategory: "bag", pattern: /\b(?:backpack|handbag|tote\s*bag|crossbody|duffel|purse|ቦርሳ)\b/i },
  { category: "toys", subCategory: "toy", pattern: /\b(?:lego|action\s*figure|plush|rc\s*car|kids\s*toy|dollhouse)\b/i },
];

const SECTOR_RULES: Array<{
  postType: Exclude<PostType, "product">;
  subCategory: string;
  pattern: RegExp;
}> = [
  {
    postType: "job",
    subCategory: "vacancy",
    pattern: /\b(?:vacancy|we\s*are\s*hiring|now\s*hiring|job\s*title|position\s*:|job\s*opening|salary\s*:|full[\s-]*time|part[\s-]*time|remote\s+job|developer\s+needed|accountant\s+needed)\b|ክፍት\s*የስራ|የስራ\s*ማስታወቂያ/i,
  },
  {
    postType: "opportunity",
    subCategory: "opportunity",
    pattern: /\b(?:scholarship|fellowship|grant\s+opportunity|call\s+for\s+applications|internship\s+program|fully\s+funded|tender\s+notice|accelerator|hackathon)\b|ስኮላርሺፕ|ነጻ\s*ትምህርት|ጨረታ/i,
  },
  {
    postType: "real_estate",
    subCategory: "property",
    pattern: /\b(?:apartment\s+for\s+(?:rent|sale)|condominium|real\s*estate|bedrooms?\s+(?:apartment|house|villa|condo)|studio\s+for\s+rent|house\s+for\s+(?:rent|sale)|office\s+space|penthouse)\b|ቤት\s*ኪራይ|የሚከራይ\s*ቤት|የሚሸጥ\s*ቤት/i,
  },
  {
    postType: "fitness",
    subCategory: "fitness",
    pattern: /\b(?:gym\s+membership|fitness\s+(?:center|club|class|coach)|personal\s+trainer|yoga\s+class|pilates|crossfit|aerobics|zumba|bodybuilding|workout\s+program)\b|ጂም|ፊትነስ/i,
  },
  {
    postType: "event",
    subCategory: "event",
    pattern: /\b(?:concert|live\s+music|festival|tech\s+summit|networking\s+event|conference|expo|comedy\s+night|ticket\s*(?:price|:))\b|ኮንሰርት|ዝግጅት/i,
  },
  {
    postType: "education",
    subCategory: "course",
    pattern: /\b(?:bootcamp|training\s+program|certification\s+course|ielts|sat\s+prep|coding\s+class|registration\s+open|enroll\s+now|online\s+course)\b|ስልጠና|ኮርስ/i,
  },
  {
    postType: "service",
    subCategory: "service",
    pattern: /\b(?:photography\s+service|moving\s+service|cleaning\s+service|plumbing\s+service|car\s+rental|web\s+development\s+service|graphic\s+design\s+service|home\s+tutor|repair\s+service)\b|አገልግሎት/i,
  },
];

const COLORS = [
  "Black",
  "White",
  "Blue",
  "Navy",
  "Red",
  "Green",
  "Olive",
  "Grey",
  "Gray",
  "Beige",
  "Brown",
  "Pink",
  "Purple",
  "Yellow",
  "Orange",
  "Gold",
  "Silver",
  "Cream",
  "Burgundy",
  "Maroon",
];

export function extractExplicitPriceETB(caption: string): number | null {
  const withoutPhones = caption
    .replace(/(?:\+?251|0)[79]\d{8}/g, " ")
    .replace(/https?:\/\/\S+/gi, " ");

  const patterns = [
    /(?:price|salary|rent|fee|ticket|ዋጋ|ደመወዝ|ኪራይ)\s*[:/\-–—]?\s*(\d{1,3}(?:,\d{3})+|\d{3,8})/i,
    /(\d{1,3}(?:,\d{3})+|\d{3,8})\s*(?:birr|br\b|etb|ብር)/i,
  ];

  for (const pat of patterns) {
    const m = withoutPhones.match(pat);
    if (m?.[1]) {
      const parsed = Number.parseInt(m[1].replace(/,/g, ""), 10);
      const valid = sanitizePriceETB(parsed);
      if (valid !== null) return valid;
    }
  }
  return null;
}

function extractSizeOrSpec(caption: string): string | null {
  const bedrooms = caption.match(/\b(\d)\s*(?:bed(?:room)?s?|br\b)/i);
  if (bedrooms?.[1]) return `${bedrooms[1]} Bed`;

  const storage = caption.match(/\b(\d{2,4}\s*(?:GB|TB))\b/i);
  if (storage?.[1]) return storage[1].replace(/\s+/g, "").toUpperCase();

  const size = caption.match(
    /\bsize\s*[:/\-]?\s*([a-z0-9]+(?:[./\-][a-z0-9]+)?)\b/i
  );
  if (size?.[1]) {
    const val = size[1].trim();
    if (/^(xs|s|m|l|xl|xxl|xxxl|2xl|3xl)$/i.test(val)) return val.toUpperCase();
    return val;
  }
  return null;
}

function extractOrganization(caption: string): string | null {
  const match = caption.match(
    /(?:company|organization|employer|host|gym|school|institute)\s*[:/\-–—]\s*([^\n]{2,60})/i
  );
  if (!match?.[1]) return null;
  return match[1].replace(/https?:\/\/\S+/gi, "").trim().slice(0, 60) || null;
}

function extractDeadline(caption: string): string | null {
  const match = caption.match(
    /(?:deadline|closing\s*date|apply\s*before|event\s*date|date)\s*[:/\-–—]\s*([^\n]{3,40})/i
  );
  if (!match?.[1]) return null;
  return match[1].trim().slice(0, 40) || null;
}

function extractEmploymentOrMode(
  caption: string,
  postType: PostType
): string | null {
  if (postType === "real_estate") {
    if (/\bfor\s+rent\b|ኪራይ/i.test(caption)) return "For Rent";
    if (/\bfor\s+sale\b|የሚሸጥ/i.test(caption)) return "For Sale";
  }
  if (/\bremote\b/i.test(caption)) return "Remote";
  if (/\bhybrid\b/i.test(caption)) return "Hybrid";
  if (/\bfull[\s-]*time\b/i.test(caption)) return "Full-time";
  if (/\bpart[\s-]*time\b/i.test(caption)) return "Part-time";
  if (/\binternship\b/i.test(caption)) return "Internship";
  if (/\bcontract\b|\bfreelance\b/i.test(caption)) return "Contract";
  if (/\bfully\s+funded\b/i.test(caption)) return "Fully Funded";
  return null;
}

function extractApplyUrl(caption: string): string | null {
  const urls = caption.match(/https?:\/\/[^\s<>")]+/gi);
  if (!urls) return null;
  const nonTelegram = urls.find((u) => !/^https?:\/\/(?:www\.)?t\.me\//i.test(u));
  return nonTelegram ? nonTelegram.slice(0, 240) : null;
}

function extractCondition(caption: string): Condition {
  if (/\b(?:brand\s*new|sealed|new\s*in\s*box|with\s*tags)\b|አዲስ/i.test(caption)) {
    return "new";
  }
  if (/\b(?:bonda|thrift|vintage)\b|ቦንዳ/i.test(caption)) {
    return "thrift";
  }
  if (/\b(?:used|slightly\s*used|second\s*hand|dubai\s*used)\b/i.test(caption)) {
    return "used";
  }
  return "unknown";
}

function extractCleanTitle(caption: string, allowAmharic = false): string | null {
  const labeled = caption.match(
    /(?:job\s*title|position|role|title|vacancy)\s*[:/\-–—]\s*([^\n]{4,80})/i
  );
  if (labeled?.[1]) {
    const clean = labeled[1].replace(/[^\p{L}\p{N}\s'&./+\-]/gu, " ").replace(/\s+/g, " ").trim();
    if (clean.length >= 4) return clean.length > 68 ? `${clean.slice(0, 65).trim()}…` : clean;
  }

  const lines = caption
    .split("\n")
    .map((l) =>
      l
        .replace(/https?:\/\/\S+/gi, "")
        .replace(/@\w+/g, "")
        .replace(/(?:\+?251|0)[79]\d{8}/g, "")
        .replace(/[^\p{L}\p{N}\s'&./+\-]/gu, " ")
        .replace(/\s+/g, " ")
        .trim()
    )
    .filter(Boolean);

  for (const line of lines) {
    if (line.length < 6 || line.length > 90) continue;
    if (/^(?:price|size|sold|dm|contact|call|location|delivery|birr|etb|ዋጋ|company|deadline|salary)\b/i.test(line)) {
      continue;
    }
    if (/^\d[\d,\s.]*(?:birr|br|etb)?$/i.test(line)) continue;
    const englishWords = line.match(/[a-zA-Z]{2,}/g) ?? [];
    if (englishWords.length >= 2) {
      return line.length > 68 ? `${line.slice(0, 65).trim()}…` : line;
    }
    if (allowAmharic && /[\u1200-\u137f]{3,}/.test(line)) {
      return line.length > 68 ? `${line.slice(0, 65).trim()}…` : line;
    }
  }
  return null;
}

/**
 * Tier-1 deterministic extractor.
 * Handles structured non-product sectors (Jobs, Opportunities, Real Estate, Fitness,
 * Events, Education, Services) AND explicit shopping products with 0 Gemini tokens.
 * Minimalist captions automatically fall through to Tier-2 Multimodal Gemini Vision.
 */
export function tryFastExtract(caption: string): FastExtractResult {
  const priceETB = extractExplicitPriceETB(caption);
  const phoneMatch = caption.match(/(?:\+?251|0)[79]\d{8}/);

  // 1) Check multi-sector non-product verticals (Jobs, Opportunities, Real Estate, Fitness, etc.)
  for (const rule of SECTOR_RULES) {
    if (rule.pattern.test(caption)) {
      const title = extractCleanTitle(caption, true);
      if (!title) break;
      const isRealEstate = rule.postType === "real_estate";
      const realEstateMeta = isRealEstate ? extractRealEstateMeta(caption) : null;
      return {
        matched: true,
        listing: {
          isProduct: true,
          postType: rule.postType,
          title,
          category: isRealEstate ? "home" : "other",
          subCategory: rule.subCategory,
          size: realEstateMeta?.bedrooms ?? extractSizeOrSpec(caption),
          brand: null,
          color: null,
          condition: "unknown",
          priceETB,
          phone: normalizePhoneET(phoneMatch?.[0] ?? null),
          location: normalizeAddisLocation(null, caption),
          organization: extractOrganization(caption),
          deadline: extractDeadline(caption),
          employmentType:
            realEstateMeta?.dealMode ??
            extractEmploymentOrMode(caption, rule.postType),
          applyUrl: extractApplyUrl(caption),
          status: SOLD_REGEX.test(caption) ? "sold" : "available",
        },
      };
    }
  }

  // 2) Shopping / Product fast-path (requires explicit ETB price, clear category & English title)
  if (priceETB === null) {
    return { matched: false, reason: "no-explicit-price" };
  }

  let matchedCat: { category: Category; subCategory: string } | null = null;
  for (const rule of CATEGORY_RULES) {
    if (rule.pattern.test(caption)) {
      matchedCat = { category: rule.category, subCategory: rule.subCategory };
      break;
    }
  }
  if (!matchedCat) {
    return { matched: false, reason: "ambiguous-category" };
  }

  const title = extractCleanTitle(caption);
  if (!title) {
    return { matched: false, reason: "minimalist-caption" };
  }

  let brand: string | null = null;
  for (const b of KNOWN_BRANDS) {
    if (b.pattern.test(caption)) {
      brand = b.name;
      break;
    }
  }

  let color: string | null = null;
  for (const c of COLORS) {
    if (new RegExp(`\\b${c}\\b`, "i").test(caption)) {
      color = c === "Gray" ? "Grey" : c;
      break;
    }
  }

  return {
    matched: true,
    listing: {
      isProduct: true,
      postType: "product",
      title,
      category: matchedCat.category,
      subCategory: matchedCat.subCategory,
      size: extractSizeOrSpec(caption),
      brand,
      color,
      condition: extractCondition(caption),
      priceETB,
      phone: normalizePhoneET(phoneMatch?.[0] ?? null),
      location: normalizeAddisLocation(null, caption),
      organization: null,
      deadline: null,
      employmentType: null,
      applyUrl: null,
      status: SOLD_REGEX.test(caption) ? "sold" : "available",
    },
  };
}
