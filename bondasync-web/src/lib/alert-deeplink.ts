/**
 * Browser-safe encoder/decoder for 1-tap Telegram Bot /start alert deep links.
 * Format: alert_<slugified_words> or alert_<slugified_words>__<maxPriceETB>
 * Strictly matches Telegram's [A-Za-z0-9_-] <= 64 char start-param spec.
 */
export function encodeAlertStartPayload(
  keyword: string,
  maxPriceETB?: number | null
): string | null {
  const cleanWords = keyword
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9\s]+/g, " ")
    .replace(/\s+/g, "_")
    .replace(/^_+|_+$/g, "");
  if (cleanWords.length < 2) return null;

  const budgetSuffix =
    typeof maxPriceETB === "number" &&
    Number.isFinite(maxPriceETB) &&
    maxPriceETB >= 100 &&
    maxPriceETB <= 50_000_000
      ? `__${Math.round(maxPriceETB)}`
      : "";
  const maxKeywordLen = Math.max(2, 64 - "alert_".length - budgetSuffix.length);
  const clipped = cleanWords.slice(0, maxKeywordLen).replace(/_+$/g, "");
  if (clipped.length < 2) return null;
  return `alert_${clipped}${budgetSuffix}`;
}

export function decodeAlertStartPayload(
  rawStartArg: string
): { keyword: string; maxPriceETB: number | null } | null {
  const trimmed = rawStartArg.trim();
  if (!/^alert_/i.test(trimmed)) return null;
  const body = trimmed.slice("alert_".length);
  if (!body) return null;

  const [rawKeywordPart, rawBudgetPart] = body.split("__");
  const keyword = (rawKeywordPart ?? "")
    .replace(/_+/g, " ")
    .trim()
    .slice(0, 64);
  if (keyword.length < 2) return null;

  let maxPriceETB: number | null = null;
  if (rawBudgetPart && /^\d{3,8}$/.test(rawBudgetPart)) {
    const val = Number.parseInt(rawBudgetPart, 10);
    if (Number.isFinite(val) && val >= 100 && val <= 50_000_000) {
      maxPriceETB = val;
    }
  }
  return { keyword, maxPriceETB };
}
