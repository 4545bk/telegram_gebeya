import { getMongoDb } from "./mongo";

const HANDLE_REGEX = /^[a-z0-9_]{3,64}$/i;

export interface ShopReviewItem {
  id: string;
  authorName: string;
  rating: number;
  comment: string;
  createdAt: string;
}

export interface ShopRatingSummary {
  ratingValue: number;
  reviewCount: number;
  recentReviews: ShopReviewItem[];
}

export async function getShopRatingSummary(
  channel: string
): Promise<ShopRatingSummary | null> {
  const clean = channel.trim().toLowerCase();
  if (!HANDLE_REGEX.test(clean)) return null;

  const db = await getMongoDb().catch(() => null);
  if (!db) return null;

  const [agg, docs] = await Promise.all([
    db
      .collection("shop_reviews")
      .aggregate<{ _id: string; avg: number; count: number }>([
        { $match: { channel: clean, hidden: { $ne: true } } },
        {
          $group: {
            _id: "$channel",
            avg: { $avg: "$rating" },
            count: { $sum: 1 },
          },
        },
      ])
      .toArray(),
    db
      .collection<{
        _id: unknown;
        authorName?: string;
        rating?: number;
        comment?: string;
        createdAt?: Date | string;
      }>("shop_reviews")
      .find({ channel: clean, hidden: { $ne: true } })
      .sort({ createdAt: -1 })
      .limit(5)
      .toArray(),
  ]);

  const row = agg[0];
  if (!row || row.count <= 0) return null;

  return {
    ratingValue: Math.round(row.avg * 10) / 10,
    reviewCount: row.count,
    recentReviews: docs.map((d) => ({
      id: String(d._id),
      authorName: d.authorName || "Verified Buyer",
      rating: Math.max(1, Math.min(5, Math.round(d.rating ?? 5))),
      comment: d.comment || "",
      createdAt: d.createdAt
        ? new Date(d.createdAt).toISOString()
        : new Date().toISOString(),
    })),
  };
}
