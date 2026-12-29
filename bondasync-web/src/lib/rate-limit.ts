import { NextResponse } from "next/server";

interface Bucket {
  timestamps: number[];
}

export interface RateLimitOptions {
  namespace: string;
  limit: number;
  windowMs: number;
}

export interface RateLimitResult {
  allowed: boolean;
  remaining: number;
  retryAfterSeconds: number;
}

declare global {
  // eslint-disable-next-line no-var
  var __tgRateLimitStore: Map<string, Bucket> | undefined;
}

function getStore(): Map<string, Bucket> {
  if (!globalThis.__tgRateLimitStore) {
    globalThis.__tgRateLimitStore = new Map();
  }
  return globalThis.__tgRateLimitStore;
}

export function extractClientIp(request: Request): string {
  const cf = request.headers.get("cf-connecting-ip");
  if (cf) return cf.trim();
  const forwarded = request.headers.get("x-forwarded-for");
  if (forwarded) {
    const first = forwarded.split(",")[0]?.trim();
    if (first) return first;
  }
  const realIp = request.headers.get("x-real-ip");
  if (realIp) return realIp.trim();
  return "local";
}

export function checkRateLimit(
  request: Request,
  options: RateLimitOptions,
  nowMs = Date.now()
): RateLimitResult {
  const store = getStore();
  const ip = extractClientIp(request);
  const key = `${options.namespace}:${ip}`;
  const cutoff = nowMs - options.windowMs;

  // Periodic pruning so memory stays bounded in long-lived instances
  if (store.size > 2000) {
    for (const [k, b] of store.entries()) {
      const active = b.timestamps.filter((t) => t > cutoff);
      if (active.length === 0) store.delete(k);
      else b.timestamps = active;
    }
  }

  const bucket = store.get(key) ?? { timestamps: [] };
  bucket.timestamps = bucket.timestamps.filter((t) => t > cutoff);

  if (bucket.timestamps.length >= options.limit) {
    const oldest = bucket.timestamps[0] ?? nowMs;
    const retryAfterSeconds = Math.max(
      1,
      Math.ceil((oldest + options.windowMs - nowMs) / 1000)
    );
    store.set(key, bucket);
    return {
      allowed: false,
      remaining: 0,
      retryAfterSeconds,
    };
  }

  bucket.timestamps.push(nowMs);
  store.set(key, bucket);
  return {
    allowed: true,
    remaining: Math.max(0, options.limit - bucket.timestamps.length),
    retryAfterSeconds: 0,
  };
}

export function rateLimitedResponse(retryAfterSeconds: number) {
  return NextResponse.json(
    {
      error: "Too many requests. Please wait a moment and try again.",
      retryAfterSeconds,
    },
    {
      status: 429,
      headers: {
        "Retry-After": String(retryAfterSeconds),
      },
    }
  );
}

export function resetRateLimitStoreForTests(): void {
  globalThis.__tgRateLimitStore?.clear();
}
