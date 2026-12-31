import { getCachedJson, setCachedJson } from "./cache";
import { cosineSimilarity } from "./semantic";

export const EMBEDDING_MODEL = "@cf/baai/bge-m3";
export const EMBEDDING_DIMS = 256;

export function isVectorSearchConfigured(): boolean {
  return Boolean(
    process.env.CLOUDFLARE_ACCOUNT_ID?.trim() &&
      process.env.CLOUDFLARE_AI_TOKEN?.trim()
  );
}

/**
 * Takes the leading Matryoshka dimensions of a BGE-M3 embedding, L2-normalizes,
 * and quantizes to 3 decimal places (~4x smaller in MongoDB & RAM, <3ms cosine).
 */
export function normalizeAndQuantizeEmbedding(
  raw: number[],
  dims = EMBEDDING_DIMS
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
  const out = new Array<number>(slice.length);
  for (let i = 0; i < slice.length; i++) {
    out[i] = Math.round(((Number(slice[i]) || 0) / mag) * 1000) / 1000;
  }
  return out;
}

/**
 * Embeds a search query (Amharic, English, or mixed) via Cloudflare Workers AI BGE-M3
 * with a 6-hour cache and strict 1.8s timeout so search stays fast even on hiccups.
 */
export async function embedQueryVector(query: string): Promise<number[] | null> {
  const clean = query.trim().toLowerCase().slice(0, 180);
  if (clean.length < 3 || !isVectorSearchConfigured()) return null;

  const cacheKey = `vec:bge-m3:${clean}`;
  const cached = await getCachedJson<number[]>(cacheKey);
  if (Array.isArray(cached) && cached.length > 0) {
    return cached;
  }

  const accountId = process.env.CLOUDFLARE_ACCOUNT_ID!.trim();
  const token = process.env.CLOUDFLARE_AI_TOKEN!.trim();
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 1800);

  try {
    const res = await fetch(
      `https://api.cloudflare.com/client/v4/accounts/${encodeURIComponent(accountId)}/ai/run/${EMBEDDING_MODEL}`,
      {
        method: "POST",
        signal: controller.signal,
        headers: {
          Authorization: `Bearer ${token}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({ text: [clean] }),
      }
    );
    if (!res.ok) return null;

    const payload = (await res.json()) as {
      result?: { data?: number[][] };
    };
    const rawVec = payload.result?.data?.[0];
    if (!Array.isArray(rawVec) || rawVec.length === 0) return null;

    const quantized = normalizeAndQuantizeEmbedding(rawVec, EMBEDDING_DIMS);
    if (quantized.length === 0) return null;

    await setCachedJson(cacheKey, quantized, 6 * 3600);
    return quantized;
  } catch {
    return null;
  } finally {
    clearTimeout(timer);
  }
}

/**
 * Converts cosine similarity (0..1) into a calibrated hybrid search boost (0..42).
 * Only triggers on high-confidence semantic matches (>= 0.42) to prevent noisy results.
 */
export function scoreVectorSimilarity(
  itemEmbedding: number[] | null | undefined,
  queryEmbedding: number[] | null
): number {
  if (!itemEmbedding || !queryEmbedding || itemEmbedding.length === 0) return 0;
  const sim = cosineSimilarity(itemEmbedding, queryEmbedding);
  if (sim < 0.42) return 0;
  return Math.min(42, Math.round((sim - 0.35) * 70));
}
