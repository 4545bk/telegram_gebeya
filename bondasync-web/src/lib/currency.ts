export type CurrencyCode = "ETB" | "USD" | "KES";

/**
 * Indicative Diaspora display conversion rates (ETB base).
 * Always display alongside exact seller ETB price so there is zero ambiguity.
 */
const DEFAULT_ETB_PER_USD = Number(process.env.NEXT_PUBLIC_ETB_PER_USD) || 130;
const DEFAULT_ETB_PER_KES = Number(process.env.NEXT_PUBLIC_ETB_PER_KES) || 1.0;

export function convertFromETB(
  priceETB: number | null,
  currency: CurrencyCode
): number | null {
  if (priceETB === null || !Number.isFinite(priceETB) || priceETB <= 0) {
    return null;
  }
  if (currency === "ETB") return Math.round(priceETB);
  if (currency === "USD") {
    return Math.max(1, Math.round(priceETB / DEFAULT_ETB_PER_USD));
  }
  if (currency === "KES") {
    return Math.max(1, Math.round(priceETB / DEFAULT_ETB_PER_KES));
  }
  return Math.round(priceETB);
}

export function formatDiasporaUsdEstimate(priceETB: number | null): string | null {
  if (priceETB === null || priceETB < 15_000) return null;
  const usd = convertFromETB(priceETB, "USD");
  if (!usd) return null;
  return `≈ $${usd.toLocaleString("en-US")} USD`;
}
