import {
  loadCatalog,
  loadCatalogEmbeddings,
  stripClientItem,
  type CatalogItem,
  type Category,
  type PostType,
} from "./listings";
import { parseViewsCount } from "./search";
import { cosineSimilarity } from "./semantic";
import type { TasteProfile } from "./taste";

/**
 * Stage 3: Computes an L2-normalized centroid vector across a buyer's recently viewed/saved
 * item embeddings so the `For You` feed learns subtle style/model preferences automatically.
 */
export function computeCentroidVector(vectors: number[][]): number[] | null {
  const valid = vectors.filter((v) => Array.isArray(v) && v.length > 0);
  if (valid.length === 0) return null;
  const dims = valid[0]!.length;
  const sum = new Array<number>(dims).fill(0);
  let count = 0;

  for (const vec of valid) {
    if (vec.length !== dims) continue;
    count += 1;
    for (let i = 0; i < dims; i += 1) {
      sum[i] += vec[i]!;
    }
  }
  if (count === 0) return null;

  let normSq = 0;
  for (let i = 0; i < dims; i += 1) {
    sum[i] /= count;
    normSq += sum[i]! * sum[i]!;
  }
  const norm = Math.sqrt(normSq);
  if (norm === 0) return null;
  return sum.map((v) => v / norm);
}

export type FeedMode = "for_you" | "trending" | "following";

export interface FeedItem {
  item: CatalogItem;
  score: number;
  reason: string;
}

export interface FeedResponse {
  mode: FeedMode;
  items: FeedItem[];
  totalAvailable: number;
  personalized: boolean;
}

function scoreFreshness(postedAt: string | null, nowMs: number): number {
  if (!postedAt) return 4;
  const ts = Date.parse(postedAt);
  if (!Number.isFinite(ts)) return 4;
  const ageDays = Math.max(0, (nowMs - ts) / (1000 * 60 * 60 * 24));
  return 20 * Math.exp(-ageDays / 10);
}

function scoreEngagement(item: CatalogItem): number {
  const views = parseViewsCount(item.viewsRaw);
  const viewScore = views > 0 ? Math.min(20, Math.log10(views + 1) * 5.2) : 2;
  const dropBoost = item.priceDropPercent ? 7 : 0;
  const photoBoost = item.images.length > 0 ? 4 : 0;
  return viewScore + dropBoost + photoBoost;
}

/**
 * P38: Multi-signal personalized discovery ranker with shop-diversity enforcement.
 * Blends Taste Affinity (45%) + Engagement Velocity (25%) + Freshness (20%) + Diversity (10%).
 */
const NON_SHOPPING_CHANNEL_REGEX =
  /(?:jobs?|vacanc|hiring|career|scholarship|freelance_ethio|effoyjobs|hahujobs|elelanjobs|ethiojob|eventsethiopia|gdgaddis|linkupaddis)/i;

/**
 * Mission 6: Guards visual shopping surfaces (For You, Fresh Drops, Price Drops)
 * against job/vacancy/event channel logos that occasionally lack a `postType: "job"` tag.
 */
export function isNonShoppingItem(item: Pick<CatalogItem, "postType" | "channel">): boolean {
  const sec = item.postType ?? "product";
  if (sec === "job" || sec === "opportunity" || sec === "education" || sec === "event") {
    return true;
  }
  return NON_SHOPPING_CHANNEL_REGEX.test(item.channel);
}

export function rankPersonalizedFeed(
  pool: CatalogItem[],
  taste: Partial<TasteProfile> | null | undefined,
  mode: FeedMode,
  limit = 12,
  nowMs = Date.now(),
  embeddingsMap?: Map<string, number[]> | null
): FeedItem[] {
  const followedSet = new Set(
    (taste?.followedChannels ?? []).map((c) => c.toLowerCase())
  );
  const sectorWeights = taste?.sectors ?? {};
  const categoryWeights = taste?.categories ?? {};
  const locationWeights = taste?.locations ?? {};
  const priceAnchor = taste?.priceAnchorETB ?? null;
  const recentItemIds = new Set(taste?.recentItemIds ?? []);

  // Build buyer's Stage 3 vector taste centroid from recently viewed/saved items
  let tasteCentroid: number[] | null = null;
  if (recentItemIds.size > 0 && mode === "for_you") {
    const seedVectors: number[][] = [];
    for (const id of recentItemIds) {
      const vec = embeddingsMap?.get(id) ?? pool.find((i) => i.id === id)?.embedding;
      if (Array.isArray(vec) && vec.length > 0) seedVectors.push(vec);
    }
    tasteCentroid = computeCentroidVector(seedVectors);
  }

  const hasTaste =
    followedSet.size > 0 ||
    Object.keys(sectorWeights).length > 0 ||
    Object.keys(categoryWeights).length > 0 ||
    tasteCentroid !== null;

  const activePool = pool.filter((item) => {
    if (item.status !== "available") return false;
    if (mode === "following") return true;
    // Keep visual shopping discovery crisp — hide Jobs, Opportunities, Education, Events & job-channel logos
    if (isNonShoppingItem(item)) return false;
    return item.images.length > 0;
  });

  if (mode === "following") {
    if (followedSet.size === 0) return [];
    return activePool
      .filter((item) => followedSet.has(item.channel.toLowerCase()))
      .slice(0, limit)
      .map((item) => ({
        item,
        score: scoreFreshness(item.postedAt, nowMs),
        reason: `Following @${item.channel}`,
      }));
  }

  const maxSectorW = Math.max(1, ...Object.values(sectorWeights).map((v) => v ?? 0));
  const maxCatW = Math.max(1, ...Object.values(categoryWeights).map((v) => v ?? 0));
  const maxLocW = Math.max(1, ...Object.values(locationWeights).map((v) => v ?? 0));

  const scored: FeedItem[] = activePool.map((item) => {
    const freshness = scoreFreshness(item.postedAt, nowMs);
    const engagement = scoreEngagement(item);

    if (mode === "trending" || !hasTaste) {
      const total = engagement * 1.45 + freshness * 1.15;
      const reason = item.priceDropPercent
        ? `-${item.priceDropPercent}% drop`
        : item.dealPercentBelowMedian
          ? `-${item.dealPercentBelowMedian}% avg`
          : "";
      return { item, score: total, reason };
    }

    const sector: PostType = item.postType ?? "product";
    const cat: Category = item.category;
    const isFollowed = followedSet.has(item.channel.toLowerCase());

    const sectorAff = ((sectorWeights[sector] ?? 0) / maxSectorW) * 18;
    const catAff = ((categoryWeights[cat] ?? 0) / maxCatW) * 20;
    const locAff = item.location
      ? ((locationWeights[item.location] ?? 0) / maxLocW) * 10
      : 0;
    const followBoost = isFollowed ? 26 : 0;

    let priceBoost = 0;
    if (priceAnchor !== null && item.priceETB !== null && item.priceETB > 0) {
      const ratio = item.priceETB / priceAnchor;
      if (ratio >= 0.4 && ratio <= 2.2) {
        priceBoost = 8;
      }
    }

    // Stage 3: Vector similarity boost against buyer's rolling BGE-M3 taste centroid
    let vectorTasteBoost = 0;
    if (tasteCentroid && !recentItemIds.has(item.id)) {
      const itemVec = embeddingsMap?.get(item.id) ?? item.embedding;
      if (Array.isArray(itemVec) && itemVec.length === tasteCentroid.length) {
        const sim = cosineSimilarity(itemVec, tasteCentroid);
        if (sim >= 0.45) {
          vectorTasteBoost = Math.min(24, Math.round((sim - 0.4) * 42));
        }
      }
    }

    const total =
      sectorAff +
      catAff +
      locAff +
      followBoost +
      priceBoost +
      vectorTasteBoost +
      engagement +
      freshness;

    // UI-1.4: Silent cross-store ranking — only show real quantitative discount pills (zero "Because you browse" chatter)
    const reason = item.priceDropPercent
      ? `-${item.priceDropPercent}% drop`
      : item.dealPercentBelowMedian
        ? `-${item.dealPercentBelowMedian}% avg`
        : "";

    return { item, score: total, reason };
  });

  scored.sort((a, b) => b.score - a.score);

  // Enforce strong cross-store variety: pass 1 picks strictly 1 item per store, pass 2 fills up to 2 if pool is small
  const selected: FeedItem[] = [];
  const selectedIds = new Set<string>();
  const channelCounts = new Map<string, number>();

  for (const maxPerShop of [1, 2]) {
    for (const entry of scored) {
      if (selected.length >= limit) break;
      if (selectedIds.has(entry.item.id)) continue;
      const ch = entry.item.channel;
      const count = channelCounts.get(ch) ?? 0;
      if (count >= maxPerShop) continue;
      channelCounts.set(ch, count + 1);
      selectedIds.add(entry.item.id);
      selected.push(entry);
    }
  }

  return selected;
}

export async function generateDiscoveryFeed(
  mode: FeedMode,
  taste?: Partial<TasteProfile> | null,
  limit = 12
): Promise<FeedResponse> {
  const wantsVectorTaste =
    mode === "for_you" && (taste?.recentItemIds?.length ?? 0) > 0;
  const [{ items }, embeddingsMap] = await Promise.all([
    loadCatalog(),
    wantsVectorTaste ? loadCatalogEmbeddings(700) : Promise.resolve(null),
  ]);
  const ranked = rankPersonalizedFeed(
    items,
    taste,
    mode,
    limit,
    Date.now(),
    embeddingsMap
  ).map((entry) => ({
    ...entry,
    item: stripClientItem(entry.item),
  }));
  const personalized =
    mode === "for_you" &&
    Boolean(
      taste &&
        ((taste.followedChannels?.length ?? 0) > 0 ||
          (taste.recentItemIds?.length ?? 0) > 0 ||
          Object.keys(taste.categories ?? {}).length > 0 ||
          Object.keys(taste.sectors ?? {}).length > 0)
    );

  return {
    mode,
    items: ranked,
    totalAvailable: items.filter((i) => i.status === "available").length,
    personalized,
  };
}
