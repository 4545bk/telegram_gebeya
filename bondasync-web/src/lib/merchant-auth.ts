import { createHmac, timingSafeEqual } from "node:crypto";
import { cookies } from "next/headers";

export const MERCHANT_COOKIE_NAME = "tg_merchant_session";
const MAGIC_TOKEN_TTL_MS = 15 * 60 * 1000; // 15 minutes
const SESSION_TTL_MS = 14 * 24 * 60 * 60 * 1000; // 14 days

function getSigningSecret(): string | null {
  const raw =
    process.env.MERCHANT_AUTH_SECRET?.trim() ||
    process.env.ADMIN_PASSWORD?.trim() ||
    process.env.MONGODB_URI?.trim();
  return raw && raw.length >= 6 ? raw : null;
}

function sign(payload: string, secret: string): string {
  return createHmac("sha256", secret).update(payload).digest("base64url");
}

function safeEqual(a: string, b: string): boolean {
  if (a.length !== b.length) return false;
  return timingSafeEqual(Buffer.from(a, "utf-8"), Buffer.from(b, "utf-8"));
}

function createSignedToken(
  kind: "magic" | "session",
  channel: string,
  ttlMs: number,
  nowMs = Date.now()
): string | null {
  const secret = getSigningSecret();
  if (!secret) return null;
  const cleanChannel = channel.trim().replace(/^@+/, "").toLowerCase();
  if (!/^[a-z0-9_]{3,64}$/.test(cleanChannel)) return null;

  const expiresAt = nowMs + ttlMs;
  const payload = `${kind}.${cleanChannel}.${expiresAt}`;
  const sig = sign(payload, secret);
  return `${payload}.${sig}`;
}

function verifySignedToken(
  expectedKind: "magic" | "session",
  token: string | undefined,
  nowMs = Date.now()
): { channel: string } | null {
  const secret = getSigningSecret();
  if (!secret || !token) return null;

  const parts = token.split(".");
  if (parts.length !== 4) return null;
  const [kind, channel, expiresStr, providedSig] = parts;
  if (kind !== expectedKind || !channel || !expiresStr || !providedSig) return null;
  if (!/^[a-z0-9_]{3,64}$/.test(channel)) return null;

  const expiresAt = Number(expiresStr);
  if (!Number.isFinite(expiresAt) || expiresAt < nowMs) return null;

  const expectedSig = sign(`${kind}.${channel}.${expiresStr}`, secret);
  if (!safeEqual(providedSig, expectedSig)) return null;

  return { channel };
}

export function createMerchantMagicToken(
  channel: string,
  nowMs = Date.now()
): string | null {
  return createSignedToken("magic", channel, MAGIC_TOKEN_TTL_MS, nowMs);
}

export function verifyMerchantMagicToken(
  token: string | undefined,
  nowMs = Date.now()
): { channel: string } | null {
  return verifySignedToken("magic", token, nowMs);
}

export function createMerchantSessionToken(
  channel: string,
  nowMs = Date.now()
): string | null {
  return createSignedToken("session", channel, SESSION_TTL_MS, nowMs);
}

export function verifyMerchantSessionToken(
  token: string | undefined,
  nowMs = Date.now()
): { channel: string } | null {
  return verifySignedToken("session", token, nowMs);
}

export async function getAuthenticatedMerchantChannel(): Promise<string | null> {
  const cookieStore = await cookies();
  const token = cookieStore.get(MERCHANT_COOKIE_NAME)?.value;
  return verifyMerchantSessionToken(token)?.channel ?? null;
}
