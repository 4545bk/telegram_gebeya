import { GoogleGenAI } from "@google/genai";
import {
  normalizeAddisLocation,
  normalizeCategory,
  normalizePhoneET,
  normalizePostType,
  sanitizePriceETB,
  type Category,
  type Condition,
  type ListingStatus,
  type PostType,
} from "./normalize";

export interface BatchCandidatePost {
  channel: string;
  messageId: number;
  rawCaption: string;
  photos: string[];
}

export interface BatchExtractedListing {
  isProduct: boolean;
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

const SOLD_REGEX = /sold\s*out|\bsold\b|ተሽጧል|ተሸጧል|\bclosed\b|\bexpired\b/i;

const TITLE_NOISE_PREFIX_REGEX =
  /^(?:new\s*arrival|hot\s*deal|flash\s*sale|fresh\s*drop|just\s*arrived|available\s*now|for\s*sale|special\s*offer|limited\s*stock|best\s*price|urgent|bank\s*\d+%[^\n]*|make\s*[:\-])\s*[:\-!|•]*/i;

const TITLE_NOISE_INLINE_REGEX =
  /(?:https?:\/\/\S+|@\w+|(?:\+?251|0)[79]\d{8}|(?:contact|call|dm|inbox|order\s*now|telegram)\s*[:\-]?\s*\S*)/gi;

/**
 * Deterministic Apple/Amazon-style title polisher (0ms, zero hallucinations).
 * Cleans emoji spam, Telegram contact clutter, and `Make: BYD Model: e2` key prefixes
 * into crisp, readable storefront titles.
 */
export function polishListingTitle(
  rawTitle: string,
  rawCaption: string,
  hints?: { brand?: string | null; category?: Category }
): string {
  // Special high-value case: structured car listings like "Make: BYD Model: e2 ... Year: 2025"
  const makeMatch = rawCaption.match(/\bmake\s*[:\-]\s*([A-Za-z0-9][A-Za-z0-9 .&-]{1,22})/i);
  const modelMatch = rawCaption.match(/\bmodel\s*[:\-]\s*([A-Za-z0-9][A-Za-z0-9 .&-]{0,22})/i);
  const yearMatch = rawCaption.match(/\byear\s*[:\-]\s*((?:19|20)\d{2})/i);
  const trimMatch = rawCaption.match(/\btrim\s*[:\-]\s*([A-Za-z0-9][A-Za-z0-9 .-]{1,18})/i);

  if (makeMatch?.[1] && modelMatch?.[1]) {
    const cleanField = (s: string) =>
      s
        .split(/\b(?:model|generation|trim|year|body|seats|engine|battery|fuel|plate|range|mileage|condition|price|bank|cash)\b/i)[0]!
        .replace(/[^\p{L}\p{N}.&-]+/gu, " ")
        .trim();
    const make = cleanField(makeMatch[1]);
    const model = cleanField(modelMatch[1]);
    const trim = trimMatch?.[1] ? cleanField(trimMatch[1]) : "";
    const year = yearMatch?.[1] ?? "";
    const composed = [make, model, trim, year].filter(Boolean).join(" ").replace(/\s+/g, " ").trim();
    if (composed.length >= 4 && composed.length <= 68) {
      return composed;
    }
  }

  let cleaned = rawTitle
    .replace(TITLE_NOISE_INLINE_REGEX, " ")
    .replace(/[\u{1F300}-\u{1FAFF}\u{2600}-\u{27BF}\u{FE0F}]/gu, " ")
    .replace(/[|•·▪▫★☆✅✨🔥⚡💥🎉🎁📌👉👇📞📲☎️💰💵🏷️]+/g, " ")
    .replace(/\s+/g, " ")
    .trim();

  // Strip repeated shout prefixes ("NEW ARRIVAL", "FOR SALE", "Make:")
  for (let i = 0; i < 3; i++) {
    const next = cleaned.replace(TITLE_NOISE_PREFIX_REGEX, "").trim();
    if (next === cleaned) break;
    cleaned = next;
  }

  // Remove trailing price stubs ("2500 birr", "Price 68000")
  cleaned = cleaned
    .replace(/\b(?:price|ዋጋ)\s*[:\-]?\s*[\d,]+\s*(?:etb|birr|br|ብር)?\s*$/i, "")
    .replace(/\b\d{1,3}(?:,\d{3})+\s*(?:etb|birr|br|ብር)\s*$/i, "")
    .replace(/\b\d{3,7}\s*(?:etb|birr|br|ብር)\s*$/i, "")
    .replace(/^[:\-–—,./\s]+|[:\-–—,./\s]+$/g, "")
    .replace(/\s+/g, " ")
    .trim();

  // If title became too short after stripping noise, fall back to rawTitle trimmed safely
  if (cleaned.length < 3) {
    cleaned = rawTitle.replace(/\s+/g, " ").trim();
  }

  // Prepend brand if known and missing from title
  const brand = hints?.brand?.trim();
  if (
    brand &&
    brand.length >= 2 &&
    !cleaned.toLowerCase().includes(brand.toLowerCase()) &&
    cleaned.length + brand.length + 1 <= 64
  ) {
    cleaned = `${brand} ${cleaned}`;
  }

  if (cleaned.length > 68) {
    cleaned = `${cleaned.slice(0, 65).trimEnd()}...`;
  }

  return cleaned || "Ethiopian Listing";
}

/**
 * Splits posts into:
 * - `batchText`: captions with >= 28 meaningful chars (eligible for 10x single-call text batching)
 * - `visionOnly`: minimalist/photo-only captions (< 28 chars with photos) that genuinely need Multimodal Vision
 */
export function splitBatchEligiblePosts<T extends BatchCandidatePost>(
  posts: T[]
): { batchText: T[]; visionOnly: T[] } {
  const batchText: T[] = [];
  const visionOnly: T[] = [];

  for (const post of posts) {
    const meaningfulText = post.rawCaption
      .replace(/https?:\/\/\S+/gi, " ")
      .replace(/[^\p{L}\p{N}\s]/gu, " ")
      .replace(/\s+/g, " ")
      .trim();

    if (meaningfulText.length >= 28) {
      batchText.push(post);
    } else {
      visionOnly.push(post);
    }
  }

  return { batchText, visionOnly };
}

export function chunkItems<T>(items: T[], chunkSize: number): T[][] {
  const size = Math.max(1, Math.floor(chunkSize));
  const chunks: T[][] = [];
  for (let i = 0; i < items.length; i += size) {
    chunks.push(items.slice(i, i + size));
  }
  return chunks;
}

function extractDeterministicCaptionPhone(caption: string): string | null {
  const match = caption.match(/(?:\+?251|0)([79]\d{8})/);
  return match?.[1] ? `+251${match[1]}` : null;
}

function extractDeterministicCaptionPrice(caption: string): number | null {
  const stripped = caption
    .replace(/https?:\/\/\S+/gi, " ")
    .replace(/(?:\+?251|0)[79]\d{8}/g, " ");
  const m =
    stripped.match(/(?:total\s*price|price|ዋጋ)\s*[:/\-=]?\s*(\d{1,3}(?:,\d{3})+|\d{3,7})/i) ??
    stripped.match(/(\d{1,3}(?:,\d{3})+|\d{3,7})\s*(?:birr|br\b|etb|ብር)/i);
  if (!m?.[1]) return null;
  return sanitizePriceETB(Number.parseInt(m[1].replace(/,/g, ""), 10));
}

/**
 * Strict Integrity Guard: locks deterministic Ethiopian phone, SOLD status,
 * location normalization, title polish, and protects against LLM price hallucinations.
 */
export function mergeWithIntegrityGuards(
  aiResult: Partial<Omit<BatchExtractedListing, "title">> & { title?: string | null },
  rawCaption: string
): BatchExtractedListing {
  const { category, subCategory } = normalizeCategory(
    aiResult.category,
    aiResult.subCategory
  );
  const postType = normalizePostType(aiResult.postType);
  const deterministicPrice = extractDeterministicCaptionPrice(rawCaption);
  const aiPrice = sanitizePriceETB(aiResult.priceETB);

  // If the caption explicitly states a clear ETB price, prefer deterministic truth over hallucinated LLM numbers
  const priceETB = deterministicPrice ?? aiPrice;
  const phone =
    normalizePhoneET(aiResult.phone) ?? extractDeterministicCaptionPhone(rawCaption);
  const location = normalizeAddisLocation(aiResult.location, rawCaption);
  const status: ListingStatus = SOLD_REGEX.test(rawCaption)
    ? "sold"
    : aiResult.status === "sold"
      ? "sold"
      : "available";

  const rawTitle =
    typeof aiResult.title === "string" && aiResult.title.trim().length > 0
      ? aiResult.title.trim()
      : "Listing";
  const brand = aiResult.brand?.trim() || null;
  const title = polishListingTitle(rawTitle, rawCaption, { brand, category });

  const condition: Condition =
    aiResult.condition === "new" ||
    aiResult.condition === "used" ||
    aiResult.condition === "thrift"
      ? aiResult.condition
      : "unknown";

  return {
    isProduct: aiResult.isProduct !== false,
    postType,
    title,
    category,
    subCategory,
    size: aiResult.size?.trim() || null,
    brand,
    color: aiResult.color?.trim() || null,
    condition,
    priceETB,
    phone,
    location,
    organization: aiResult.organization?.trim() || null,
    deadline: aiResult.deadline?.trim() || null,
    employmentType: aiResult.employmentType?.trim() || null,
    applyUrl: aiResult.applyUrl?.trim() || null,
    status,
  };
}

const BATCH_ITEM_SCHEMA = {
  type: "object",
  properties: {
    messageId: { type: "integer" },
    isProduct: { type: "boolean" },
    postType: {
      type: "string",
      enum: [
        "product",
        "job",
        "opportunity",
        "real_estate",
        "fitness",
        "service",
        "event",
        "education",
      ],
    },
    title: { type: "string" },
    category: {
      type: "string",
      enum: [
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
      ],
    },
    subCategory: { type: ["string", "null"] },
    size: { type: ["string", "null"] },
    brand: { type: ["string", "null"] },
    color: { type: ["string", "null"] },
    condition: {
      type: "string",
      enum: ["new", "used", "thrift", "unknown"],
    },
    priceETB: { type: ["integer", "null"] },
    phone: { type: ["string", "null"] },
    location: { type: ["string", "null"] },
    organization: { type: ["string", "null"] },
    deadline: { type: ["string", "null"] },
    employmentType: { type: ["string", "null"] },
    applyUrl: { type: ["string", "null"] },
    status: { type: "string", enum: ["available", "sold"] },
  },
  required: [
    "messageId",
    "isProduct",
    "postType",
    "title",
    "category",
    "condition",
    "status",
  ],
};

const BATCH_RESPONSE_SCHEMA = {
  type: "object",
  properties: {
    items: {
      type: "array",
      items: BATCH_ITEM_SCHEMA,
    },
  },
  required: ["items"],
};

/**
 * 10x Quota Multiplier: extracts up to 10 Ethiopian Telegram captions in ONE
 * single Gemini JSON-array API call, then applies deterministic integrity guards.
 */
export async function extractTextBatchWithGemini(
  ai: GoogleGenAI,
  model: string,
  posts: BatchCandidatePost[]
): Promise<Map<number, BatchExtractedListing>> {
  const results = new Map<number, BatchExtractedListing>();
  if (posts.length === 0) return results;

  const postById = new Map(posts.map((p) => [p.messageId, p]));
  const serializedInputs = posts
    .map(
      (p) =>
        `--- MESSAGE_ID: ${p.messageId} (CHANNEL: @${p.channel}, PHOTOS: ${p.photos.length}) ---\n${p.rawCaption.slice(0, 700)}`
    )
    .join("\n\n");

  const prompt = [
    "You extract structured Ethiopian Telegram marketplace listings (Amharic, English, or mixed).",
    `Return a JSON object {"items": [...]} containing exactly one structured entry per MESSAGE_ID below (${posts.length} total).`,
    "Rules:",
    "- isProduct: true for real listings (goods, jobs, scholarships, real estate, fitness, services, events, courses). false for pure channel promos, greetings, or betting spam.",
    "- title: clean, crisp, human-readable product/listing title (max 60 chars, no emojis, no phone numbers, no 'NEW ARRIVAL' or 'Make:' prefixes).",
    "- priceETB: integer ETB price (never a phone number; null if omitted).",
    "- location: Ethiopian city or Addis neighborhood (e.g. Bole, Hawassa, Harar, Adama, Bahir Dar, Dire Dawa) if mentioned, else null.",
    '- status: "sold" if caption mentions sold, sold out, closed, expired, or ተሽጧል; otherwise "available".',
    "",
    serializedInputs,
  ].join("\n");

  const response = await ai.models.generateContent({
    model,
    contents: [{ role: "user", parts: [{ text: prompt }] }],
    config: {
      responseMimeType: "application/json",
      responseJsonSchema: BATCH_RESPONSE_SCHEMA,
      temperature: 0,
    },
  });

  const text = response.text?.trim();
  if (!text) return results;

  const parsed = JSON.parse(text) as {
    items?: Array<Partial<BatchExtractedListing> & { messageId?: number }>;
  };
  if (!Array.isArray(parsed.items)) return results;

  for (const entry of parsed.items) {
    if (typeof entry.messageId !== "number") continue;
    const source = postById.get(entry.messageId);
    if (!source) continue;
    results.set(
      entry.messageId,
      mergeWithIntegrityGuards(entry, source.rawCaption)
    );
  }

  return results;
}

export const CLOUDFLARE_EMBEDDING_MODEL = "@cf/baai/bge-m3";
export const CLOUDFLARE_EMBEDDING_DIMS = 256;

export function quantizeEmbedding(
  raw: number[],
  dims = CLOUDFLARE_EMBEDDING_DIMS
): number[] {
  if (!Array.isArray(raw) || raw.length === 0) return [];
  const slice = raw.slice(0, dims);
  let magSq = 0;
  for (let i = 0; i < slice.length; i++) {
    const v = Number(slice[i]) || 0;
    magSq += v * v;
  }
  const mag = Math.sqrt(magSq);
  if (mag === 0) return [];
  return slice.map((v) => Math.round(((Number(v) || 0) / mag) * 1000) / 1000);
}

/**
 * Generates compact 256-dim multilingual (Amharic + English) BGE-M3 embeddings in batches
 * via Cloudflare Workers AI (10,000 free neurons/day inside the user's Cloudflare account).
 */
export async function generateCloudflareEmbeddingsBatch(
  texts: string[]
): Promise<Array<number[] | null>> {
  const accountId =
    process.env.CLOUDFLARE_ACCOUNT_ID?.trim() || process.env.R2_ACCOUNT_ID?.trim();
  const token = process.env.CLOUDFLARE_AI_TOKEN?.trim();
  if (!accountId || !token || texts.length === 0) {
    return texts.map(() => null);
  }

  const sanitized = texts.map((t) => t.replace(/\s+/g, " ").trim().slice(0, 360) || "listing");
  const res = await fetch(
    `https://api.cloudflare.com/client/v4/accounts/${encodeURIComponent(accountId)}/ai/run/${CLOUDFLARE_EMBEDDING_MODEL}`,
    {
      method: "POST",
      headers: {
        Authorization: `Bearer ${token}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({ text: sanitized }),
    }
  );
  if (!res.ok) {
    throw new Error(`Cloudflare Workers AI HTTP ${res.status}`);
  }

  const payload = (await res.json()) as {
    result?: { data?: number[][] };
  };
  const vectors = payload.result?.data ?? [];
  return sanitized.map((_, idx) => {
    const vec = vectors[idx];
    if (!Array.isArray(vec) || vec.length === 0) return null;
    const compact = quantizeEmbedding(vec, CLOUDFLARE_EMBEDDING_DIMS);
    return compact.length > 0 ? compact : null;
  });
}
