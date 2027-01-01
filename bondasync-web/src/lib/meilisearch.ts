/**
 * Mission 39: Zero-dependency open-source Meilisearch (MIT, Rust) adapter.
 * Dormant ($0 overhead) when MEILISEARCH_URL is unset; automatically unlocks
 * <15ms typo-tolerant faceted search at 500k+ listings when self-hosted.
 */

export const MEILI_INDEX_NAME = "hulutera_products";

export const ETHIOPIAN_MEILI_SYNONYMS: Record<string, string[]> = {
  ጫማ: ["shoes", "sneakers", "boots"],
  kophee: ["shoes", "sneakers"],
  ስልክ: ["phones", "iphone", "samsung"],
  bilbila: ["phones", "iphone", "samsung"],
  መኪና: ["cars", "toyota", "suzuki", "byd"],
  konkolaataa: ["cars", "toyota", "vehicle"],
  ላፕቶፕ: ["laptop", "macbook", "electronics"],
  ሶፋ: ["sofa", "furniture"],
  ሽቶ: ["perfume", "cosmetics"],
  ኪራይ: ["rent", "apartment", "house"],
};

export function isMeilisearchConfigured(): boolean {
  return Boolean(process.env.MEILISEARCH_URL?.trim());
}

function getMeiliConfig(): { url: string; apiKey: string | null } | null {
  const url = process.env.MEILISEARCH_URL?.trim().replace(/\/+$/, "");
  if (!url) return null;
  const apiKey = process.env.MEILISEARCH_API_KEY?.trim() || null;
  return { url, apiKey };
}

export interface MeiliSearchHit {
  id: string;
  channel: string;
  messageId: number;
}

export async function queryMeilisearch(params: {
  q: string;
  filter?: string[];
  sort?: string[];
  limit?: number;
  offset?: number;
}): Promise<{
  hits: MeiliSearchHit[];
  estimatedTotalHits: number;
  processingTimeMs: number;
} | null> {
  const cfg = getMeiliConfig();
  if (!cfg) return null;

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 1200);

  try {
    const res = await fetch(`${cfg.url}/indexes/${MEILI_INDEX_NAME}/search`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        ...(cfg.apiKey ? { Authorization: `Bearer ${cfg.apiKey}` } : {}),
      },
      body: JSON.stringify({
        q: params.q,
        filter: params.filter && params.filter.length > 0 ? params.filter : undefined,
        sort: params.sort && params.sort.length > 0 ? params.sort : undefined,
        limit: params.limit ?? 24,
        offset: params.offset ?? 0,
        attributesToRetrieve: ["id", "channel", "messageId"],
      }),
      signal: controller.signal,
    });
    clearTimeout(timer);
    if (!res.ok) return null;
    const data = (await res.json()) as {
      hits?: MeiliSearchHit[];
      estimatedTotalHits?: number;
      processingTimeMs?: number;
    };
    return {
      hits: Array.isArray(data.hits) ? data.hits : [],
      estimatedTotalHits: Number(data.estimatedTotalHits ?? 0),
      processingTimeMs: Number(data.processingTimeMs ?? 0),
    };
  } catch {
    clearTimeout(timer);
    return null;
  }
}
