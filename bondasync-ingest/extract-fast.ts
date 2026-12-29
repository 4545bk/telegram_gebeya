import {
  normalizeAddisLocation,
  normalizePhoneET,
  sanitizePriceETB,
  type Category,
  type Condition,
  type ListingStatus,
} from "./normalize";

export interface FastExtractedListing {
  isProduct: true;
  title: string;
  category: Category;
  subCategory: string | null;
  size: string | null;
  brand: string | null;
  color: string | null;
  condition: Condition;
  priceETB: number;
  phone: string | null;
  location: string | null;
  status: ListingStatus;
}

export type FastExtractResult =
  | { matched: true; listing: FastExtractedListing }
  | { matched: false; reason: string };

const SOLD_REGEX = /sold\s*out|\bsold\b|ተሽጧል|ተሸጧል/i;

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
    /(?:price|ዋጋ)\s*[:/\-–—]?\s*(\d{1,3}(?:,\d{3})+|\d{3,8})/i,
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

function extractCleanTitle(caption: string): string | null {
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
    if (/^(?:price|size|sold|dm|contact|call|location|delivery|birr|etb|ዋጋ)\b/i.test(line)) {
      continue;
    }
    if (/^\d[\d,\s.]*(?:birr|br|etb)?$/i.test(line)) continue;
    // Must contain at least 2 words of Latin letters so English titles stay clean
    const englishWords = line.match(/[a-zA-Z]{2,}/g) ?? [];
    if (englishWords.length >= 2) {
      return line.length > 68 ? `${line.slice(0, 65).trim()}…` : line;
    }
  }
  return null;
}

/**
 * Tier-1 deterministic extractor. Only succeeds when caption explicitly contains
 * a clean multi-word English product title, an unambiguous non-other category,
 * and an explicit ETB price. Minimalist captions (e.g. "👑1800", "Size XL Price 1000")
 * automatically fall through to Tier-2 Multimodal Gemini Vision.
 */
export function tryFastExtract(caption: string): FastExtractResult {
  const priceETB = extractExplicitPriceETB(caption);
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

  const phoneMatch = caption.match(/(?:\+?251|0)[79]\d{8}/);

  return {
    matched: true,
    listing: {
      isProduct: true,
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
      status: SOLD_REGEX.test(caption) ? "sold" : "available",
    },
  };
}
