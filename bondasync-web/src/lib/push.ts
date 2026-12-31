import * as webpush from "web-push";
import { getMongoDb } from "./mongo";

export interface StoredPushSubscription {
  endpoint: string;
  keys: {
    p256dh: string;
    auth: string;
  };
  city?: string | null;
  locale?: "en" | "am";
  active: boolean;
  createdAt: Date;
  updatedAt: Date;
}

export interface PushBroadcastPayload {
  title: string;
  body: string;
  url?: string;
  city?: string | null;
}

export interface PushBroadcastResult {
  total: number;
  sent: number;
  failed: number;
  deactivated: number;
}

export function getVapidPublicKey(): string | null {
  return process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY?.trim() || null;
}

export function isPushConfigured(): boolean {
  return Boolean(
    process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY?.trim() &&
      process.env.VAPID_PRIVATE_KEY?.trim()
  );
}

/**
 * Strictly validates a browser PushSubscription object (HTTPS endpoint + p256dh + auth keys).
 */
export function validatePushSubscription(
  raw: unknown
): { endpoint: string; keys: { p256dh: string; auth: string } } | null {
  if (!raw || typeof raw !== "object") return null;
  const obj = raw as {
    endpoint?: unknown;
    keys?: { p256dh?: unknown; auth?: unknown };
  };
  if (typeof obj.endpoint !== "string") return null;

  let parsedUrl: URL;
  try {
    parsedUrl = new URL(obj.endpoint.trim());
  } catch {
    return null;
  }
  if (parsedUrl.protocol !== "https:") return null;
  const host = parsedUrl.hostname.toLowerCase();
  if (
    host === "localhost" ||
    host.startsWith("127.") ||
    host.startsWith("10.") ||
    host.startsWith("169.254.") ||
    host.startsWith("[")
  ) {
    return null;
  }

  const p256dh = typeof obj.keys?.p256dh === "string" ? obj.keys.p256dh.trim() : "";
  const auth = typeof obj.keys?.auth === "string" ? obj.keys.auth.trim() : "";
  if (p256dh.length < 20 || auth.length < 10) return null;

  return {
    endpoint: parsedUrl.toString(),
    keys: { p256dh, auth },
  };
}

function configureVapid(): boolean {
  const publicKey = process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY?.trim();
  const privateKey = process.env.VAPID_PRIVATE_KEY?.trim();
  const subject =
    process.env.VAPID_EMAIL?.trim() || "mailto:admin@hulutera.com";
  if (!publicKey || !privateKey) return false;
  webpush.setVapidDetails(subject, publicKey, privateKey);
  return true;
}

export async function sendWebPushBroadcast(
  payload: PushBroadcastPayload
): Promise<PushBroadcastResult> {
  if (!configureVapid()) {
    throw new Error("VAPID keys are not configured.");
  }

  const db = await getMongoDb();
  if (!db) {
    throw new Error("MongoDB is not configured.");
  }

  const filter: Record<string, unknown> = { active: true };
  if (payload.city && payload.city !== "all") {
    filter.city = payload.city;
  }

  const col = db.collection<StoredPushSubscription>("push_subscriptions");
  const subscribers = await col.find(filter).limit(2000).toArray();
  if (subscribers.length === 0) {
    return { total: 0, sent: 0, failed: 0, deactivated: 0 };
  }

  const safeUrl =
    payload.url && payload.url.startsWith("/") ? payload.url : "/trending";
  const bodyJson = JSON.stringify({
    title: payload.title.trim().slice(0, 80),
    body: payload.body.trim().slice(0, 200),
    url: safeUrl,
  });

  let sent = 0;
  let failed = 0;
  const expiredEndpoints: string[] = [];

  // Process in bounded batches of 25 for speed and stability
  for (let i = 0; i < subscribers.length; i += 25) {
    const batch = subscribers.slice(i, i + 25);
    await Promise.all(
      batch.map(async (sub) => {
        try {
          await webpush.sendNotification(
            { endpoint: sub.endpoint, keys: sub.keys },
            bodyJson,
            { TTL: 3600 }
          );
          sent += 1;
        } catch (err) {
          failed += 1;
          const statusCode = (err as { statusCode?: number }).statusCode;
          if (statusCode === 404 || statusCode === 410) {
            expiredEndpoints.push(sub.endpoint);
          }
        }
      })
    );
  }

  if (expiredEndpoints.length > 0) {
    await col.updateMany(
      { endpoint: { $in: expiredEndpoints } },
      { $set: { active: false, updatedAt: new Date() } }
    );
  }

  return {
    total: subscribers.length,
    sent,
    failed,
    deactivated: expiredEndpoints.length,
  };
}
