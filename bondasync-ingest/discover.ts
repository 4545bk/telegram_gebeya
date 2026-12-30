import { mkdir, readFile } from "node:fs/promises";
import { dirname, join } from "node:path";
import * as cheerio from "cheerio";
import { DEFAULT_CHANNELS } from "./channels";
import { initMongoStore } from "./db";
import { normalizeHandle } from "./index";

const USER_AGENT =
  "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36";

const COMMERCE_REGEX =
  /\d{3,}|birr|br\b|etb|ብር|price|ዋጋ|size|sold|ተሽጧል|iphone|samsung|sofa|toyota|bonda|thrift/i;

const SPAM_BLOCK_REGEX =
  /\b(?:1xbet|betking|betway|habeshabet|vamosbet|casino|aviator|jackpot|betting\s*tips?|fixed\s*match|forex\s*signal|usdt\s*pump|guaranteed\s*profit|double\s*your\s*money|adult\s*18\+|xxx|porn|nude|escort)\b/i;

const SECTOR_PATTERNS: Array<{
  sector:
    | "job"
    | "opportunity"
    | "real_estate"
    | "fitness"
    | "service"
    | "event"
    | "education"
    | "product";
  pattern: RegExp;
  requiresPhotos: boolean;
}> = [
  {
    sector: "job",
    pattern:
      /\b(?:vacancy|vacancies|hiring|job\s*opening|career|careers|salary|apply\s*now|full[\s-]?time|part[\s-]?time|remote\s*job)\b|ስራ|ቅጥር|ክፍት\s*የስራ/i,
    requiresPhotos: false,
  },
  {
    sector: "opportunity",
    pattern:
      /\b(?:scholarship|fellowship|grant|internship|fully\s*funded|bootcamp|youth\s*opportunity|exchange\s*program)\b|ስኮላርሺፕ|ነፃ\s*ትምህርት/i,
    requiresPhotos: false,
  },
  {
    sector: "real_estate",
    pattern:
      /\b(?:apartment|condominium|villa|real\s*estate|for\s*rent|for\s*sale|bedroom|studio\s*for\s*rent|house\s*rent)\b|የሚከራይ|አፓርታማ|ቤት\s*ኪራይ/i,
    requiresPhotos: false,
  },
  {
    sector: "fitness",
    pattern:
      /\b(?:gym|fitness|workout|crossfit|pilates|personal\s*trainer|aerobics|bodybuilding)\b|ጂም|ስፖርት/i,
    requiresPhotos: false,
  },
  {
    sector: "event",
    pattern:
      /\b(?:concert|festival|ticket|tickets|expo|conference|bazaar|live\s*show|meetup)\b|ኮንሰርት|ቲኬት/i,
    requiresPhotos: false,
  },
  {
    sector: "education",
    pattern:
      /\b(?:course|training|tutorial|ielts|toefl|sat\s*prep|coding\s*class|certificate\s*program)\b|ኮርስ|ስልጠና/i,
    requiresPhotos: false,
  },
  {
    sector: "service",
    pattern:
      /\b(?:plumbing|electrician|cleaning\s*service|repair\s*service|catering|photography|delivery\s*service|car\s*rental)\b|አገልግሎት|ጥገና/i,
    requiresPhotos: false,
  },
  {
    sector: "product",
    pattern: COMMERCE_REGEX,
    requiresPhotos: true,
  },
];

const IGNORED_HANDLES = new Set([
  "share",
  "addstickers",
  "joinchat",
  "proxy",
  "socks",
  "telegram",
  "botfather",
  "admin",
  "support",
  "contact",
  "inbox",
  "channel",
]);

export type DiscoveredSector =
  | "product"
  | "job"
  | "opportunity"
  | "real_estate"
  | "fitness"
  | "service"
  | "event"
  | "education";

export interface DiscoveredChannelCandidate {
  channel: string;
  name: string;
  bio: string | null;
  subscribersRaw: string | null;
  sector: DiscoveredSector;
  qualityScore: number;
  totalPosts: number;
  photoPosts: number;
  commercePosts: number;
  commerceScore: number;
  discoveredFrom: string[];
  discoveredAt: string;
}

export interface ChannelClassificationResult {
  accepted: boolean;
  sector: DiscoveredSector;
  qualityScore: number;
  relevantPosts: number;
  rejectedReason: string | null;
}

export function classifyDiscoveredChannel(input: {
  channel: string;
  name: string;
  bio: string | null;
  captions: string[];
  totalPosts: number;
  photoPosts: number;
}): ChannelClassificationResult {
  const headerBlob = `${input.channel} ${input.name} ${input.bio ?? ""}`;
  if (SPAM_BLOCK_REGEX.test(headerBlob)) {
    return {
      accepted: false,
      sector: "product",
      qualityScore: 0,
      relevantPosts: 0,
      rejectedReason: "spam_or_prohibited",
    };
  }

  let spamCaptions = 0;
  for (const cap of input.captions) {
    if (SPAM_BLOCK_REGEX.test(cap)) spamCaptions += 1;
  }
  if (input.totalPosts > 0 && spamCaptions / input.totalPosts >= 0.2) {
    return {
      accepted: false,
      sector: "product",
      qualityScore: 0,
      relevantPosts: 0,
      rejectedReason: "spam_captions",
    };
  }

  if (input.totalPosts < 3) {
    return {
      accepted: false,
      sector: "product",
      qualityScore: 0,
      relevantPosts: 0,
      rejectedReason: "too_few_posts",
    };
  }

  let bestSector: DiscoveredSector = "product";
  let bestScore = 0;
  let bestHits = 0;
  let bestRequiresPhotos = true;

  for (const rule of SECTOR_PATTERNS) {
    const headerBonus = rule.pattern.test(headerBlob) ? 2 : 0;
    let hits = 0;
    for (const cap of input.captions) {
      if (cap.trim().length > 0 && rule.pattern.test(cap)) {
        hits += 1;
      }
    }
    const weighted = hits + headerBonus;
    if (weighted > bestScore) {
      bestScore = weighted;
      bestSector = rule.sector;
      bestHits = hits;
      bestRequiresPhotos = rule.requiresPhotos;
    }
  }

  if (bestRequiresPhotos && input.photoPosts < 3) {
    return {
      accepted: false,
      sector: bestSector,
      qualityScore: 0,
      relevantPosts: bestHits,
      rejectedReason: "insufficient_photos",
    };
  }

  const ratioPct = Math.round((bestHits / input.totalPosts) * 100);
  const qualityScore = Math.min(100, ratioPct + (bestScore > bestHits ? 12 : 0));

  if (bestHits < 2 || qualityScore < 20) {
    return {
      accepted: false,
      sector: bestSector,
      qualityScore,
      relevantPosts: bestHits,
      rejectedReason: "low_relevance",
    };
  }

  return {
    accepted: true,
    sector: bestSector,
    qualityScore,
    relevantPosts: bestHits,
    rejectedReason: null,
  };
}

export function extractCandidateHandlesFromText(text: string): string[] {
  const found = new Set<string>();
  const urlMatches = text.matchAll(/(?:https?:\/\/)?(?:www\.)?t\.me\/(?:s\/)?([a-z0-9_]{4,48})/gi);
  for (const m of urlMatches) {
    const h = normalizeHandle(m[1] ?? "");
    if (isPlausibleChannelHandle(h)) found.add(h);
  }

  const mentionMatches = text.matchAll(/(?<![a-z0-9_])@([a-z][a-z0-9_]{3,47})/gi);
  for (const m of mentionMatches) {
    const h = normalizeHandle(m[1] ?? "");
    if (isPlausibleChannelHandle(h)) found.add(h);
  }

  return Array.from(found);
}

function isPlausibleChannelHandle(handle: string): boolean {
  if (!/^[a-z][a-z0-9_]{3,47}$/.test(handle)) return false;
  if (IGNORED_HANDLES.has(handle)) return false;
  if (handle.endsWith("bot") || handle.endsWith("_bot")) return false;
  if (SPAM_BLOCK_REGEX.test(handle)) return false;
  return true;
}

async function probePublicChannel(
  channel: string,
  discoveredFrom: string[]
): Promise<DiscoveredChannelCandidate | null> {
  const res = await fetch(`https://t.me/s/${channel}`, {
    redirect: "manual",
    headers: { "User-Agent": USER_AGENT },
  });

  if (res.status >= 300 && res.status < 400) return null;
  if (!res.ok) return null;

  const html = await res.text();
  const $ = cheerio.load(html);

  const name =
    $(".tgme_channel_info_header_title").first().text().trim() || `@${channel}`;
  const bio = $(".tgme_channel_info_description").first().text().trim() || null;
  const subscribersRaw =
    $(".tgme_channel_info_counter .counter_value").first().text().trim() || null;

  let totalPosts = 0;
  let photoPosts = 0;
  const captions: string[] = [];

  $(".tgme_widget_message[data-post]").each((_, el) => {
    totalPosts += 1;
    const $msg = $(el);
    const hasPhoto = $msg.find(".tgme_widget_message_photo_wrap").length > 0;
    const text = $msg.find(".tgme_widget_message_text").first().text().trim();
    if (hasPhoto) photoPosts += 1;
    captions.push(text);
  });

  const classified = classifyDiscoveredChannel({
    channel,
    name,
    bio,
    captions,
    totalPosts,
    photoPosts,
  });

  if (!classified.accepted) {
    return null;
  }

  return {
    channel,
    name,
    bio,
    subscribersRaw,
    sector: classified.sector,
    qualityScore: classified.qualityScore,
    totalPosts,
    photoPosts,
    commercePosts: classified.relevantPosts,
    commerceScore: classified.qualityScore,
    discoveredFrom: discoveredFrom.slice(0, 5),
    discoveredAt: new Date().toISOString(),
  };
}

async function main() {
  const limitArg = process.argv.find((a) => a.startsWith("--limit="));
  const maxProbes = limitArg
    ? Math.max(5, Math.min(100, Number.parseInt(limitArg.slice(8), 10) || 25))
    : 25;

  const mongo = await initMongoStore();
  const known = new Set(DEFAULT_CHANNELS.map(normalizeHandle));
  const candidateSources = new Map<string, Set<string>>();

  const collect = (sourceChannel: string, text: string | null | undefined) => {
    if (!text) return;
    for (const handle of extractCandidateHandlesFromText(text)) {
      if (known.has(handle) || handle === sourceChannel) continue;
      const set = candidateSources.get(handle) ?? new Set<string>();
      set.add(sourceChannel);
      candidateSources.set(handle, set);
    }
  };

  try {
    if (mongo) {
      const [shops, products] = await Promise.all([
        mongo.shops
          .find({}, { projection: { telegramHandle: 1, bio: 1 } })
          .toArray(),
        mongo.products
          .find({}, { projection: { channel: 1, rawCaption: 1 } })
          .limit(2000)
          .toArray(),
      ]);

      for (const s of shops) known.add(s.telegramHandle.toLowerCase());
      for (const s of shops) collect(s.telegramHandle.toLowerCase(), s.bio);
      for (const p of products) collect(p.channel.toLowerCase(), p.rawCaption);
    } else {
      const localPath = join(import.meta.dir, "data", "listings.json");
      const raw = await readFile(localPath, "utf-8");
      const list = JSON.parse(raw) as Array<{ channel: string; rawCaption?: string }>;
      for (const item of list) {
        known.add(item.channel.toLowerCase());
        collect(item.channel.toLowerCase(), item.rawCaption);
      }
    }

    const toProbe = Array.from(candidateSources.entries())
      .sort((a, b) => b[1].size - a[1].size)
      .slice(0, maxProbes);

    console.log(
      `[discover] Found ${candidateSources.size} referenced handle(s); probing top ${toProbe.length}...`
    );

    const verified: DiscoveredChannelCandidate[] = [];
    for (const [handle, sources] of toProbe) {
      try {
        const result = await probePublicChannel(handle, Array.from(sources));
        if (result) {
          verified.push(result);
          console.log(
            `  [+] @${result.channel} [${result.sector}] (${result.name}) | quality=${result.qualityScore}% (${result.commercePosts}/${result.totalPosts}) | subs=${result.subscribersRaw ?? "?"}`
          );
          if (mongo) {
            await mongo.db.collection("discovered_channels").updateOne(
              { channel: result.channel },
              { $set: result },
              { upsert: true }
            );
          }
        }
      } catch {
        // Ignore transient probe failures
      }
      await Bun.sleep(300);
    }

    const outPath = join(import.meta.dir, "data", "discovered-channels.json");
    await mkdir(dirname(outPath), { recursive: true });
    await Bun.write(outPath, JSON.stringify(verified, null, 2));
    console.log(
      `[discover] Done. Verified ${verified.length} multi-sector Ethiopian channel(s) -> ${outPath}`
    );
  } finally {
    if (mongo) await mongo.close();
  }
}

if (import.meta.main) {
  main().catch((err) => {
    console.error("[discover] Fatal error:", err);
    process.exit(1);
  });
}
