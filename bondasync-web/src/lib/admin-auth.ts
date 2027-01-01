import { createHash, createHmac, randomInt, timingSafeEqual } from "node:crypto";
import { cookies } from "next/headers";

export const ADMIN_COOKIE_NAME = "tg_admin_session";
const SESSION_TTL_MS = 7 * 24 * 60 * 60 * 1000; // 7 days
const OTP_TTL_MS = 5 * 60 * 1000; // 5 minutes

function getAdminSecret(): string | null {
  const raw = process.env.ADMIN_PASSWORD?.trim();
  return raw && raw.length >= 6 ? raw : null;
}

export function isAdminConfigured(): boolean {
  return getAdminSecret() !== null;
}

export function isAdmin2faEnabled(): boolean {
  return (
    process.env.ADMIN_2FA_ENABLED?.trim().toLowerCase() === "true" &&
    Boolean(process.env.TELEGRAM_BOT_TOKEN?.trim()) &&
    Boolean(process.env.TELEGRAM_ADMIN_CHAT_ID?.trim())
  );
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

/**
 * Stateless HMAC-signed 6-digit Telegram 2-Step Login challenge (5-min expiry).
 */
export function createAdminOtpChallenge(nowMs = Date.now()): {
  otp: string;
  challengeToken: string;
} | null {
  const secret = getAdminSecret();
  if (!secret) return null;
  const otp = String(randomInt(100000, 1000000));
  const expiresAt = String(nowMs + OTP_TTL_MS);
  const sig = signPayload(`otp:${expiresAt}:${otp}`, secret);
  return { otp, challengeToken: `${expiresAt}.${sig}` };
}

export function verifyAdminOtpChallenge(
  challengeToken: string | undefined,
  candidateOtp: string | undefined,
  nowMs = Date.now()
): boolean {
  const secret = getAdminSecret();
  if (!secret || !challengeToken || !candidateOtp) return false;
  const cleanOtp = candidateOtp.replace(/\D/g, "");
  if (cleanOtp.length !== 6) return false;

  const dotIdx = challengeToken.indexOf(".");
  if (dotIdx <= 0) return false;
  const expiresAtStr = challengeToken.slice(0, dotIdx);
  const providedSig = challengeToken.slice(dotIdx + 1);
  const expiresAt = Number(expiresAtStr);
  if (!Number.isFinite(expiresAt) || expiresAt < nowMs) return false;

  const expectedSig = signPayload(`otp:${expiresAtStr}:${cleanOtp}`, secret);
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
