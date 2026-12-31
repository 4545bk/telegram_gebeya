/**
 * Strict SSRF Defense & Media URL Validator for HuluTera.
 * Blocks internal IPv4/IPv6, integer/hex/octal IP bypasses, cloud metadata endpoints
 * (169.254.169.254), localhost, non-HTTPS protocols, embedded credentials, and non-443 ports.
 */

const TRUSTED_MEDIA_EXACT_HOSTS = new Set([
  "cdn.hulutera.com",
  "api.telegram.org",
]);

const TRUSTED_MEDIA_SUFFIX_HOSTS = [
  ".r2.dev",
  ".r2.cloudflarestorage.com",
  ".telesco.pe",
  ".cdn-telegram.org",
];

/**
 * Returns true if hostname is an IP literal (IPv4, IPv6, hex/octal/integer) or local/internal domain.
 */
export function isIpOrInternalHost(hostname: string): boolean {
  const h = (hostname || "").toLowerCase().trim();
  if (!h) return true;
  if (
    h === "localhost" ||
    h.endsWith(".localhost") ||
    h.endsWith(".local") ||
    h.endsWith(".internal") ||
    h.endsWith(".arpa")
  ) {
    return true;
  }
  // IPv6 literals ([::1], [::ffff:127.0.0.1])
  if (h.startsWith("[") || h.includes(":")) return true;
  // Standard IPv4 literal (127.0.0.1, 169.254.169.254, 10.0.0.1, etc.)
  if (/^\d{1,3}(\.\d{1,3}){3}$/.test(h)) return true;
  // Single-integer or hex IP bypasses (2130706433, 0x7f000001)
  if (/^(0x[0-9a-f]+|\d+)$/i.test(h)) return true;
  // Octal/leading-zero IP bypasses (0177.0.0.1)
  if (/^0\d+\./.test(h)) return true;
  return false;
}

/**
 * Validates that a URL is strictly HTTPS, has no credentials/custom port, and points to a public domain.
 */
export function isSafePublicHttpsUrl(rawUrl: unknown): boolean {
  if (typeof rawUrl !== "string") return false;
  const trimmed = rawUrl.trim();
  if (!trimmed || trimmed.length > 2048) return false;

  let parsed: URL;
  try {
    parsed = new URL(trimmed);
  } catch {
    return false;
  }

  if (parsed.protocol !== "https:") return false;
  if (parsed.username || parsed.password) return false;
  if (parsed.port && parsed.port !== "443") return false;
  if (isIpOrInternalHost(parsed.hostname)) return false;

  return true;
}

/**
 * Returns true ONLY if rawUrl is a safe HTTPS URL on HuluTera's trusted R2/Telegram media CDNs.
 */
export function isSafeMediaUrl(rawUrl: unknown): boolean {
  if (!isSafePublicHttpsUrl(rawUrl)) return false;
  const parsed = new URL((rawUrl as string).trim());
  const host = parsed.hostname.toLowerCase();

  if (TRUSTED_MEDIA_EXACT_HOSTS.has(host)) return true;
  return TRUSTED_MEDIA_SUFFIX_HOSTS.some(
    (suffix) => host.endsWith(suffix) && host.length > suffix.length
  );
}
