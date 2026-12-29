import { mkdir, readFile } from "node:fs/promises";
import { dirname, join } from "node:path";
import { S3Client } from "bun";
import { GoogleGenAI } from "@google/genai";
import * as cheerio from "cheerio";
import sharp from "sharp";
import { DEFAULT_CHANNELS } from "./channels";
import {
  getActiveShopHandles,
  getExistingProductsMap,
  getInactiveShopHandles,
  initMongoStore,
  markProductStatusAndMeta,
  upsertProduct,
  upsertShop,
  type MongoStore,
} from "./db";
import {
  CATEGORIES,
  normalizeAddisLocation,
  normalizeCategory,
  normalizePhoneET,
  sanitizePriceETB,
  type Category,
  type Condition,
  type ListingStatus,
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
const SOLD_CAPTION_REGEX = /sold\s*out|\bsold\b|ተሽጧል|ተሸጧል/i;

interface ScrapedPost {
  channel: string;
  messageId: number;
  postUrl: string;
  rawCaption: string;
  postedAt: string | null;
  viewsRaw: string | null;
  photos: string[];
}

interface ChannelScrapeResult {
  channel: string;
  channelName: string;
  channelBio: string | null;
  skippedRedirect: boolean;
  totalPosts: number;
  multiPhotoCount: number;
  mergedAlbumPhotos: number;
  posts: ScrapedPost[];
}

interface ExtractedListing {
  isProduct: boolean;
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
  status: ListingStatus;
}

interface StoredListing extends ExtractedListing {
  aiExtracted: true;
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

interface ChannelSummary {
  channel: string;
  totalPosts: number;
  multiPhotoCount: number;
  mergedAlbumPhotos: number;
  skippedRedirects: number;
  skippedInactive: boolean;
  candidatesEvaluated: number;
  reusedCached: number;
  parsedListings: number;
  soldUpdated: number;
}

const LISTING_SCHEMA = {
  type: "object",
  properties: {
    isProduct: { type: "boolean" },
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
    status: {
      type: "string",
      enum: ["available", "sold"],
    },
  },
  required: [
    "isProduct",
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
    "status",
  ],
  additionalProperties: false,
} as const;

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

function normalizeHandle(raw: string): string {
  const cleaned = raw
    .trim()
    .replace(/^https?:\/\/(?:www\.)?t\.me\//i, "")
    .replace(/^t\.me\//i, "")
    .replace(/^\/?s\//i, "")
    .replace(/^@+/, "");

  const handle = cleaned.split(/[/?#]/)[0]?.trim() ?? "";
  return handle.toLowerCase();
}

function extractBackgroundImageUrl(style: string | undefined): string | null {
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

/**
 * Merges adjacent captionless photo-only posts posted in the same 3s burst
 * into their companion captioned product post to form one carousel.
 */
function mergeAdjacentAlbums(oldestFirstPosts: ScrapedPost[]): {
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
      }
      pendingCaptionlessPhotos = [];
    } else if (post.rawCaption.length > 0) {
      pendingCaptionlessPhotos = [];
    }

    merged.push(post);
  }

  return { posts: merged, mergedAlbumPhotos };
}

async function scrapeChannel(channel: string): Promise<ChannelScrapeResult> {
  const url = `https://t.me/s/${channel}`;
  const response = await fetch(url, {
    redirect: "manual",
    headers: {
      "User-Agent": USER_AGENT,
      Accept: "text/html,application/xhtml+xml",
    },
  });

  if (response.status >= 300 && response.status < 400) {
    const location = response.headers.get("location") ?? "unknown";
    console.warn(
      `[skip] @${channel}: received HTTP ${response.status} redirect to ${location} (private channel or invalid handle)`
    );
    return {
      channel,
      channelName: `@${channel}`,
      channelBio: null,
      skippedRedirect: true,
      totalPosts: 0,
      multiPhotoCount: 0,
      mergedAlbumPhotos: 0,
      posts: [],
    };
  }

  if (!response.ok) {
    console.warn(`[warn] @${channel}: HTTP ${response.status} ${response.statusText}`);
    return {
      channel,
      channelName: `@${channel}`,
      channelBio: null,
      skippedRedirect: false,
      totalPosts: 0,
      multiPhotoCount: 0,
      mergedAlbumPhotos: 0,
      posts: [],
    };
  }

  const html = await response.text();
  const $ = cheerio.load(html);

  const channelName =
    $(".tgme_channel_info_header_title").first().text().trim() ||
    $(".tgme_channel_name").first().text().trim() ||
    `@${channel}`;

  const $bio = $(".tgme_channel_info_description").first().clone();
  $bio.find("br").replaceWith("\n");
  const channelBio = $bio.text().trim() || null;

  const rawPosts: ScrapedPost[] = [];

  $(".tgme_widget_message[data-post]").each((_, el) => {
    const $msg = $(el);
    const dataPost = $msg.attr("data-post")?.trim();
    if (!dataPost) return;

    const slashIdx = dataPost.indexOf("/");
    if (slashIdx === -1) return;

    const messageId = Number.parseInt(dataPost.slice(slashIdx + 1), 10);
    if (!Number.isFinite(messageId)) return;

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

    rawPosts.push({
      channel,
      messageId,
      postUrl: `https://t.me/${channel}/${messageId}`,
      rawCaption,
      postedAt,
      viewsRaw,
      photos: photos.slice(0, MAX_PHOTOS_PER_LISTING),
    });
  });

  const { posts, mergedAlbumPhotos } = mergeAdjacentAlbums(rawPosts);
  const multiPhotoCount = posts.filter((p) => p.photos.length > 1).length;

  // Telegram web preview renders oldest-first; reverse to newest-first.
  posts.reverse();

  return {
    channel,
    channelName,
    channelBio,
    skippedRedirect: false,
    totalPosts: rawPosts.length,
    multiPhotoCount,
    mergedAlbumPhotos,
    posts,
  };
}

function isProductCandidate(post: ScrapedPost): boolean {
  return (
    post.photos.length > 0 &&
    post.rawCaption.length > 0 &&
    CANDIDATE_MARKER_REGEX.test(post.rawCaption)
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
    `You extract structured marketplace product listings from an Ethiopian Telegram shopping channel (@${post.channel}) for Telegram Gebeya.`,
    "Channels can sell ANY product vertical: phones, electronics/laptops, fashion/thrift clothing, shoes/sneakers, furniture, home goods, cosmetics, cars/auto, or toys.",
    "Captions are in Amharic, English, or mixed, and often minimalist (sometimes only a price like '👑1800' or 'Size/ XL Price 1000').",
    "Use BOTH the attached product photo and the caption to return JSON strictly matching the schema.",
    "Rules:",
    "- isProduct: true if the photo shows a physical product for sale (even if the caption is just a price like '👑1800' or a size/spec); false only for text-only announcements, giveaways, or non-product promos.",
    "- title: concise, specific English product title describing the visible item (e.g. 'iPhone 13 Pro 256GB', 'Puma Black Bomber Jacket', 'L-Shaped Velvet Sofa', 'Adidas Campus Sneakers'). Never write generic 'Product' or 'Clothing item' if visible.",
    "- category: classify into phones, electronics, fashion, shoes, furniture, cosmetics, cars, toys, home, or other.",
    "- subCategory: short lowercase subtype (e.g. 'jacket', 'sneakers', 'iphone', 'laptop', 'sofa', 'perfume', 'pants', 'dress', 'bag', 'toy'), else null.",
    "- size: clothing/shoe size, storage capacity (e.g. '256GB'), or dimensions if stated, else null.",
    "- brand: brand name from caption or clearly visible logo/label in photo, else null.",
    "- color: primary visible color in English from the photo or caption, else null.",
    '- condition: "new" if brand new/sealed/boxed/አዲስ, "thrift" if bonda/thrift/ቦንዳ, "used" if secondhand electronics/furniture/cars, else "unknown".',
    "- priceETB: numeric price in Ethiopian Birr (standalone 3-7 digit price numbers like '👑1800' or '45,000' are ETB prices; strip currency words and commas; NEVER return a phone number as price), else null.",
    "- phone: Ethiopian phone number if present (e.g. 09..., 07..., +251...), else null.",
    "- location: Addis Ababa neighborhood or shop location if mentioned (e.g. Bole, Megenagna, Piassa, Merkato, CMC, 22, Sarbet, Gerji, Jemo), else null.",
    '- status: "sold" if caption mentions sold, sold out, ተሽጧል, or ተሸጧል; otherwise "available".',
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
      const { category, subCategory } = normalizeCategory(
        parsed.category,
        parsed.subCategory
      );

      return {
        ...parsed,
        category,
        subCategory,
        priceETB: sanitizePriceETB(parsed.priceETB),
        phone: normalizePhoneET(parsed.phone),
        location: normalizeAddisLocation(parsed.location, post.rawCaption),
        status: SOLD_CAPTION_REGEX.test(post.rawCaption) ? "sold" : parsed.status,
      };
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
  precompressedFirstWebp: Buffer | null = null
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

    await s3File.write(webpBuffer, { type: "image/webp" });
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

  return { force, repollSold, cron, cliChannels };
}

async function resolveTargetChannels(
  mongo: MongoStore | null,
  cliChannels: string[] | null
): Promise<{ channels: string[]; inactive: Set<string> }> {
  const inactive = mongo ? await getInactiveShopHandles(mongo) : new Set<string>();

  if (cliChannels && cliChannels.length > 0) {
    return { channels: Array.from(new Set(cliChannels)), inactive };
  }

  const base = DEFAULT_CHANNELS.map(normalizeHandle).filter(Boolean);
  const dbHandles = mongo ? await getActiveShopHandles(mongo) : [];
  const merged = Array.from(new Set([...base, ...dbHandles]));

  return { channels: merged, inactive };
}

async function runRepollSoldPass(
  mongo: MongoStore | null,
  cliChannels: string[] | null
): Promise<void> {
  const { channels, inactive } = await resolveTargetChannels(mongo, cliChannels);
  const localCache = await loadLocalCache();
  let totalSoldUpdated = 0;

  console.log(
    `\n[repoll-sold] Checking latest posts across ${channels.length} channel(s) | MongoDB: ${mongo ? "ON" : "OFF"}`
  );

  for (const channel of channels) {
    if (inactive.has(channel)) {
      continue;
    }

    const scraped = await scrapeChannel(channel);
    if (scraped.skippedRedirect) continue;

    const dbExisting = mongo ? await getExistingProductsMap(mongo, channel) : null;
    let channelUpdated = 0;

    for (const post of scraped.posts) {
      const isSoldNow = SOLD_CAPTION_REGEX.test(post.rawCaption);
      const cacheKey = `${channel}:${post.messageId}`;

      if (mongo && dbExisting) {
        const existing = dbExisting.get(post.messageId);
        if (existing) {
          const needsStatusFlip = isSoldNow && existing.status !== "sold";
          const needsMetaRefresh =
            post.viewsRaw !== existing.viewsRaw || post.rawCaption !== existing.rawCaption;
          if (needsStatusFlip || needsMetaRefresh) {
            await markProductStatusAndMeta(mongo, channel, post.messageId, {
              ...(needsStatusFlip ? { status: "sold" } : {}),
              rawCaption: post.rawCaption,
              viewsRaw: post.viewsRaw,
            });
            if (needsStatusFlip) {
              channelUpdated += 1;
              totalSoldUpdated += 1;
            }
          }
        }
      }

      const cached = localCache.get(cacheKey);
      if (cached) {
        cached.rawCaption = post.rawCaption;
        cached.viewsRaw = post.viewsRaw;
        if (cached.aiExtracted && isSoldNow && cached.status !== "sold") {
          cached.status = "sold";
          if (!mongo) {
            channelUpdated += 1;
            totalSoldUpdated += 1;
          }
        }
      }
    }

    if (channelUpdated > 0) {
      console.log(`[repoll-sold] @${channel}: marked ${channelUpdated} listing(s) as SOLD`);
    }
  }

  if (localCache.size > 0) {
    await mkdir(dirname(OUTPUT_PATH), { recursive: true });
    await Bun.write(OUTPUT_PATH, JSON.stringify(Array.from(localCache.values()), null, 2));
  }

  console.log(`[repoll-sold] Done. Newly marked sold: ${totalSoldUpdated}`);
}

async function runSyncPass(
  mongo: MongoStore | null,
  options: { force: boolean; cliChannels: string[] | null }
): Promise<void> {
  const { channels, inactive } = await resolveTargetChannels(mongo, options.cliChannels);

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
  const r2Status = r2 ? "ON" : "OFF";
  const dbStatus = mongo ? "ON" : "OFF (local JSON)";

  console.log(
    `BondaSync Ingest | AI: ${aiStatus} | R2: ${r2Status} | MongoDB: ${dbStatus}${options.force ? " | FORCE" : ""}`
  );
  console.log(`Channels (${channels.length}): ${channels.join(", ")}\n`);

  const localCache = await loadLocalCache();
  const summaries: ChannelSummary[] = [];

  for (const channel of channels) {
    if (inactive.has(channel)) {
      console.log(`[skip] @${channel}: marked inactive/removed in MongoDB`);
      summaries.push({
        channel,
        totalPosts: 0,
        multiPhotoCount: 0,
        mergedAlbumPhotos: 0,
        skippedRedirects: 0,
        skippedInactive: true,
        candidatesEvaluated: 0,
        reusedCached: 0,
        parsedListings: 0,
        soldUpdated: 0,
      });
      continue;
    }

    const scraped = await scrapeChannel(channel);

    if (scraped.skippedRedirect) {
      summaries.push({
        channel,
        totalPosts: 0,
        multiPhotoCount: 0,
        mergedAlbumPhotos: 0,
        skippedRedirects: 1,
        skippedInactive: false,
        candidatesEvaluated: 0,
        reusedCached: 0,
        parsedListings: 0,
        soldUpdated: 0,
      });
      continue;
    }

    const latestMessageId = scraped.posts[0]?.messageId ?? null;
    const shopDoc = mongo
      ? await upsertShop(mongo, {
          channel,
          name: scraped.channelName,
          bio: scraped.channelBio,
          lastMessageId: latestMessageId,
        })
      : null;

    const dbExisting = mongo ? await getExistingProductsMap(mongo, channel) : null;

    const candidates = scraped.posts
      .filter(isProductCandidate)
      .slice(0, MAX_CANDIDATES_PER_CHANNEL);

    let reusedCached = 0;
    let parsedListings = 0;
    let soldUpdated = 0;

    for (const post of candidates) {
      const cacheKey = `${channel}:${post.messageId}`;
      const isSoldNow = SOLD_CAPTION_REGEX.test(post.rawCaption);

      // Fast incremental path: reuse existing AI-extracted item unless --force is set.
      if (!options.force && ai) {
        const dbMatch = dbExisting?.get(post.messageId);
        if (dbMatch && dbMatch.aiExtracted) {
          const nextStatus: ListingStatus = isSoldNow ? "sold" : dbMatch.status;
          if (
            nextStatus !== dbMatch.status ||
            post.viewsRaw !== dbMatch.viewsRaw ||
            post.rawCaption !== dbMatch.rawCaption
          ) {
            if (mongo) {
              await markProductStatusAndMeta(mongo, channel, post.messageId, {
                status: nextStatus,
                rawCaption: post.rawCaption,
                viewsRaw: post.viewsRaw,
              });
            }
            if (nextStatus === "sold" && dbMatch.status !== "sold") {
              soldUpdated += 1;
            }
          }

          const normalizedCat = normalizeCategory(dbMatch.category, dbMatch.subCategory);
          localCache.set(cacheKey, {
            aiExtracted: true,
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
            title: dbMatch.title,
            category: normalizedCat.category,
            subCategory: normalizedCat.subCategory,
            size: dbMatch.size,
            brand: dbMatch.brand,
            color: dbMatch.color,
            condition: dbMatch.condition,
            priceETB: dbMatch.priceETB,
            phone: dbMatch.phone,
            location: dbMatch.location,
            status: nextStatus,
          });
          reusedCached += 1;
          continue;
        }

        const localMatch = localCache.get(cacheKey);
        if (localMatch && localMatch.aiExtracted) {
          const nextStatus: ListingStatus = isSoldNow ? "sold" : localMatch.status;
          if (nextStatus === "sold" && localMatch.status !== "sold") {
            soldUpdated += 1;
          }
          const normalizedLocalCat = normalizeCategory(
            localMatch.category,
            localMatch.subCategory
          );
          const updatedLocal: StoredListing = {
            ...localMatch,
            currency: "ETB",
            category: normalizedLocalCat.category,
            subCategory: normalizedLocalCat.subCategory,
            rawCaption: post.rawCaption,
            viewsRaw: post.viewsRaw,
            status: nextStatus,
          };
          localCache.set(cacheKey, updatedLocal);

          // If MongoDB was just connected, seed it from local cache without re-spending Gemini tokens!
          if (mongo && shopDoc) {
            await upsertProduct(mongo, {
              shopId: shopDoc._id,
              channel: updatedLocal.channel,
              telegramChannel: updatedLocal.channel,
              messageId: updatedLocal.messageId,
              postUrl: updatedLocal.postUrl,
              title: updatedLocal.title,
              rawCaption: updatedLocal.rawCaption,
              category: updatedLocal.category,
              subCategory: updatedLocal.subCategory,
              size: updatedLocal.size,
              brand: updatedLocal.brand,
              color: updatedLocal.color,
              condition: updatedLocal.condition,
              priceETB: updatedLocal.priceETB,
              currency: "ETB",
              phone: updatedLocal.phone,
              location: updatedLocal.location,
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
        if (!ai) {
          const images = await processListingImages(post, r2);
          localCache.set(cacheKey, {
            aiExtracted: false,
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

        const primaryImageWebp = await fetchPrimaryImageWebp(post, r2);
        const extracted = await extractListingWithGemini(ai, post, primaryImageWebp);
        if (!extracted.isProduct) {
          continue;
        }

        const images = await processListingImages(post, r2, primaryImageWebp);

        const storedRecord: StoredListing = {
          aiExtracted: true,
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
            category: storedRecord.category,
            subCategory: storedRecord.subCategory,
            size: storedRecord.size,
            brand: storedRecord.brand,
            color: storedRecord.color,
            condition: storedRecord.condition,
            priceETB: storedRecord.priceETB,
            currency: "ETB",
            phone: storedRecord.phone,
            location: storedRecord.location,
            images: storedRecord.images,
            sourcePhotoCount: storedRecord.sourcePhotoCount,
            status: storedRecord.status,
            postedAt: storedRecord.postedAt ? new Date(storedRecord.postedAt) : null,
            viewsRaw: storedRecord.viewsRaw,
            aiExtracted: true,
            isProduct: storedRecord.isProduct,
          });
        }

        parsedListings += 1;
      } catch (error) {
        const message = error instanceof Error ? error.message : String(error);
        console.error(`[error] @${channel}/${post.messageId}: ${message}`);
      }
    }

    summaries.push({
      channel,
      totalPosts: scraped.totalPosts,
      multiPhotoCount: scraped.multiPhotoCount,
      mergedAlbumPhotos: scraped.mergedAlbumPhotos,
      skippedRedirects: 0,
      skippedInactive: false,
      candidatesEvaluated: candidates.length,
      reusedCached,
      parsedListings,
      soldUpdated,
    });
  }

  // Sort merged local snapshot newest-first and remove any inactive shops from snapshot
  const snapshot = Array.from(localCache.values())
    .filter((item) => !inactive.has(item.channel))
    .sort((a, b) => {
      const tsA = a.postedAt ? Date.parse(a.postedAt) : 0;
      const tsB = b.postedAt ? Date.parse(b.postedAt) : 0;
      return tsB - tsA || b.messageId - a.messageId;
    });

  await mkdir(dirname(OUTPUT_PATH), { recursive: true });
  await Bun.write(OUTPUT_PATH, JSON.stringify(snapshot, null, 2));

  console.log("\n=== Per-Channel Summary ===");
  for (const s of summaries) {
    if (s.skippedInactive) {
      console.log(`@${s.channel} | SKIPPED (removed/inactive in MongoDB)`);
      continue;
    }
    console.log(
      `@${s.channel} | posts=${s.totalPosts} | multiPhoto=${s.multiPhotoCount} | mergedAlbums=${s.mergedAlbumPhotos} | redirects=${s.skippedRedirects} | cached=${s.reusedCached} | newParsed=${s.parsedListings} | soldFlipped=${s.soldUpdated} | AI=${ai ? "ON" : "OFF"} | R2=${r2Status} | DB=${mongo ? "ON" : "OFF"}`
    );
  }
  console.log(`\nLocal snapshot has ${snapshot.length} listing(s) at ${OUTPUT_PATH}`);
}

async function main(): Promise<void> {
  const options = parseCliOptions();
  const mongo = await initMongoStore();

  try {
    if (options.cron) {
      console.log(
        `[cron] Starting BondaSync worker | sync every ${SYNC_INTERVAL_MIN}m | sold re-poll every ${REPOLL_INTERVAL_HOURS}h`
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

main().catch((error) => {
  console.error("Fatal ingest error:", error);
  process.exit(1);
});
