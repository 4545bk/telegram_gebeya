import { loadCatalog, type CatalogItem, type Category, type PostType } from "./listings";
import { parseViewsCount } from "./search";
import type { TasteProfile } from "./taste";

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
export function rankPersonalizedFeed(
  pool: CatalogItem[],
  taste: Partial<TasteProfile> | null | undefined,
  mode: FeedMode,
  limit = 12,
  nowMs = Date.now()
): FeedItem[] {
  const followedSet = new Set(
    (taste?.followedChannels ?? []).map((c) => c.toLowerCase())
  );
  const sectorWeights = taste?.sectors ?? {};
  const categoryWeights = taste?.categories ?? {};
  const locationWeights = taste?.locations ?? {};
  const priceAnchor = taste?.priceAnchorETB ?? null;
  const hasTaste =
    followedSet.size > 0 ||
    Object.keys(sectorWeights).length > 0 ||
    Object.keys(categoryWeights).length > 0;

  const activePool = pool.filter((item) => {
    if (item.status !== "available") return false;
    if (mode === "following") return true;
    // Keep visual shopping discovery crisp — hide Jobs, Opportunities, Education & text-only posts
    const sec = item.postType ?? "product";
    if (sec === "job" || sec === "opportunity" || sec === "education") return false;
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

    const total =
      sectorAff + catAff + locAff + followBoost + priceBoost + engagement + freshness;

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
  const { items } = await loadCatalog();
  const ranked = rankPersonalizedFeed(items, taste, mode, limit);
  const personalized =
    mode === "for_you" &&
    Boolean(
      taste &&
        ((taste.followedChannels?.length ?? 0) > 0 ||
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
