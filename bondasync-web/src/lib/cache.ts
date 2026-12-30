/**
 * Multi-region cache adapter (P56):
 * Uses Upstash Redis REST API when UPSTASH_REDIS_REST_URL + UPSTASH_REDIS_REST_TOKEN
 * are configured, with automatic zero-config in-memory TTL fallback.
 */

interface MemoryCacheEntry {
  expiresAt: number;
  value: string;
}

declare global {
  // eslint-disable-next-line no-var
  var __tgMultiRegionCache: Map<string, MemoryCacheEntry> | undefined;
}

function getMemoryStore(): Map<string, MemoryCacheEntry> {
  if (!globalThis.__tgMultiRegionCache) {
    globalThis.__tgMultiRegionCache = new Map();
  }
  return globalThis.__tgMultiRegionCache;
}

function getUpstashConfig(): { url: string; token: string } | null {
  const url = process.env.UPSTASH_REDIS_REST_URL?.trim().replace(/\/+$/, "");
  const token = process.env.UPSTASH_REDIS_REST_TOKEN?.trim();
  if (!url || !token) return null;
  return { url, token };
}

export function getCacheBackendMode(): "upstash_redis" | "memory" {
  return getUpstashConfig() ? "upstash_redis" : "memory";
}

export async function getCachedJson<T>(key: string): Promise<T | null> {
  const mem = getMemoryStore();
  const localHit = mem.get(key);
  if (localHit && localHit.expiresAt > Date.now()) {
    try {
      return JSON.parse(localHit.value) as T;
    } catch {
      mem.delete(key);
    }
  }

  const upstash = getUpstashConfig();
  if (!upstash) return null;

  try {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 800);
    const res = await fetch(`${upstash.url}/get/${encodeURIComponent(key)}`, {
      headers: { Authorization: `Bearer ${upstash.token}` },
      signal: controller.signal,
    });
    clearTimeout(timer);
    if (!res.ok) return null;
    const data = (await res.json()) as { result?: string | null };
    if (typeof data.result !== "string" || !data.result) return null;
    const parsed = JSON.parse(data.result) as T;
    mem.set(key, { value: data.result, expiresAt: Date.now() + 15_000 });
    return parsed;
  } catch {
    return null;
  }
}

export async function setCachedJson(
  key: string,
  value: unknown,
  ttlSeconds = 30
): Promise<void> {
  const serialized = JSON.stringify(value);
  const mem = getMemoryStore();
  mem.set(key, {
    value: serialized,
    expiresAt: Date.now() + ttlSeconds * 1000,
  });

  // Cap in-memory store size to prevent unbounded growth
  if (mem.size > 200) {
    const oldestKey = mem.keys().next().value;
    if (oldestKey) mem.delete(oldestKey);
  }

  const upstash = getUpstashConfig();
  if (!upstash) return;

  try {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 800);
    await fetch(
      `${upstash.url}/set/${encodeURIComponent(key)}?EX=${Math.max(5, Math.round(ttlSeconds))}`,
      {
        method: "POST",
        headers: {
          Authorization: `Bearer ${upstash.token}`,
          "Content-Type": "text/plain",
        },
        body: serialized,
        signal: controller.signal,
      }
    );
    clearTimeout(timer);
  } catch {
    // Graceful fallback: memory cache already populated
  }
}

export function clearMemoryCache(): void {
  globalThis.__tgMultiRegionCache?.clear();
}
