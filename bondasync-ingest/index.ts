import { mkdir, readFile } from "node:fs/promises";
import { dirname, join } from "node:path";
import { S3Client } from "bun";
import { GoogleGenAI } from "@google/genai";
import * as cheerio from "cheerio";
import sharp from "sharp";
import {
  CLOUDFLARE_EMBEDDING_MODEL,
  chunkItems,
  extractTextBatchWithGemini,
  generateCloudflareEmbeddingsBatch,
  mergeWithIntegrityGuards,
  polishListingTitle,
  splitBatchEligiblePosts,
} from "./batch-ai";
import { DEFAULT_CHANNELS } from "./channels";
import {
  archiveStaleSoldProducts,
  dispatchBuyerAlertsForNewProduct,
  getActiveShopHandles,
  getCoolingDownShopHandles,
  getExistingProductsMap,
  getInactiveShopHandles,
  initMongoStore,
  markProductStatusAndMeta,
  recordShopFailure,
  recordSyncJob,
  upsertProduct,
  upsertShop,
  type MongoStore,
  type SyncTier,
} from "./db";
import { extractExplicitPriceETB, tryFastExtract } from "./extract-fast";
import { computeImageDHash } from "./image-hash";
import { syncProductsToMeilisearch } from "./meilisearch";
import {
  CATEGORIES,
  POST_TYPES,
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

const GEMINI_MODEL = process.env.GEMINI_MODEL?.trim() || "gemini-3.1-flash-lite";
const MAX_CANDIDATES_PER_CHANNEL = Math.max(
  1,
  Number.parseInt(process.env.MAX_CANDIDATES_PER_CHANNEL ?? "10", 10) || 10
);
const SYNC_INTERVAL_MIN = Math.max(
  5,
  Number.parseInt(process.env.SYNC_INTERVAL_MIN ?? "25", 10) || 25
);
const REPOLL_INTERVAL_HOURS = Math.max(
  1,
  Number.parseInt(process.env.REPOLL_INTERVAL_HOURS ?? "12", 10) || 12
);
const MAX_PHOTOS_PER_LISTING = 6;

const OUTPUT_PATH = join(import.meta.dir, "data", "listings.json");
const USER_AGENT =
  "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36";

const CANDIDATE_MARKER_REGEX =
  /\d{3,}|birr|br|etb|ብር|ዋጋ|price|size|gb|ram|ssd|sold|ተሽጧል/i;
const MULTI_SECTOR_TEXT_MARKER_REGEX =
  /\b(?:vacancy|hiring|job\s*title|salary|deadline|apply\s*now|scholarship|fellowship|grant|internship|tender|apartment|condominium|bedroom|for\s*rent|gym\s*membership|fitness|personal\s*trainer|concert|festival|summit|conference|bootcamp|course|registration\s*open)\b|ክፍት\s*የስራ|ደመወዝ|ስኮላርሺፕ|ቤት\s*ኪራይ|ጂም|ስልጠና/i;
const SOLD_CAPTION_REGEX = /sold\s*out|\bsold\b|ተሽጧል|ተሸጧል/i;

interface ScrapedPost {
  channel: string;
  messageId: number;
  postUrl: string;
  rawCaption: string;
  contentHash: string;
  postedAt: string | null;
  viewsRaw: string | null;
  photos: string[];
}

interface ChannelScrapeResult {
  channel: string;
  channelName: string;
  channelBio: string | null;
  skippedRedirect: boolean;
  httpError?: string;
  pagesFetched: number;
  totalPosts: number;
  multiPhotoCount: number;
  mergedAlbumPhotos: number;
  posts: ScrapedPost[];
}

interface ExtractedListing {
  isProduct: boolean;
  postType: PostType;
  title: string | null;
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

interface StoredListing extends ExtractedListing {
  aiExtracted: true;
  extractionMethod?: "gemini" | "fast-path";
  contentHash?: string;
  currency: "ETB";
  channel: string;
  messageId: number;
  postUrl: string;
  rawCaption: string;
  postedAt: string | null;
  viewsRaw: string | null;
  images: string[];
  sourcePhotoCount: number;
}

interface ScrapeOnlyCandidate {
  aiExtracted: false;
  contentHash?: string;
  channel: string;
  messageId: number;
  postUrl: string;
  rawCaption: string;
  postedAt: string | null;
  viewsRaw: string | null;
  images: string[];
  sourcePhotoCount: number;
}

type OutputRecord = StoredListing | ScrapeOnlyCandidate;

interface R2Config {
  client: S3Client;
  publicBaseUrl: string;
}

interface WebpStats {
  uploadedCount: number;
  totalBytes: number;
}

interface ChannelSummary {
  channel: string;
  pagesFetched: number;
  totalPosts: number;
  multiPhotoCount: number;
  mergedAlbumPhotos: number;
  skippedRedirects: number;
  skippedInactive: boolean;
  skippedCooldown: boolean;
  candidatesEvaluated: number;
  reusedCached: number;
  fastPathParsed: number;
  geminiParsed: number;
  soldUpdated: number;
  priceUpdates: number;
}

const LISTING_SCHEMA = {
  type: "object",
  properties: {
    isProduct: { type: "boolean" },
    postType: {
      type: "string",
      enum: [...POST_TYPES],
    },
    title: { type: ["string", "null"] },
    category: {
      type: "string",
      enum: [...CATEGORIES],
    },
    subCategory: { type: ["string", "null"] },
    size: { type: ["string", "null"] },
    brand: { type: ["string", "null"] },
    color: { type: ["string", "null"] },
    condition: {
      type: "string",
      enum: ["new", "used", "thrift", "unknown"],
    },
    priceETB: { type: ["number", "null"] },
    phone: { type: ["string", "null"] },
    location: { type: ["string", "null"] },
    organization: { type: ["string", "null"] },
    deadline: { type: ["string", "null"] },
    employmentType: { type: ["string", "null"] },
    applyUrl: { type: ["string", "null"] },
    status: {
      type: "string",
      enum: ["available", "sold"],
    },
  },
  required: [
    "isProduct",
    "postType",
    "title",
    "category",
    "subCategory",
    "size",
    "brand",
    "color",
    "condition",
    "priceETB",
    "phone",
    "location",
    "organization",
    "deadline",
    "employmentType",
    "applyUrl",
    "status",
  ],
  additionalProperties: false,
} as const;

export function computeContentHash(rawCaption: string, photoCount: number): string {
  const hasher = new Bun.CryptoHasher("sha256");
  hasher.update(`${rawCaption.trim()}|${photoCount}`);
  return hasher.digest("hex").slice(0, 16);
}

function initR2Config(): R2Config | null {
  const accountId = process.env.R2_ACCOUNT_ID?.trim();
  const accessKeyId = process.env.R2_ACCESS_KEY_ID?.trim();
  const secretAccessKey = process.env.R2_SECRET_ACCESS_KEY?.trim();
  const bucket = process.env.R2_BUCKET?.trim();
  const publicBaseUrl = process.env.R2_PUBLIC_BASE_URL?.trim()?.replace(/\/+$/, "");

  if (!accountId || !accessKeyId || !secretAccessKey || !bucket || !publicBaseUrl) {
    return null;
  }

  const client = new S3Client({
    accessKeyId,
    secretAccessKey,
    bucket,
    endpoint: `https://${accountId}.r2.cloudflarestorage.com`,
  });

  return { client, publicBaseUrl };
}

export function normalizeHandle(raw: string): string {
  const cleaned = raw
    .trim()
    .replace(/^https?:\/\/(?:www\.)?t\.me\//i, "")
    .replace(/^t\.me\//i, "")
    .replace(/^\/?s\//i, "")
    .replace(/^@+/, "");

  const handle = cleaned.split(/[/?#]/)[0]?.trim() ?? "";
  return handle.toLowerCase();
}

export function computeChannelShard(handle: string, totalShards: number): number {
  if (!Number.isInteger(totalShards) || totalShards <= 1) return 1;
  // Deterministic 32-bit FNV-1a hash -> 1-based shard index [1..totalShards]
  let hash = 2166136261;
  const clean = normalizeHandle(handle);
  for (let i = 0; i < clean.length; i++) {
    hash ^= clean.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }
  return ((hash >>> 0) % totalShards) + 1;
}

export function classifyChannelTier(
  newestPostIso: string | null,
  nowMs = Date.now()
): SyncTier {
  if (!newestPostIso) return "warm";
  const ts = Date.parse(newestPostIso);
  if (!Number.isFinite(ts)) return "warm";
  const ageHours = Math.max(0, (nowMs - ts) / (1000 * 60 * 60));
  if (ageHours <= 36) return "hot";
  if (ageHours <= 240) return "warm"; // 10 days
  return "cold";
}

export function extractBackgroundImageUrl(style: string | undefined): string | null {
  if (!style) return null;
  const match = style.match(/background-image\s*:\s*url\(\s*['"]?([^'")\s]+)['"]?\s*\)/i);
  return match?.[1] ?? null;
}

function areAdjacentAlbumPosts(a: ScrapedPost, b: ScrapedPost): boolean {
  if (Math.abs(a.messageId - b.messageId) > 4) return false;
  if (!a.postedAt || !b.postedAt) return false;
  const tsA = Date.parse(a.postedAt);
  const tsB = Date.parse(b.postedAt);
  if (Number.isNaN(tsA) || Number.isNaN(tsB)) return false;
  return Math.abs(tsA - tsB) <= 3000;
}

export function mergeAdjacentAlbums(oldestFirstPosts: ScrapedPost[]): {
  posts: ScrapedPost[];
  mergedAlbumPhotos: number;
} {
  const merged: ScrapedPost[] = [];
  let pendingCaptionlessPhotos: { post: ScrapedPost; photos: string[] }[] = [];
  let mergedAlbumPhotos = 0;

  for (const post of oldestFirstPosts) {
    const isCaptionlessPhoto = post.rawCaption.length === 0 && post.photos.length > 0;

    if (isCaptionlessPhoto) {
      const prev = merged[merged.length - 1];
      if (
        prev &&
        prev.rawCaption.length > 0 &&
        areAdjacentAlbumPosts(prev, post) &&
        prev.photos.length < MAX_PHOTOS_PER_LISTING
      ) {
        for (const url of post.photos) {
          if (prev.photos.length >= MAX_PHOTOS_PER_LISTING) break;
          if (!prev.photos.includes(url)) {
            prev.photos.push(url);
            mergedAlbumPhotos += 1;
          }
        }
        prev.contentHash = computeContentHash(prev.rawCaption, prev.photos.length);
        continue;
      }

      pendingCaptionlessPhotos.push({ post, photos: post.photos });
      continue;
    }

    if (post.rawCaption.length > 0 && pendingCaptionlessPhotos.length > 0) {
      const matching = pendingCaptionlessPhotos.filter((entry) =>
        areAdjacentAlbumPosts(entry.post, post)
      );
      if (matching.length > 0) {
        const extraPhotos: string[] = [];
        for (const entry of matching) {
          for (const url of entry.photos) {
            if (!post.photos.includes(url) && !extraPhotos.includes(url)) {
              extraPhotos.push(url);
            }
          }
        }
        const combined = [...post.photos, ...extraPhotos].slice(0, MAX_PHOTOS_PER_LISTING);
        mergedAlbumPhotos += Math.max(0, combined.length - post.photos.length);
        post.photos = combined;
        post.contentHash = computeContentHash(post.rawCaption, post.photos.length);
      }
      pendingCaptionlessPhotos = [];
    } else if (post.rawCaption.length > 0) {
      pendingCaptionlessPhotos = [];
    }

    merged.push(post);
  }

  return { posts: merged, mergedAlbumPhotos };
}

function parseTelegramHtmlPage(
  channel: string,
  html: string
): {
  channelName: string;
  channelBio: string | null;
  posts: ScrapedPost[];
  oldestMessageId: number | null;
} {
  const $ = cheerio.load(html);

  const channelName =
    $(".tgme_channel_info_header_title").first().text().trim() ||
    $(".tgme_channel_name").first().text().trim() ||
    `@${channel}`;

  const $bio = $(".tgme_channel_info_description").first().clone();
  $bio.find("br").replaceWith("\n");
  const channelBio = $bio.text().trim() || null;

  const posts: ScrapedPost[] = [];
  let oldestMessageId: number | null = null;

  $(".tgme_widget_message[data-post]").each((_, el) => {
    const $msg = $(el);
    const dataPost = $msg.attr("data-post")?.trim();
    if (!dataPost) return;

    const slashIdx = dataPost.indexOf("/");
    if (slashIdx === -1) return;

    const messageId = Number.parseInt(dataPost.slice(slashIdx + 1), 10);
    if (!Number.isFinite(messageId)) return;

    if (oldestMessageId === null || messageId < oldestMessageId) {
      oldestMessageId = messageId;
    }

    const $text = $msg.find(".tgme_widget_message_text").first().clone();
    $text.find("br").replaceWith("\n");
    const rawCaption = $text.text().trim();

    const postedAt =
      $msg.find(".tgme_widget_message_date time[datetime]").first().attr("datetime") ?? null;
    const viewsRaw = $msg.find(".tgme_widget_message_views").first().text().trim() || null;

    const photos: string[] = [];
    $msg.find(".tgme_widget_message_photo_wrap").each((__, photoEl) => {
      const photoUrl = extractBackgroundImageUrl($(photoEl).attr("style"));
      if (photoUrl && !photos.includes(photoUrl)) {
        photos.push(photoUrl);
      }
    });

    const cappedPhotos = photos.slice(0, MAX_PHOTOS_PER_LISTING);
    posts.push({
      channel,
      messageId,
      postUrl: `https://t.me/${channel}/${messageId}`,
      rawCaption,
      contentHash: computeContentHash(rawCaption, cappedPhotos.length),
      postedAt,
      viewsRaw,
      photos: cappedPhotos,
    });
  });

  return { channelName, channelBio, posts, oldestMessageId };
}

async function scrapeChannel(
  channel: string,
  maxPages = 1
): Promise<ChannelScrapeResult> {
  const pagesToFetch = Math.max(1, Math.min(5, maxPages));
  const seenIds = new Set<number>();
  const collectedRaw: ScrapedPost[] = [];

  let channelName = `@${channel}`;
  let channelBio: string | null = null;
  let beforeId: number | null = null;
  let pagesFetched = 0;

  for (let page = 1; page <= pagesToFetch; page++) {
    const url =
      beforeId !== null
        ? `https://t.me/s/${channel}?before=${beforeId}`
        : `https://t.me/s/${channel}`;

    const response = await fetch(url, {
      redirect: "manual",
      headers: {
        "User-Agent": USER_AGENT,
        Accept: "text/html,application/xhtml+xml",
      },
    });

    if (response.status >= 300 && response.status < 400) {
      if (page === 1) {
        const location = response.headers.get("location") ?? "unknown";
        console.warn(
          `[skip] @${channel}: received HTTP ${response.status} redirect to ${location} (private channel or invalid handle)`
        );
        return {
          channel,
          channelName,
          channelBio,
          skippedRedirect: true,
          httpError: `HTTP ${response.status} redirect`,
          pagesFetched: 0,
          totalPosts: 0,
          multiPhotoCount: 0,
          mergedAlbumPhotos: 0,
          posts: [],
        };
      }
      break;
    }

    if (!response.ok) {
      const errMsg = `HTTP ${response.status} ${response.statusText}`;
      console.warn(`[warn] @${channel}: ${errMsg}`);
      if (page === 1) {
        return {
          channel,
          channelName,
          channelBio,
          skippedRedirect: false,
          httpError: errMsg,
          pagesFetched: 0,
          totalPosts: 0,
          multiPhotoCount: 0,
          mergedAlbumPhotos: 0,
          posts: [],
        };
      }
      break;
    }

    pagesFetched += 1;
    const html = await response.text();
    const parsed = parseTelegramHtmlPage(channel, html);

    if (page === 1) {
      channelName = parsed.channelName;
      channelBio = parsed.channelBio;
    }

    let addedThisPage = 0;
    for (const p of parsed.posts) {
      if (!seenIds.has(p.messageId)) {
        seenIds.add(p.messageId);
        collectedRaw.push(p);
        addedThisPage += 1;
      }
    }

    if (addedThisPage === 0 || parsed.oldestMessageId === null || parsed.oldestMessageId <= 1) {
      break;
    }
    beforeId = parsed.oldestMessageId;

    if (page < pagesToFetch) {
      await Bun.sleep(400);
    }
  }

  // Sort oldest-first before album merge, then reverse to newest-first
  collectedRaw.sort((a, b) => a.messageId - b.messageId);
  const { posts, mergedAlbumPhotos } = mergeAdjacentAlbums(collectedRaw);
  const multiPhotoCount = posts.filter((p) => p.photos.length > 1).length;
  posts.reverse();

  return {
    channel,
    channelName,
    channelBio,
    skippedRedirect: false,
    pagesFetched,
    totalPosts: collectedRaw.length,
    multiPhotoCount,
    mergedAlbumPhotos,
    posts,
  };
}

function isProductCandidate(post: ScrapedPost): boolean {
  if (!post.rawCaption) return false;
  if (post.photos.length > 0 && CANDIDATE_MARKER_REGEX.test(post.rawCaption)) {
    return true;
  }
  return (
    post.rawCaption.length >= 60 &&
    MULTI_SECTOR_TEXT_MARKER_REGEX.test(post.rawCaption)
  );
}

async function compressToWebp(rawBytes: Buffer): Promise<Buffer> {
  return sharp(rawBytes)
    .resize({ width: 800, withoutEnlargement: true })
    .webp({ quality: 78 })
    .toBuffer();
}

async function fetchPrimaryImageWebp(
  post: ScrapedPost,
  r2: R2Config | null
): Promise<Buffer | null> {
  const firstPhoto = post.photos[0];
  if (!firstPhoto) return null;

  if (r2) {
    const key = `${post.channel}/${post.messageId}-0.webp`;
    const s3File = r2.client.file(key);
    if (await s3File.exists()) {
      return Buffer.from(await s3File.arrayBuffer());
    }
  }

  const imgResponse = await fetch(firstPhoto, {
    headers: { "User-Agent": USER_AGENT },
  });
  if (!imgResponse.ok) {
    return null;
  }

  const rawBytes = Buffer.from(await imgResponse.arrayBuffer());
  return compressToWebp(rawBytes);
}

function isRetryableGeminiError(error: unknown): boolean {
  const msg = error instanceof Error ? error.message : String(error);
  return /503|429|UNAVAILABLE|RESOURCE_EXHAUSTED|timed out|timeout|ECONNRESET|fetch failed/i.test(
    msg
  );
}

async function extractListingWithGemini(
  ai: GoogleGenAI,
  post: ScrapedPost,
  primaryImageWebp: Buffer | null
): Promise<ExtractedListing> {
  const prompt = [
    `You extract structured public listings from an Ethiopian Telegram channel (@${post.channel}) for Telegram Gebeya.`,
    "Channels cover ANY Ethiopian sector: physical products (phones, electronics, fashion, shoes, furniture, cosmetics, cars, toys, home), jobs/vacancies, scholarships/grants/opportunities, real estate/rentals, fitness/gyms, services, events, or education/courses.",
    "Captions are in Amharic, English, or mixed, and often minimalist (sometimes only a price like '👑1800' or 'Size/ XL Price 1000').",
    "Use BOTH the attached photo (if present) and the caption to return JSON strictly matching the schema.",
    "Rules:",
    "- isProduct: true if the post offers a real product, job vacancy, opportunity/scholarship, property rental/sale, gym/fitness membership, service, event, or course; false only for random chatter, memes, or non-actionable promos.",
    "- postType: classify into product, job, opportunity, real_estate, fitness, service, event, or education.",
    "- title: concise, specific English title describing the item, job role, property, or opportunity.",
    "- category: for physical goods classify into phones, electronics, fashion, shoes, furniture, cosmetics, cars, toys, home, or other (use 'home' for real_estate and 'other' for jobs/opportunities/fitness/events/services/education).",
    "- subCategory: short lowercase subtype (e.g. 'jacket', 'sneakers', 'iphone', 'laptop', 'sofa', 'vacancy', 'scholarship', 'apartment', 'gym', 'concert'), else null.",
    "- size: clothing/shoe size, storage capacity (e.g. '256GB'), or bedrooms (e.g. '2 Bed') if stated, else null.",
    "- brand: brand name from caption or clearly visible logo/label in photo, else null.",
    "- color: primary visible color in English from the photo or caption, else null.",
    '- condition: "new" if brand new/sealed/boxed/አዲስ, "thrift" if bonda/thrift/ቦንዳ, "used" if secondhand electronics/furniture/cars, else "unknown".',
    "- priceETB: numeric price, monthly salary, rent, or ticket fee in Ethiopian Birr (NEVER return a phone number as price), else null.",
    "- phone: Ethiopian phone number if present (e.g. 09..., 07..., +251...), else null.",
    "- location: Addis Ababa neighborhood or city if mentioned (e.g. Bole, Megenagna, Piassa, Merkato, CMC, 22, Sarbet, Gerji, Jemo), else null.",
    "- organization: company, employer, gym, agency, university, or event host if mentioned, else null.",
    "- deadline: application deadline or event date if stated, else null.",
    "- employmentType: e.g. 'Full-time', 'Remote', 'Part-time', 'Internship', 'For Rent', 'For Sale', 'Fully Funded', else null.",
    "- applyUrl: external non-Telegram URL to apply or register if present, else null.",
    '- status: "sold" if caption mentions sold, sold out, closed, expired, ተሽጧል, or ተሸጧል; otherwise "available".',
    "",
    "Caption:",
    post.rawCaption,
  ].join("\n");

  const parts: Array<
    { text: string } | { inlineData: { mimeType: string; data: string } }
  > = [{ text: prompt }];

  if (primaryImageWebp) {
    parts.push({
      inlineData: {
        mimeType: "image/webp",
        data: primaryImageWebp.toString("base64"),
      },
    });
  }

  const maxAttempts = 3;
  let lastError: unknown;

  for (let attempt = 1; attempt <= maxAttempts; attempt++) {
    try {
      const response = await ai.models.generateContent({
        model: GEMINI_MODEL,
        contents: [{ role: "user", parts }],
        config: {
          responseMimeType: "application/json",
          responseJsonSchema: LISTING_SCHEMA,
          temperature: 0,
        },
      });

      const text = response.text?.trim();
      if (!text) {
        throw new Error("Gemini returned an empty response");
      }

      const parsed = JSON.parse(text) as ExtractedListing;
      return mergeWithIntegrityGuards(parsed, post.rawCaption);
    } catch (error) {
      lastError = error;
      if (attempt < maxAttempts && isRetryableGeminiError(error)) {
        const delayMs = attempt * 2500;
        console.warn(
          `[retry ${attempt}/${maxAttempts - 1}] @${post.channel}/${post.messageId} after transient error; waiting ${delayMs}ms...`
        );
        await Bun.sleep(delayMs);
        continue;
      }
      throw error;
    }
  }

  throw lastError;
}

async function processListingImages(
  post: ScrapedPost,
  r2: R2Config | null,
  precompressedFirstWebp: Buffer | null = null,
  webpStats?: WebpStats
): Promise<string[]> {
  if (!r2) {
    return post.photos;
  }

  const hostedUrls: string[] = [];

  // Process sequentially to avoid concurrency issues with downloads, sharp, and R2 uploads.
  for (let idx = 0; idx < post.photos.length; idx++) {
    const photoUrl = post.photos[idx];
    if (!photoUrl) continue;

    const key = `${post.channel}/${post.messageId}-${idx}.webp`;
    const publicUrl = `${r2.publicBaseUrl}/${key}`;
    const s3File = r2.client.file(key);

    if (await s3File.exists()) {
      hostedUrls.push(publicUrl);
      continue;
    }

    let webpBuffer: Buffer;
    if (idx === 0 && precompressedFirstWebp) {
      webpBuffer = precompressedFirstWebp;
    } else {
      const imgResponse = await fetch(photoUrl, {
        headers: { "User-Agent": USER_AGENT },
      });

      if (!imgResponse.ok) {
        console.warn(
          `[warn] Failed to download image ${key} (HTTP ${imgResponse.status}); skipping photo`
        );
        continue;
      }

      const rawBytes = Buffer.from(await imgResponse.arrayBuffer());
      webpBuffer = await compressToWebp(rawBytes);
    }

    await s3File.write(webpBuffer, {
      type: "image/webp",
      // Immutable 1-year edge cache for hashed {channel}/{messageId}-{idx}.webp objects
      ...({ cacheControl: "public, max-age=31536000, immutable" } as Record<string, unknown>),
    });
    if (webpStats) {
      webpStats.uploadedCount += 1;
      webpStats.totalBytes += webpBuffer.byteLength;
    }
    hostedUrls.push(publicUrl);
  }

  return hostedUrls;
}

async function loadLocalCache(): Promise<Map<string, OutputRecord>> {
  try {
    const raw = await readFile(OUTPUT_PATH, "utf-8");
    const parsed = JSON.parse(raw) as OutputRecord[];
    if (!Array.isArray(parsed)) return new Map();
    return new Map(parsed.map((item) => [`${item.channel}:${item.messageId}`, item]));
  } catch {
    return new Map();
  }
}

function parseCliOptions() {
  const args = process.argv.slice(2);
  const force = args.includes("--force");
  const aiOnly = args.includes("--ai-only");
  const repollSold = args.includes("--repoll-sold");
  const cron = args.includes("--cron");

  const channelsArg = args.find((a) => a.startsWith("--channels="));
  const cliChannels = channelsArg
    ? channelsArg
      .slice("--channels=".length)
      .split(/[,\s]+/)
      .map(normalizeHandle)
      .filter(Boolean)
    : null;

  const backfillArg = args.find((a) => a.startsWith("--backfill="));
  const backfillPages = backfillArg
    ? Math.max(1, Math.min(5, Number.parseInt(backfillArg.slice("--backfill=".length), 10) || 1))
    : 1;

  const concurrencyArg = args.find((a) => a.startsWith("--concurrency="));
  const concurrency = concurrencyArg
    ? Math.max(1, Math.min(4, Number.parseInt(concurrencyArg.slice("--concurrency=".length), 10) || 1))
    : 1;

  const tierArg = args.find((a) => a.startsWith("--tier="))?.slice("--tier=".length).toLowerCase();
  const tier: SyncTier | "all" =
    tierArg === "hot" || tierArg === "warm" || tierArg === "cold" ? tierArg : "all";

  const shardArg = args.find((a) => a.startsWith("--shard="))?.slice("--shard=".length);
  let shardIndex: number | null = null;
  let shardTotal: number | null = null;
  if (shardArg) {
    const m = shardArg.match(/^(\d+)\/(\d+)$/);
    if (m?.[1] && m?.[2]) {
      const idx = Number.parseInt(m[1], 10);
      const tot = Number.parseInt(m[2], 10);
      if (tot >= 2 && idx >= 1 && idx <= tot) {
        shardIndex = idx;
        shardTotal = tot;
      }
    }
  }

  return {
    force,
    aiOnly,
    repollSold,
    cron,
    cliChannels,
    backfillPages,
    concurrency,
    tier,
    shardIndex,
    shardTotal,
  };
}

async function resolveTargetChannels(
  mongo: MongoStore | null,
  cliChannels: string[] | null,
  tier: SyncTier | "all" = "all",
  shardIndex: number | null = null,
  shardTotal: number | null = null
): Promise<{
  channels: string[];
  inactive: Set<string>;
  coolingDown: Set<string>;
}> {
  const [inactive, coolingDown] = mongo
    ? await Promise.all([
      getInactiveShopHandles(mongo),
      getCoolingDownShopHandles(mongo),
    ])
    : [new Set<string>(), new Set<string>()];

  const applyShard = (list: string[]) =>
    shardIndex !== null && shardTotal !== null
      ? list.filter((ch) => computeChannelShard(ch, shardTotal) === shardIndex)
      : list;

  if (cliChannels && cliChannels.length > 0) {
    return {
      channels: applyShard(Array.from(new Set(cliChannels))),
      inactive,
      coolingDown,
    };
  }

  const base = DEFAULT_CHANNELS.map(normalizeHandle).filter(Boolean);
  const dbHandles = mongo ? await getActiveShopHandles(mongo, tier) : [];
  const merged =
    tier === "all" || !mongo
      ? Array.from(new Set([...base, ...dbHandles]))
      : Array.from(new Set(dbHandles));

  return { channels: applyShard(merged), inactive, coolingDown };
}

async function runRepollSoldPass(
  mongo: MongoStore | null,
  cliChannels: string[] | null
): Promise<void> {
  const startedAt = new Date();
  const { channels, inactive, coolingDown } = await resolveTargetChannels(
    mongo,
    cliChannels
  );
  const localCache = await loadLocalCache();
  let totalSoldUpdated = 0;
  let totalPriceUpdates = 0;
  let skippedCooldown = 0;
  let skippedRedirect = 0;
  const errors: Array<{ channel: string; messageId?: number; error: string }> = [];

  console.log(
    `\n[repoll-sold] Checking latest posts across ${channels.length} channel(s) | MongoDB: ${mongo ? "ON" : "OFF"}`
  );

  for (const channel of channels) {
    if (inactive.has(channel)) continue;
    if (coolingDown.has(channel)) {
      skippedCooldown += 1;
      continue;
    }

    const scraped = await scrapeChannel(channel, 1);
    if (scraped.skippedRedirect || scraped.httpError) {
      skippedRedirect += scraped.skippedRedirect ? 1 : 0;
      if (mongo) {
        await recordShopFailure(mongo, channel, scraped.httpError ?? "Scrape failed");
      }
      errors.push({ channel, error: scraped.httpError ?? "Scrape failed" });
      continue;
    }

    const dbExisting = mongo ? await getExistingProductsMap(mongo, channel) : null;
    let channelSold = 0;

    for (const post of scraped.posts) {
      const isSoldNow = SOLD_CAPTION_REGEX.test(post.rawCaption);
      const editedPrice = extractExplicitPriceETB(post.rawCaption);
      const cacheKey = `${channel}:${post.messageId}`;

      if (mongo && dbExisting) {
        const existing = dbExisting.get(post.messageId);
        if (existing) {
          const hashChanged = existing.contentHash !== post.contentHash;
          const needsStatusFlip = isSoldNow && existing.status !== "sold";
          const needsPriceUpdate =
            hashChanged &&
            editedPrice !== null &&
            existing.priceETB !== null &&
            editedPrice !== existing.priceETB;
          const needsMetaRefresh =
            hashChanged ||
            post.viewsRaw !== existing.viewsRaw ||
            post.rawCaption !== existing.rawCaption;

          if (needsStatusFlip || needsPriceUpdate || needsMetaRefresh) {
            await markProductStatusAndMeta(
              mongo,
              channel,
              post.messageId,
              {
                ...(needsStatusFlip ? { status: "sold" } : {}),
                ...(needsPriceUpdate ? { priceETB: editedPrice } : {}),
                contentHash: post.contentHash,
                rawCaption: post.rawCaption,
                viewsRaw: post.viewsRaw,
              },
              needsPriceUpdate ? editedPrice : null
            );
            if (needsStatusFlip) {
              channelSold += 1;
              totalSoldUpdated += 1;
            }
            if (needsPriceUpdate) {
              totalPriceUpdates += 1;
            }
          }
        }
      }

      const cached = localCache.get(cacheKey);
      if (cached) {
        cached.rawCaption = post.rawCaption;
        cached.viewsRaw = post.viewsRaw;
        cached.contentHash = post.contentHash;
        if (cached.aiExtracted) {
          if (isSoldNow && cached.status !== "sold") {
            cached.status = "sold";
            if (!mongo) {
              channelSold += 1;
              totalSoldUpdated += 1;
            }
          }
          if (
            editedPrice !== null &&
            cached.priceETB !== null &&
            editedPrice !== cached.priceETB
          ) {
            cached.priceETB = editedPrice;
            if (!mongo) totalPriceUpdates += 1;
          }
        }
      }
    }

    if (channelSold > 0) {
      console.log(`[repoll-sold] @${channel}: marked ${channelSold} listing(s) as SOLD`);
    }
  }

  if (localCache.size > 0) {
    await mkdir(dirname(OUTPUT_PATH), { recursive: true });
    await Bun.write(OUTPUT_PATH, JSON.stringify(Array.from(localCache.values()), null, 2));
  }

  const finishedAt = new Date();
  let archivedCount = 0;
  if (mongo) {
    archivedCount = await archiveStaleSoldProducts(mongo, 90);
    await recordSyncJob(mongo, {
      mode: "repoll-sold",
      startedAt,
      finishedAt,
      durationMs: finishedAt.getTime() - startedAt.getTime(),
      channelsTargeted: channels.length,
      channelsSkippedCooldown: skippedCooldown,
      channelsSkippedRedirect: skippedRedirect,
      cachedReused: 0,
      fastPathParsed: 0,
      geminiParsed: 0,
      soldFlipped: totalSoldUpdated,
      priceUpdates: totalPriceUpdates,
      webpUploadedCount: 0,
      webpTotalBytes: 0,
      errors: errors.slice(0, 50),
    });
  }

  console.log(
    `[repoll-sold] Done. Newly marked sold: ${totalSoldUpdated} | Price edits detected: ${totalPriceUpdates} | Stale sold archived (>90d): ${archivedCount}`
  );
}

async function runSyncPass(
  mongo: MongoStore | null,
  options: {
    force: boolean;
    aiOnly: boolean;
    cliChannels: string[] | null;
    backfillPages: number;
    concurrency: number;
    tier: SyncTier | "all";
    shardIndex: number | null;
    shardTotal: number | null;
  }
): Promise<void> {
  const startedAt = new Date();
  const {
    channels: resolvedChannels,
    inactive,
    coolingDown,
  } = await resolveTargetChannels(
    mongo,
    options.cliChannels,
    options.tier,
    options.shardIndex,
    options.shardTotal
  );
  let channels = [...resolvedChannels];

  if (channels.length === 0) {
    console.log("No channels configured. Add handles to channels.ts.");
    return;
  }

  const rawApiKey = process.env.GEMINI_API_KEY?.trim();
  const apiKey =
    rawApiKey && rawApiKey !== "your_gemini_api_key_here" ? rawApiKey : null;
  const ai = apiKey ? new GoogleGenAI({ apiKey }) : null;
  const r2 = initR2Config();

  const aiStatus = ai ? `ON (${GEMINI_MODEL})` : "OFF (scrape-only)";
  const tierMode = options.aiOnly ? "AI-only" : "Tiered (Fast-Path -> Gemini)";
  const r2Status = r2 ? "ON" : "OFF";
  const dbStatus = mongo ? "ON" : "OFF (local JSON)";

  const shardLabel =
    options.shardIndex && options.shardTotal
      ? ` | Shard: ${options.shardIndex}/${options.shardTotal}`
      : "";
  console.log(
    `Telegram Gebeya Ingest | Mode: ${tierMode} | AI: ${aiStatus} | R2: ${r2Status} | MongoDB: ${dbStatus} | Pages: ${options.backfillPages} | Workers: ${options.concurrency} | Tier: ${options.tier}${shardLabel}${options.force ? " | FORCE" : ""}`
  );
  console.log(`Channels (${channels.length}): ${channels.join(", ")}\n`);

  const localCache = await loadLocalCache();
  const summaries: ChannelSummary[] = new Array(channels.length);
  const webpStats: WebpStats = { uploadedCount: 0, totalBytes: 0 };
  const jobErrors: Array<{ channel: string; messageId?: number; error: string }> = [];

  const processChannel = async (channel: string): Promise<ChannelSummary> => {
    if (inactive.has(channel)) {
      console.log(`[skip] @${channel}: marked inactive/removed in MongoDB`);
      return {
        channel,
        pagesFetched: 0,
        totalPosts: 0,
        multiPhotoCount: 0,
        mergedAlbumPhotos: 0,
        skippedRedirects: 0,
        skippedInactive: true,
        skippedCooldown: false,
        candidatesEvaluated: 0,
        reusedCached: 0,
        fastPathParsed: 0,
        geminiParsed: 0,
        soldUpdated: 0,
        priceUpdates: 0,
      };
    }

    if (!options.force && coolingDown.has(channel)) {
      console.log(`[cooldown] @${channel}: skipping temporarily due to prior failures`);
      return {
        channel,
        pagesFetched: 0,
        totalPosts: 0,
        multiPhotoCount: 0,
        mergedAlbumPhotos: 0,
        skippedRedirects: 0,
        skippedInactive: false,
        skippedCooldown: true,
        candidatesEvaluated: 0,
        reusedCached: 0,
        fastPathParsed: 0,
        geminiParsed: 0,
        soldUpdated: 0,
        priceUpdates: 0,
      };
    }

    const scraped = await scrapeChannel(channel, options.backfillPages);

    if (scraped.skippedRedirect || scraped.httpError) {
      if (mongo) {
        const failInfo = await recordShopFailure(
          mongo,
          channel,
          scraped.httpError ?? "Scrape failed"
        );
        console.warn(
          `[health] @${channel}: failure #${failInfo.consecutiveFailures}, cooldown until ${failInfo.backoffUntil.toISOString()}`
        );
      }
      jobErrors.push({ channel, error: scraped.httpError ?? "Scrape failed" });
      return {
        channel,
        pagesFetched: scraped.pagesFetched,
        totalPosts: 0,
        multiPhotoCount: 0,
        mergedAlbumPhotos: 0,
        skippedRedirects: scraped.skippedRedirect ? 1 : 0,
        skippedInactive: false,
        skippedCooldown: false,
        candidatesEvaluated: 0,
        reusedCached: 0,
        fastPathParsed: 0,
        geminiParsed: 0,
        soldUpdated: 0,
        priceUpdates: 0,
      };
    }

    const latestMessageId = scraped.posts[0]?.messageId ?? null;
    const latestPostedAtIso = scraped.posts[0]?.postedAt ?? null;
    const syncTier = classifyChannelTier(latestPostedAtIso);
    const shopDoc = mongo
      ? await upsertShop(mongo, {
          channel,
          name: scraped.channelName,
          bio: scraped.channelBio,
          lastMessageId: latestMessageId,
          syncTier,
          lastPostAt: latestPostedAtIso ? new Date(latestPostedAtIso) : null,
        })
      : null;

    const dbExisting = mongo ? await getExistingProductsMap(mongo, channel) : null;

    const candidateCap = MAX_CANDIDATES_PER_CHANNEL * options.backfillPages;
    const candidates = scraped.posts.filter(isProductCandidate).slice(0, candidateCap);

    // Phase 1: 10x Gemini Batch Extraction for uncached text-rich posts that miss Tier-1 fast-path
    const batchExtractedMap = new Map<number, ExtractedListing>();
    if (ai) {
      const uncachedNeedingAi = candidates.filter((post) => {
        const key = `${channel}:${post.messageId}`;
        if (!options.force) {
          const dbMatch = dbExisting?.get(post.messageId);
          if (dbMatch && dbMatch.aiExtracted) return false;
          const localMatch = localCache.get(key);
          if (localMatch && localMatch.aiExtracted) return false;
        }
        if (!options.aiOnly && tryFastExtract(post.rawCaption).matched) {
          return false;
        }
        return true;
      });

      const { batchText } = splitBatchEligiblePosts(uncachedNeedingAi);
      for (const batch of chunkItems(batchText, 10)) {
        try {
          const batchOut = await extractTextBatchWithGemini(ai, GEMINI_MODEL, batch);
          for (const [msgId, item] of batchOut.entries()) {
            batchExtractedMap.set(msgId, item);
          }
          if (batchText.length > 10) await Bun.sleep(1000);
        } catch (batchErr) {
          console.warn(
            `[batch-ai] @${channel} batch (${batch.length} posts) degraded gracefully:`,
            batchErr instanceof Error ? batchErr.message : String(batchErr)
          );
          break;
        }
      }
    }

    let reusedCached = 0;
    let fastPathParsed = 0;
    let geminiParsed = 0;
    let soldUpdated = 0;
    let priceUpdates = 0;

    for (const post of candidates) {
      const cacheKey = `${channel}:${post.messageId}`;
      const isSoldNow = SOLD_CAPTION_REGEX.test(post.rawCaption);
      const editedPrice = extractExplicitPriceETB(post.rawCaption);

      // P10: Content-hash incremental skip + zero-AI caption edit / price-drop detection
      if (!options.force && ai) {
        const dbMatch = dbExisting?.get(post.messageId);
        if (dbMatch && dbMatch.aiExtracted) {
          const hashChanged = dbMatch.contentHash !== post.contentHash;
          const nextStatus: ListingStatus = isSoldNow ? "sold" : dbMatch.status;
          const priceChanged =
            hashChanged &&
            editedPrice !== null &&
            dbMatch.priceETB !== null &&
            editedPrice !== dbMatch.priceETB;
          const nextPrice = priceChanged ? editedPrice : dbMatch.priceETB;

          if (
            hashChanged ||
            nextStatus !== dbMatch.status ||
            post.viewsRaw !== dbMatch.viewsRaw
          ) {
            if (mongo) {
              await markProductStatusAndMeta(
                mongo,
                channel,
                post.messageId,
                {
                  status: nextStatus,
                  priceETB: nextPrice,
                  contentHash: post.contentHash,
                  rawCaption: post.rawCaption,
                  viewsRaw: post.viewsRaw,
                },
                priceChanged ? editedPrice : null
              );
            }
            if (nextStatus === "sold" && dbMatch.status !== "sold") {
              soldUpdated += 1;
            }
            if (priceChanged) {
              priceUpdates += 1;
            }
          }

          const normalizedCat = normalizeCategory(dbMatch.category, dbMatch.subCategory);
          localCache.set(cacheKey, {
            aiExtracted: true,
            extractionMethod:
              dbMatch.extractionMethod === "fast-path" ? "fast-path" : "gemini",
            contentHash: post.contentHash,
            currency: "ETB",
            channel: dbMatch.channel,
            messageId: dbMatch.messageId,
            postUrl: dbMatch.postUrl,
            rawCaption: post.rawCaption,
            postedAt: post.postedAt,
            viewsRaw: post.viewsRaw,
            images: dbMatch.images,
            sourcePhotoCount: dbMatch.sourcePhotoCount,
            isProduct: dbMatch.isProduct,
            postType: normalizePostType(dbMatch.postType),
            title: dbMatch.title,
            category: normalizedCat.category,
            subCategory: normalizedCat.subCategory,
            size: dbMatch.size,
            brand: dbMatch.brand,
            color: dbMatch.color,
            condition: dbMatch.condition,
            priceETB: nextPrice,
            phone: dbMatch.phone,
            location: dbMatch.location,
            organization: dbMatch.organization ?? null,
            deadline: dbMatch.deadline ?? null,
            employmentType: dbMatch.employmentType ?? null,
            applyUrl: dbMatch.applyUrl ?? null,
            status: nextStatus,
          });
          reusedCached += 1;
          continue;
        }

        const localMatch = localCache.get(cacheKey);
        if (localMatch && localMatch.aiExtracted) {
          const hashChanged = localMatch.contentHash !== post.contentHash;
          const nextStatus: ListingStatus = isSoldNow ? "sold" : localMatch.status;
          const priceChanged =
            hashChanged &&
            editedPrice !== null &&
            localMatch.priceETB !== null &&
            editedPrice !== localMatch.priceETB;
          const nextPrice = priceChanged ? editedPrice : localMatch.priceETB;

          if (nextStatus === "sold" && localMatch.status !== "sold") soldUpdated += 1;
          if (priceChanged) priceUpdates += 1;

          const normalizedLocalCat = normalizeCategory(
            localMatch.category,
            localMatch.subCategory
          );
          const updatedLocal: StoredListing = {
            ...localMatch,
            contentHash: post.contentHash,
            currency: "ETB",
            category: normalizedLocalCat.category,
            subCategory: normalizedLocalCat.subCategory,
            rawCaption: post.rawCaption,
            viewsRaw: post.viewsRaw,
            priceETB: nextPrice,
            status: nextStatus,
          };
          localCache.set(cacheKey, updatedLocal);

          if (mongo && shopDoc) {
            await upsertProduct(mongo, {
              shopId: shopDoc._id,
              channel: updatedLocal.channel,
              telegramChannel: updatedLocal.channel,
              messageId: updatedLocal.messageId,
              postUrl: updatedLocal.postUrl,
              title: updatedLocal.title,
              rawCaption: updatedLocal.rawCaption,
              contentHash: post.contentHash,
              extractionMethod: updatedLocal.extractionMethod ?? "gemini",
              category: updatedLocal.category,
              postType: normalizePostType(updatedLocal.postType),
              subCategory: updatedLocal.subCategory,
              size: updatedLocal.size,
              brand: updatedLocal.brand,
              color: updatedLocal.color,
              condition: updatedLocal.condition,
              priceETB: updatedLocal.priceETB,
              currency: "ETB",
              phone: updatedLocal.phone,
              location: updatedLocal.location,
              organization: updatedLocal.organization ?? null,
              deadline: updatedLocal.deadline ?? null,
              employmentType: updatedLocal.employmentType ?? null,
              applyUrl: updatedLocal.applyUrl ?? null,
              images: updatedLocal.images,
              sourcePhotoCount: updatedLocal.sourcePhotoCount,
              status: updatedLocal.status,
              postedAt: updatedLocal.postedAt ? new Date(updatedLocal.postedAt) : null,
              viewsRaw: updatedLocal.viewsRaw,
              aiExtracted: true,
              isProduct: updatedLocal.isProduct,
            });
          }

          reusedCached += 1;
          continue;
        }
      }

      try {
        if (!ai && options.aiOnly) {
          const images = await processListingImages(post, r2, null, webpStats);
          localCache.set(cacheKey, {
            aiExtracted: false,
            contentHash: post.contentHash,
            channel: post.channel,
            messageId: post.messageId,
            postUrl: post.postUrl,
            rawCaption: post.rawCaption,
            postedAt: post.postedAt,
            viewsRaw: post.viewsRaw,
            images,
            sourcePhotoCount: post.photos.length,
          });
          continue;
        }

        // P09: Tier-1 Fast Regex Extraction (0 Gemini tokens) when caption is already rich & explicit
        let extracted: ExtractedListing | null = null;
        let extractionMethod: "gemini" | "fast-path" = "gemini";
        let primaryImageWebp: Buffer | null = null;

        if (!options.aiOnly) {
          const fast = tryFastExtract(post.rawCaption);
          if (fast.matched) {
            extracted = {
              ...fast.listing,
              title: polishListingTitle(fast.listing.title, post.rawCaption, {
                brand: fast.listing.brand,
                category: fast.listing.category,
              }),
            };
            extractionMethod = "fast-path";
          }
        }

        if (!extracted) {
          const preBatched = batchExtractedMap.get(post.messageId);
          if (preBatched) {
            extracted = preBatched;
            extractionMethod = "gemini";
          }
        }

        if (!extracted) {
          if (!ai) {
            const images = await processListingImages(post, r2, null, webpStats);
            localCache.set(cacheKey, {
              aiExtracted: false,
              contentHash: post.contentHash,
              channel: post.channel,
              messageId: post.messageId,
              postUrl: post.postUrl,
              rawCaption: post.rawCaption,
              postedAt: post.postedAt,
              viewsRaw: post.viewsRaw,
              images,
              sourcePhotoCount: post.photos.length,
            });
            continue;
          }

          primaryImageWebp = await fetchPrimaryImageWebp(post, r2);
          extracted = await extractListingWithGemini(ai, post, primaryImageWebp);
          extractionMethod = "gemini";
        }

        if (!extracted.isProduct) {
          continue;
        }

        const images = await processListingImages(
          post,
          r2,
          primaryImageWebp,
          webpStats
        );
        const imageHash = primaryImageWebp
          ? await computeImageDHash(primaryImageWebp)
          : null;

        const storedRecord: StoredListing = {
          aiExtracted: true,
          extractionMethod,
          contentHash: post.contentHash,
          currency: "ETB",
          channel: post.channel,
          messageId: post.messageId,
          postUrl: post.postUrl,
          rawCaption: post.rawCaption,
          postedAt: post.postedAt,
          viewsRaw: post.viewsRaw,
          images,
          sourcePhotoCount: post.photos.length,
          ...extracted,
        };

        localCache.set(cacheKey, storedRecord);

        if (mongo && shopDoc) {
          await upsertProduct(mongo, {
            shopId: shopDoc._id,
            channel: storedRecord.channel,
            telegramChannel: storedRecord.channel,
            messageId: storedRecord.messageId,
            postUrl: storedRecord.postUrl,
            title: storedRecord.title,
            rawCaption: storedRecord.rawCaption,
            contentHash: post.contentHash,
            extractionMethod,
            category: storedRecord.category,
            postType: normalizePostType(storedRecord.postType),
            subCategory: storedRecord.subCategory,
            size: storedRecord.size,
            brand: storedRecord.brand,
            color: storedRecord.color,
            condition: storedRecord.condition,
            priceETB: storedRecord.priceETB,
            currency: "ETB",
            phone: storedRecord.phone,
            location: storedRecord.location,
            organization: storedRecord.organization ?? null,
            deadline: storedRecord.deadline ?? null,
            employmentType: storedRecord.employmentType ?? null,
            applyUrl: storedRecord.applyUrl ?? null,
            images: storedRecord.images,
            ...(imageHash ? { imageHash } : {}),
            sourcePhotoCount: storedRecord.sourcePhotoCount,
            status: storedRecord.status,
            postedAt: storedRecord.postedAt ? new Date(storedRecord.postedAt) : null,
            viewsRaw: storedRecord.viewsRaw,
            aiExtracted: true,
            isProduct: storedRecord.isProduct,
          });
          await dispatchBuyerAlertsForNewProduct(mongo, {
            channel: storedRecord.channel,
            messageId: storedRecord.messageId,
            title: storedRecord.title,
            rawCaption: storedRecord.rawCaption,
            priceETB: storedRecord.priceETB,
            status: storedRecord.status,
            postUrl: storedRecord.postUrl,
          });
        }

        if (extractionMethod === "fast-path") fastPathParsed += 1;
        else geminiParsed += 1;
      } catch (error) {
        const message = error instanceof Error ? error.message : String(error);
        console.error(`[error] @${channel}/${post.messageId}: ${message}`);
        jobErrors.push({ channel, messageId: post.messageId, error: message });
      }
    }

    return {
      channel,
      pagesFetched: scraped.pagesFetched,
      totalPosts: scraped.totalPosts,
      multiPhotoCount: scraped.multiPhotoCount,
      mergedAlbumPhotos: scraped.mergedAlbumPhotos,
      skippedRedirects: 0,
      skippedInactive: false,
      skippedCooldown: false,
      candidatesEvaluated: candidates.length,
      reusedCached,
      fastPathParsed,
      geminiParsed,
      soldUpdated,
      priceUpdates,
    };
  };

  // Prioritize channels queued via /admin Dead-Letter Replay (P57)
  let queuedHandles: string[] = [];
  if (mongo) {
    try {
      const queuedDocs = await mongo.db
        .collection<{ channel: string }>("sync_queue")
        .find({ status: "queued" })
        .sort({ requestedAt: 1 })
        .limit(50)
        .toArray();
      queuedHandles = queuedDocs.map((d) => normalizeHandle(d.channel)).filter(Boolean);
      if (queuedHandles.length > 0) {
        const queuedSet = new Set(queuedHandles);
        channels = [
          ...queuedHandles,
          ...channels.filter((ch) => !queuedSet.has(ch)),
        ];
        console.log(
          `[queue] Prioritizing ${queuedHandles.length} replayed channel(s): ${queuedHandles.join(", ")}`
        );
      }
    } catch {
      // Ignore optional queue read errors
    }
  }

  // Bounded worker pool (default concurrency=1 keeps strict sequential behavior; --concurrency=2..4 scales to 1,000+ channels)
  let nextIdx = 0;
  const workerCount = Math.min(options.concurrency, channels.length);
  await Promise.all(
    Array.from({ length: workerCount }, async (_, workerIdx) => {
      if (workerIdx > 0) await Bun.sleep(workerIdx * 350);
      while (true) {
        const idx = nextIdx;
        nextIdx += 1;
        if (idx >= channels.length) break;
        const ch = channels[idx];
        if (!ch) break;
        summaries[idx] = await processChannel(ch);
      }
    })
  );

  if (mongo && queuedHandles.length > 0) {
    await mongo.db
      .collection("sync_queue")
      .updateMany(
        { channel: { $in: queuedHandles }, status: "queued" },
        { $set: { status: "processed", processedAt: new Date() } }
      )
      .catch(() => undefined);
  }

  // Phase 3: Lightweight multilingual BGE-M3 vector embedding backfill (up to 50 un-embedded products/run)
  if (mongo && process.env.CLOUDFLARE_AI_TOKEN?.trim()) {
    try {
      const pendingVecDocs = await mongo.products
        .find(
          {
            isProduct: { $ne: false },
            archived: { $ne: true },
            embedding: { $exists: false },
          },
          {
            projection: {
              _id: 1,
              title: 1,
              category: 1,
              brand: 1,
              location: 1,
              rawCaption: 1,
            },
          }
        )
        .sort({ postedAt: -1 })
        .limit(50)
        .toArray();

      let embeddedCount = 0;
      for (const batch of chunkItems(pendingVecDocs, 25)) {
        const texts = batch.map((doc) =>
          [
            doc.title ?? "",
            doc.brand ?? "",
            doc.category ?? "",
            doc.location ?? "",
            (doc.rawCaption ?? "").slice(0, 220),
          ]
            .filter(Boolean)
            .join(" | ")
        );
        const vectors = await generateCloudflareEmbeddingsBatch(texts);
        for (let i = 0; i < batch.length; i++) {
          const vec = vectors[i];
          const doc = batch[i];
          if (!vec || !doc?._id) continue;
          await mongo.products.updateOne(
            { _id: doc._id },
            {
              $set: {
                embedding: vec,
                embeddingModel: CLOUDFLARE_EMBEDDING_MODEL,
                updatedAt: new Date(),
              },
            }
          );
          embeddedCount += 1;
        }
      }
      if (embeddedCount > 0) {
        console.log(
          `[embeddings] Indexed ${embeddedCount} multilingual BGE-M3 vectors (${CLOUDFLARE_EMBEDDING_MODEL})`
        );
      }
    } catch (vecErr) {
      console.warn(
        `[embeddings] Vector backfill skipped gracefully:`,
        vecErr instanceof Error ? vecErr.message : String(vecErr)
      );
    }
  }

  const snapshot = Array.from(localCache.values())
    .filter((item) => !inactive.has(item.channel))
    .sort((a, b) => {
      const tsA = a.postedAt ? Date.parse(a.postedAt) : 0;
      const tsB = b.postedAt ? Date.parse(b.postedAt) : 0;
      return tsB - tsA || b.messageId - a.messageId;
    });

  await mkdir(dirname(OUTPUT_PATH), { recursive: true });
  await Bun.write(OUTPUT_PATH, JSON.stringify(snapshot, null, 2));

  const totals = summaries.reduce(
    (acc, s) => ({
      cached: acc.cached + s.reusedCached,
      fastPath: acc.fastPath + s.fastPathParsed,
      gemini: acc.gemini + s.geminiParsed,
      sold: acc.sold + s.soldUpdated,
      priceUpdates: acc.priceUpdates + s.priceUpdates,
      cooldown: acc.cooldown + (s.skippedCooldown ? 1 : 0),
      redirects: acc.redirects + s.skippedRedirects,
    }),
    {
      cached: 0,
      fastPath: 0,
      gemini: 0,
      sold: 0,
      priceUpdates: 0,
      cooldown: 0,
      redirects: 0,
    }
  );

  const finishedAt = new Date();
  if (mongo) {
    await recordSyncJob(mongo, {
      mode: "sync",
      startedAt,
      finishedAt,
      durationMs: finishedAt.getTime() - startedAt.getTime(),
      channelsTargeted: channels.length,
      channelsSkippedCooldown: totals.cooldown,
      channelsSkippedRedirect: totals.redirects,
      cachedReused: totals.cached,
      fastPathParsed: totals.fastPath,
      geminiParsed: totals.gemini,
      soldFlipped: totals.sold,
      priceUpdates: totals.priceUpdates,
      webpUploadedCount: webpStats.uploadedCount,
      webpTotalBytes: webpStats.totalBytes,
      errors: jobErrors.slice(0, 50),
    });

    if (process.env.MEILISEARCH_URL?.trim()) {
      const recentDocs = await mongo.products
        .find({ isProduct: { $ne: false }, archived: { $ne: true } })
        .sort({ updatedAt: -1 })
        .limit(500)
        .toArray();
      await syncProductsToMeilisearch(
        recentDocs.map((d) => ({
          id: `${d.channel}-${d.messageId}`,
          channel: d.channel,
          messageId: d.messageId,
          title: d.title ?? `Listing #${d.messageId}`,
          category: d.category,
          postType: d.postType ?? "product",
          brand: d.brand ?? null,
          location: d.location ?? null,
          size: d.size ?? null,
          priceETB: d.priceETB ?? null,
          status: d.status,
          postedAtTs: d.postedAt ? new Date(d.postedAt).getTime() : 0,
        }))
      );
    }
  }

  console.log("\n=== Per-Channel Summary ===");
  for (const s of summaries) {
    if (s.skippedInactive) {
      console.log(`@${s.channel} | SKIPPED (removed/inactive in MongoDB)`);
      continue;
    }
    if (s.skippedCooldown) {
      console.log(`@${s.channel} | SKIPPED (health cooldown)`);
      continue;
    }
    console.log(
      `@${s.channel} | p=${s.pagesFetched} posts=${s.totalPosts} | multi=${s.multiPhotoCount} merged=${s.mergedAlbumPhotos} | cached=${s.reusedCached} fast=${s.fastPathParsed} gemini=${s.geminiParsed} | sold=${s.soldUpdated} priceEdits=${s.priceUpdates}`
    );
  }

  const totalExtracted = totals.fastPath + totals.gemini;
  const savedPct =
    totalExtracted > 0 ? Math.round((totals.fastPath / totalExtracted) * 100) : 0;
  const avgWebpKB =
    webpStats.uploadedCount > 0
      ? Math.round(webpStats.totalBytes / webpStats.uploadedCount / 1024)
      : 0;

  console.log(
    `\nTelemetry | Duration: ${Math.round((finishedAt.getTime() - startedAt.getTime()) / 1000)}s | Fast-Path saved ${totals.fastPath}/${totalExtracted} AI calls (${savedPct}%) | Cached: ${totals.cached} | New WebP uploads: ${webpStats.uploadedCount}${avgWebpKB ? ` (avg ${avgWebpKB} KB)` : ""}`
  );
  console.log(`Local snapshot has ${snapshot.length} listing(s) at ${OUTPUT_PATH}`);
}

async function main(): Promise<void> {
  const options = parseCliOptions();
  const mongo = await initMongoStore();

  try {
    if (options.cron) {
      console.log(
        `[cron] Starting Telegram Gebeya worker | sync every ${SYNC_INTERVAL_MIN}m | sold re-poll every ${REPOLL_INTERVAL_HOURS}h`
      );

      let running = false;
      const safeRun = async (label: string, fn: () => Promise<void>) => {
        if (running) {
          console.log(`[cron] Skipping ${label} — previous run still in progress`);
          return;
        }
        running = true;
        try {
          console.log(`\n[cron] Running ${label} at ${new Date().toISOString()}`);
          await fn();
        } catch (err) {
          console.error(`[cron] ${label} failed:`, err);
        } finally {
          running = false;
        }
      };

      await safeRun("initial sync", () => runSyncPass(mongo, options));

      const syncTimer = setInterval(
        () => void safeRun("scheduled sync", () => runSyncPass(mongo, options)),
        SYNC_INTERVAL_MIN * 60 * 1000
      );
      const repollTimer = setInterval(
        () => void safeRun("sold re-poll", () => runRepollSoldPass(mongo, options.cliChannels)),
        REPOLL_INTERVAL_HOURS * 60 * 60 * 1000
      );

      const shutdown = async () => {
        console.log("\n[cron] Shutting down cleanly...");
        clearInterval(syncTimer);
        clearInterval(repollTimer);
        if (mongo) await mongo.close();
        process.exit(0);
      };

      process.on("SIGINT", () => void shutdown());
      process.on("SIGTERM", () => void shutdown());
      return;
    }

    if (options.repollSold) {
      await runRepollSoldPass(mongo, options.cliChannels);
    } else {
      await runSyncPass(mongo, options);
    }
  } finally {
    if (!options.cron && mongo) {
      await mongo.close();
    }
  }
}

if (import.meta.main) {
  main().catch((error) => {
    console.error("Fatal ingest error:", error);
    process.exit(1);
  });
}
