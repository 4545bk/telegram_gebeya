import type { CatalogItem } from "./listings";

export type TrustTier = "high" | "good" | "standard" | "caution";

export interface ChannelTrustInput {
  claimed: boolean;
  botConnected: boolean;
  totalCount: number;
  availableCount: number;
  lastActiveAt: string | null;
  consecutiveFailures?: number;
  items: Pick<
    CatalogItem,
    "title" | "rawCaption" | "priceETB" | "phone" | "location" | "soldReports" | "category"
  >[];
  nowMs?: number;
}

export interface ChannelTrustResult {
  trustScore: number;
  trustTier: TrustTier;
  trustLabel: string;
  flaggedCount: number;
}

const SCAM_SIGNAL_REGEX =
  /\b(?:1xbet|betking|casino|aviator|guaranteed\s*profit|double\s*your\s*money|send\s*deposit\s*first|pay\s*before\s*seeing|crypto\s*doubler|forex\s*vip)\b/i;

export function detectSuspiciousListing(
  item: Pick<CatalogItem, "title" | "rawCaption" | "priceETB" | "category">
): string | null {
  const blob = `${item.title} ${item.rawCaption}`;
  if (SCAM_SIGNAL_REGEX.test(blob)) {
    return "prohibited_or_scam_keywords";
  }
  // Bait pricing on high-value electronics/cars (e.g. iPhone or car listed at 1-50 ETB)
  if (
    typeof item.priceETB === "number" &&
    item.priceETB > 0 &&
    item.priceETB < 100 &&
    (item.category === "phones" ||
      item.category === "cars" ||
      item.category === "electronics")
  ) {
    return "suspicious_bait_price";
  }
  return null;
}

export function computeChannelTrustScore(
  input: ChannelTrustInput
): ChannelTrustResult {
  let score = 46;

  if (input.claimed) score += 20;
  if (input.botConnected) score += 12;

  if (input.totalCount >= 25) score += 12;
  else if (input.totalCount >= 10) score += 9;
  else if (input.totalCount >= 3) score += 5;

  const hasContactInfo = input.items.some(
    (i) => Boolean(i.phone) || Boolean(i.location)
  );
  if (hasContactInfo) score += 6;

  const nowMs = input.nowMs ?? Date.now();
  if (input.lastActiveAt) {
    const ageDays = (nowMs - Date.parse(input.lastActiveAt)) / (1000 * 60 * 60 * 24);
    if (Number.isFinite(ageDays) && ageDays <= 7) {
      score += 4;
    } else if (Number.isFinite(ageDays) && ageDays > 60) {
      score -= 6;
    }
  }

  let flaggedCount = 0;
  let totalSoldReports = 0;
  for (const item of input.items) {
    if (detectSuspiciousListing(item)) flaggedCount += 1;
    totalSoldReports += item.soldReports ?? 0;
  }

  if (flaggedCount > 0) {
    score -= Math.min(35, flaggedCount * 15);
  }
  if (input.totalCount > 0 && totalSoldReports / input.totalCount >= 1.5) {
    score -= 10;
  }
  if ((input.consecutiveFailures ?? 0) >= 3) {
    score -= 10;
  }

  const trustScore = Math.max(5, Math.min(100, Math.round(score)));
  const trustTier: TrustTier =
    trustScore >= 80
      ? "high"
      : trustScore >= 60
        ? "good"
        : trustScore >= 40
          ? "standard"
          : "caution";

  const trustLabel =
    trustTier === "high"
      ? "High Trust"
      : trustTier === "good"
        ? "Trusted"
        : trustTier === "standard"
          ? "Standard"
          : "Caution";

  return {
    trustScore,
    trustTier,
    trustLabel,
    flaggedCount,
  };
}
