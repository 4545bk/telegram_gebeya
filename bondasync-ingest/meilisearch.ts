/**
 * Mission 40: Incremental Meilisearch sync hook for `bondasync-ingest`.
 * Zero-op when MEILISEARCH_URL is unset so existing GitHub Actions runs stay 100% untouched.
 */

const MEILI_INDEX = "hulutera_products";

export interface MeiliProductDoc {
  id: string;
  channel: string;
  messageId: number;
  title: string;
  category: string;
  postType: string;
  brand: string | null;
  location: string | null;
  size: string | null;
  priceETB: number | null;
  status: string;
  postedAtTs: number;
}

export async function syncProductsToMeilisearch(
  docs: MeiliProductDoc[]
): Promise<{ synced: number; skipped: boolean }> {
  const url = process.env.MEILISEARCH_URL?.trim().replace(/\/+$/, "");
  if (!url || docs.length === 0) {
    return { synced: 0, skipped: true };
  }
  const apiKey = process.env.MEILISEARCH_API_KEY?.trim() || null;
  const headers: Record<string, string> = {
    "Content-Type": "application/json",
    ...(apiKey ? { Authorization: `Bearer ${apiKey}` } : {}),
  };

  try {
    // Configure index settings idempotently
    await fetch(`${url}/indexes/${MEILI_INDEX}/settings`, {
      method: "PATCH",
      headers,
      body: JSON.stringify({
        searchableAttributes: ["title", "brand", "category", "location", "channel"],
        filterableAttributes: [
          "category",
          "postType",
          "channel",
          "status",
          "location",
          "priceETB",
        ],
        sortableAttributes: ["postedAtTs", "priceETB"],
        synonyms: {
          ጫማ: ["shoes", "sneakers", "boots"],
          kophee: ["shoes", "sneakers"],
          ስልክ: ["phones", "iphone", "samsung"],
          bilbila: ["phones", "iphone", "samsung"],
          መኪና: ["cars", "toyota", "suzuki", "byd"],
          konkolaataa: ["cars", "toyota"],
          ኪራይ: ["rent", "apartment", "house"],
        },
      }),
    }).catch(() => undefined);

    const res = await fetch(`${url}/indexes/${MEILI_INDEX}/documents?primaryKey=id`, {
      method: "PUT",
      headers,
      body: JSON.stringify(docs),
    });
    if (!res.ok) return { synced: 0, skipped: false };
    return { synced: docs.length, skipped: false };
  } catch {
    return { synced: 0, skipped: false };
  }
}
