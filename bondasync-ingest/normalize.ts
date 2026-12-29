export const POST_TYPES = [
  "product",
  "job",
  "opportunity",
  "real_estate",
  "fitness",
  "service",
  "event",
  "education",
] as const;

export type PostType = (typeof POST_TYPES)[number];

export function normalizePostType(raw: string | null | undefined): PostType {
  const val = (raw ?? "").trim().toLowerCase();
  if ((POST_TYPES as readonly string[]).includes(val)) {
    return val as PostType;
  }
  return "product";
}

export const CATEGORIES = [
  "phones",
  "electronics",
  "fashion",
  "shoes",
  "furniture",
  "cosmetics",
  "cars",
  "toys",
  "home",
  "other",
] as const;

export type Category = (typeof CATEGORIES)[number];
export type Condition = "new" | "used" | "thrift" | "unknown";
export type ListingStatus = "available" | "sold";

const LEGACY_FASHION_SUBS = new Set(["jacket", "pants", "shirt", "dress", "bag"]);

export function normalizeCategory(
  rawCategory: string | null | undefined,
  rawSubCategory?: string | null
): { category: Category; subCategory: string | null } {
  const cat = (rawCategory ?? "").trim().toLowerCase();
  const sub = rawSubCategory?.trim().toLowerCase() || null;

  if (LEGACY_FASHION_SUBS.has(cat)) {
    return { category: "fashion", subCategory: sub ?? cat };
  }
  if ((CATEGORIES as readonly string[]).includes(cat)) {
    return { category: cat as Category, subCategory: sub };
  }
  return { category: "other", subCategory: sub };
}

export function normalizePhoneET(raw: string | null | undefined): string | null {
  if (!raw) return null;
  const digits = raw.replace(/[^\d+]/g, "");
  const localMatch = digits.match(/(?:\+?251|0)?([79]\d{8})$/);
  if (localMatch?.[1]) {
    return `+251${localMatch[1]}`;
  }
  const digitsOnly = raw.replace(/\D/g, "");
  return digitsOnly.length >= 9 && digitsOnly.length <= 13 ? raw.trim() : null;
}

const ADDIS_LOCATIONS: Array<{ canonical: string; pattern: RegExp }> = [
  { canonical: "Bole Bulbula", pattern: /bole\s*bulbula|ቦሌ\s*ቡልቡላ/i },
  { canonical: "Bole", pattern: /\bbole\b|ቦሌ/i },
  { canonical: "Megenagna", pattern: /\bmegenagna\b|መገናኛ/i },
  { canonical: "Piassa", pattern: /\bpiassa\b|\bpiazza\b|ፒያሳ/i },
  { canonical: "Merkato", pattern: /\bmerkato\b|\bmercato\b|መርካቶ/i },
  { canonical: "22 (Hayahulet)", pattern: /\b22\b|hayahulet|ሀያ\s*ሁለት|22\s*mazoria/i },
  { canonical: "CMC", pattern: /\bcmc\b|ሲኤምሲ/i },
  { canonical: "Kazanchis", pattern: /kazanchis|kasanchis|ካዛንቺስ/i },
  { canonical: "Sarbet", pattern: /sarbet|ሳር\s*ቤት/i },
  { canonical: "Gerji", pattern: /gerji|ገርጂ/i },
  { canonical: "Jemo", pattern: /\bjemo\b|ጀሞ/i },
  { canonical: "Summit", pattern: /\bsummit\b|ሰሚት/i },
  { canonical: "Ayat", pattern: /\bayat\b|አያት/i },
  { canonical: "Lebu", pattern: /\blebu\b|ለቡ/i },
  { canonical: "Mexico", pattern: /\bmexico\b|ሜክሲኮ/i },
  { canonical: "Goro", pattern: /\bgoro\b|ጎሮ/i },
  { canonical: "Arat Kilo", pattern: /arat\s*kilo|4\s*kilo|አራት\s*ኪሎ/i },
  { canonical: "Stadium", pattern: /\bstadium\b|ስታዲየም/i },
  { canonical: "Addis Ababa", pattern: /addis\s*ababa|አዲስ\s*አበባ/i },
];

export function normalizeAddisLocation(
  rawLocation: string | null | undefined,
  caption: string
): string | null {
  const combined = `${rawLocation ?? ""} ${caption}`;
  for (const loc of ADDIS_LOCATIONS) {
    if (loc.pattern.test(combined)) {
      return loc.canonical;
    }
  }
  const trimmed = rawLocation?.trim();
  return trimmed && trimmed.length <= 60 ? trimmed : null;
}

export function sanitizePriceETB(price: number | null | undefined): number | null {
  if (typeof price !== "number" || !Number.isFinite(price)) return null;
  const rounded = Math.round(price);
  // Reject phone numbers accidentally parsed as prices (e.g. 911223344 or 2519...)
  if (rounded < 50 || rounded > 50_000_000) return null;
  const str = String(rounded);
  if (/^(?:251)?[79]\d{8}$/.test(str)) return null;
  return rounded;
}
