"use client";

import Link from "next/link";
import { AlertTriangle, ArrowUpRight, CheckCircle2, Scale, TrendingDown } from "lucide-react";
import { formatDiasporaUsdEstimate } from "@/lib/currency";
import type { CrossShopMatch, FairPriceMeter } from "@/lib/price-intel";
import { formatETB } from "./categories";
import { useLanguage } from "./LanguageProvider";

interface PriceIntelligenceCardProps {
  priceMeter: FairPriceMeter | null;
  crossShopMatches: CrossShopMatch[];
  currentPriceETB: number | null;
  priceHistory?: Array<{ priceETB: number; recordedAt: string }>;
}

/**
 * Stage 3 Data Science "Spoonfeeding" Widget:
 * 1. Ethiopia Fair Market ETB Price Meter (p25 / median / p75 visual gauge + bait-price warning + Diaspora USD estimate).
 * 2. Historical ETB Price Trend Sparkline (when 2+ prices recorded).
 * 3. Cross-Shop Price Comparison across competing Ethiopian Telegram channels (including dHash photo matches).
 */
export function PriceIntelligenceCard({
  priceMeter,
  crossShopMatches,
  currentPriceETB,
  priceHistory,
}: PriceIntelligenceCardProps) {
  const { locale } = useLanguage();
  const usdEstimate = formatDiasporaUsdEstimate(currentPriceETB);
  const validHistory = (priceHistory ?? []).filter(
    (p) => typeof p.priceETB === "number" && p.priceETB > 0
  );

  if (!priceMeter && crossShopMatches.length === 0 && validHistory.length < 2) {
    return null;
  }

  const verdictBadge = (() => {
    if (!priceMeter) return null;
    switch (priceMeter.verdict) {
      case "great_deal":
        return {
          tone: "bg-success-soft text-success",
          Icon: TrendingDown,
          label:
            locale === "am"
              ? `ምርጥ ቅናሽ · ከገበያ ${priceMeter.percentVsMedian}% ዝቅ ያለ`
              : `Great deal · ${priceMeter.percentVsMedian}% below market`,
        };
      case "suspicious_low":
        return {
          tone: "bg-danger-soft text-danger",
          Icon: AlertTriangle,
          label:
            locale === "am"
              ? "ከገበያ በጣም ዝቅተኛ — ሳያዩ ቅድሚያ አይክፈሉ"
              : "Unusually low price — inspect before paying",
        };
      case "above_average":
        return {
          tone: "bg-warning-soft text-warning",
          Icon: Scale,
          label:
            locale === "am"
              ? `ከገበያ አማካይ ${Math.abs(priceMeter.percentVsMedian)}% ከፍ ያለ`
              : `${Math.abs(priceMeter.percentVsMedian)}% above market avg`,
        };
      default:
        return {
          tone: "bg-accent-soft text-accent",
          Icon: CheckCircle2,
          label:
            locale === "am" ? "ተመጣጣኝ የገበያ ዋጋ" : "Fair Ethiopian market price",
        };
    }
  })();

  const lowestCompPrice =
    crossShopMatches.length > 0 ? crossShopMatches[0]!.priceETB : null;

  return (
    <div className="space-y-3">
      {priceMeter && verdictBadge && (
        <section
          aria-label={locale === "am" ? "የገበያ ዋጋ መለኪያ" : "Fair market price meter"}
          className="rounded-xl border border-line bg-surface p-3.5"
        >
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span
              className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-[11px] font-bold ${verdictBadge.tone}`}
            >
              <verdictBadge.Icon className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
              <span>{verdictBadge.label}</span>
            </span>
            <span className="text-[11px] text-ink-3 tabular-nums">
              {locale === "am"
                ? `በ${priceMeter.sampleCount} ${priceMeter.scopeLabel} እቃዎች`
                : `Based on ${priceMeter.sampleCount} ${priceMeter.scopeLabel} listings`}
            </span>
          </div>

          {/* Visual ETB Fair Market Gauge */}
          <div className="mt-3">
            <div className="relative h-2 w-full rounded-full bg-surface-2">
              <div
                aria-hidden="true"
                className="absolute inset-y-0 left-[25%] right-[25%] rounded-full bg-accent/20"
              />
              <span
                aria-hidden="true"
                style={{ left: `${priceMeter.positionPercent}%` }}
                className="absolute top-1/2 h-3.5 w-3.5 -translate-x-1/2 -translate-y-1/2 rounded-full border-2 border-surface bg-brand shadow-xs"
              />
            </div>
            <div className="mt-1.5 flex items-center justify-between text-[11px] text-ink-3 tabular-nums">
              <span>{formatETB(priceMeter.p25ETB)}</span>
              <span className="font-semibold text-ink">
                {locale === "am" ? "አማካይ " : "Avg "}
                {formatETB(priceMeter.medianETB)}
              </span>
              <span>{formatETB(priceMeter.p75ETB)}</span>
            </div>
            {usdEstimate && (
              <p className="mt-2 border-t border-line/60 pt-2 text-[11px] text-ink-3 tabular-nums">
                {locale === "am" ? "ግምታዊ ዶላር (ዲያስፖራ): " : "Diaspora estimate: "}
                <strong className="font-semibold text-ink">{usdEstimate}</strong>
              </p>
            )}
          </div>
        </section>
      )}

      {/* Mission 42: Historical ETB Price Trend Sparkline */}
      {validHistory.length >= 2 && (
        <section
          aria-label={locale === "am" ? "የዋጋ ታሪክ" : "Price history"}
          className="rounded-xl border border-line bg-surface p-3.5"
        >
          <div className="flex items-center justify-between text-xs">
            <span className="font-bold text-ink">
              {locale === "am" ? "የዋጋ ለውጥ ታሪክ" : "ETB Price History"}
            </span>
            <span className="text-[11px] text-ink-3 tabular-nums">
              {validHistory.length} {locale === "am" ? "መዝገቦች" : "updates"}
            </span>
          </div>
          <div className="mt-2.5 flex flex-wrap items-center gap-1.5 text-[11px] tabular-nums">
            {validHistory.slice(-5).map((pt, idx, arr) => (
              <span key={`${pt.recordedAt}-${idx}`} className="inline-flex items-center gap-1.5">
                <span
                  className={`rounded-md px-2 py-0.5 font-semibold ${
                    idx === arr.length - 1
                      ? "bg-accent-soft text-accent"
                      : "bg-surface-2 text-ink-2 line-through"
                  }`}
                >
                  {formatETB(pt.priceETB)}
                </span>
                {idx < arr.length - 1 && (
                  <span aria-hidden="true" className="text-ink-3">→</span>
                )}
              </span>
            ))}
          </div>
        </section>
      )}

      {crossShopMatches.length > 0 && (
        <section
          aria-label={locale === "am" ? "በሌሎች ሱቆች ዋጋ አወዳድር" : "Compare across shops"}
          className="rounded-xl border border-line bg-surface p-3.5"
        >
          <div className="mb-2.5 flex items-center justify-between gap-2">
            <h2 className="inline-flex items-center gap-1.5 text-xs font-bold text-ink">
              <Scale className="h-3.5 w-3.5 text-accent" aria-hidden="true" />
              <span>
                {locale === "am"
                  ? `በ${crossShopMatches.length} ሌሎች ሱቆች ዋጋ አወዳድር`
                  : `Compare across ${crossShopMatches.length} other shop${crossShopMatches.length === 1 ? "" : "s"}`}
              </span>
            </h2>
            {lowestCompPrice !== null &&
              currentPriceETB !== null &&
              lowestCompPrice < currentPriceETB && (
                <span className="rounded-full bg-success-soft px-2 py-0.5 text-[10px] font-bold text-success tabular-nums">
                  {locale === "am"
                    ? `ከ${formatETB(lowestCompPrice)}`
                    : `From ${formatETB(lowestCompPrice)}`}
                </span>
              )}
          </div>

          <ul className="space-y-2">
            {crossShopMatches.map((match, idx) => (
              <li key={match.id}>
                <Link
                  href={`/p/${encodeURIComponent(match.channel)}/${match.messageId}`}
                  className="group flex items-center justify-between gap-2.5 rounded-lg border border-line bg-surface-2/60 px-3 py-2 transition-colors hover:border-line-strong hover:bg-surface-2"
                >
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-xs font-semibold text-ink group-hover:text-accent">
                      {match.title}
                    </p>
                    <p className="truncate text-[11px] text-ink-3" translate="no">
                      @{match.channel}
                      {match.location ? ` · ${match.location}` : ""}
                    </p>
                  </div>
                  <div className="flex shrink-0 items-center gap-1.5 text-right">
                    <div>
                      <p className="text-xs font-bold tabular-nums text-ink">
                        {formatETB(match.priceETB)}
                      </p>
                      {idx === 0 &&
                        currentPriceETB !== null &&
                        match.priceETB < currentPriceETB && (
                          <p className="text-[10px] font-semibold text-success">
                            {locale === "am" ? "ዝቅተኛ ዋጋ" : "Lowest ETB"}
                          </p>
                        )}
                    </div>
                    <ArrowUpRight
                      className="h-3.5 w-3.5 text-ink-3 group-hover:text-accent"
                      aria-hidden="true"
                    />
                  </div>
                </Link>
              </li>
            ))}
          </ul>
        </section>
      )}
    </div>
  );
}
