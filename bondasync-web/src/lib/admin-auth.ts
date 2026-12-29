import { createHash, createHmac, timingSafeEqual } from "node:crypto";
import { cookies } from "next/headers";

export const ADMIN_COOKIE_NAME = "tg_admin_session";
const SESSION_TTL_MS = 7 * 24 * 60 * 60 * 1000; // 7 days

function getAdminSecret(): string | null {
  const raw = process.env.ADMIN_PASSWORD?.trim();
  return raw && raw.length >= 6 ? raw : null;
}

export function isAdminConfigured(): boolean {
  return getAdminSecret() !== null;
}

export function verifyAdminPassword(candidate: string): boolean {
  const secret = getAdminSecret();
  if (!secret || !candidate) return false;
  const a = createHash("sha256").update(candidate).digest();
  const b = createHash("sha256").update(secret).digest();
  return timingSafeEqual(a, b);
}

function signPayload(payload: string, secret: string): string {
  return createHmac("sha256", secret).update(payload).digest("hex");
}

export function createAdminSessionToken(): string | null {
  const secret = getAdminSecret();
  if (!secret) return null;
  const expiresAt = String(Date.now() + SESSION_TTL_MS);
  const sig = signPayload(expiresAt, secret);
  return `${expiresAt}.${sig}`;
}

export function verifyAdminSessionToken(token: string | undefined): boolean {
  const secret = getAdminSecret();
  if (!secret || !token) return false;

  const dotIdx = token.indexOf(".");
  if (dotIdx <= 0) return false;

  const expiresAtStr = token.slice(0, dotIdx);
  const providedSig = token.slice(dotIdx + 1);
  const expiresAt = Number(expiresAtStr);
  if (!Number.isFinite(expiresAt) || expiresAt < Date.now()) {
    return false;
  }

  const expectedSig = signPayload(expiresAtStr, secret);
  if (providedSig.length !== expectedSig.length) return false;

  return timingSafeEqual(
    Buffer.from(providedSig, "utf-8"),
    Buffer.from(expectedSig, "utf-8")
  );
}

export async function isAdminAuthenticated(): Promise<boolean> {
  const cookieStore = await cookies();
  const token = cookieStore.get(ADMIN_COOKIE_NAME)?.value;
  return verifyAdminSessionToken(token);
}
