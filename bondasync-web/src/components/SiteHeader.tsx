"use client";

import Link from "next/link";
import { Bookmark, Database, Radio, Sparkles } from "lucide-react";
import { useLanguage } from "./LanguageProvider";
import { useWatchlist } from "./WatchlistProvider";

interface SiteHeaderProps {
  shopCount?: number;
  availableCount?: number;
  aiCount?: number;
  dataSource?: "mongodb" | "json";
  compact?: boolean;
}

export function SiteHeader({
  shopCount,
  availableCount,
  aiCount = 0,
  dataSource = "mongodb",
  compact = false,
}: SiteHeaderProps) {
  const { locale, setLocale, t } = useLanguage();
  const { savedCount, setDrawerOpen } = useWatchlist();

  return (
    <header className="sticky top-0 z-30 border-b border-line bg-canvas/85 pt-[var(--safe-top)] backdrop-blur-md">
      <div className="mx-auto flex h-14 max-w-7xl items-center justify-between gap-2 px-4 sm:h-16 sm:gap-3 sm:px-6">
        <Link
          href="/"
          className="flex min-h-11 min-w-0 items-center gap-2 rounded-xl pr-1 sm:gap-2.5 sm:pr-2"
          translate="no"
        >
          <span
            aria-hidden="true"
            className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-accent font-display text-sm font-bold tracking-tight text-accent-ink"
          >
            TG
          </span>
          <span className="truncate font-display text-base font-semibold tracking-tight text-ink sm:text-xl">
            Telegram Gebeya
          </span>
        </Link>

        <div className="flex shrink-0 items-center gap-1.5 text-xs font-medium sm:gap-2">
          {!compact && typeof shopCount === "number" && (
            <span className="hidden items-center gap-1.5 rounded-full border border-line bg-surface px-3 py-1.5 text-ink-2 tabular-nums md:inline-flex">
              <Radio className="h-3.5 w-3.5 text-accent" aria-hidden="true" />
              <span>
                <strong className="font-semibold text-ink">{shopCount}</strong>{" "}
                {t("headerShops")}
                {typeof availableCount === "number" && (
                  <>
                    {" "}
                    ·{" "}
                    <strong className="font-semibold text-ink">
                      {availableCount}
                    </strong>{" "}
                    {t("headerAvailable")}
                  </>
                )}
              </span>
            </span>
          )}

          {!compact && typeof shopCount === "number" && (
            <span className="hidden items-center gap-1.5 rounded-full border border-line bg-surface px-3 py-1.5 text-ink-2 lg:inline-flex">
              {aiCount > 0 ? (
                <>
                  <Sparkles className="h-3.5 w-3.5 text-accent" aria-hidden="true" />
                  <span className="tabular-nums">AI ({aiCount})</span>
                </>
              ) : (
                <>
                  <Database className="h-3.5 w-3.5 text-accent" aria-hidden="true" />
                  <span>{dataSource === "mongodb" ? "Live DB" : "Local"}</span>
                </>
              )}
            </span>
          )}

          {/* EN / አማ Bilingual Toggle */}
          <div
            role="group"
            aria-label="Language"
            className="inline-flex min-h-11 items-center rounded-full border border-line bg-surface p-0.5"
          >
            <button
              type="button"
              aria-pressed={locale === "en"}
              onClick={() => setLocale("en")}
              className={`min-h-9 rounded-full px-2.5 text-[11px] font-semibold transition-colors ${
                locale === "en"
                  ? "bg-accent text-accent-ink"
                  : "text-ink-2 hover:text-ink"
              }`}
            >
              EN
            </button>
            <button
              type="button"
              lang="am"
              aria-pressed={locale === "am"}
              onClick={() => setLocale("am")}
              className={`min-h-9 rounded-full px-2.5 text-[11px] font-semibold transition-colors ${
                locale === "am"
                  ? "bg-accent text-accent-ink"
                  : "text-ink-2 hover:text-ink"
              }`}
            >
              አማ
            </button>
          </div>

          {/* Saved Watchlist Trigger */}
          <button
            type="button"
            onClick={() => setDrawerOpen(true)}
            aria-label={`${t("watchlistTitle")} (${savedCount})`}
            className="inline-flex min-h-11 items-center gap-1.5 rounded-full border border-line bg-surface px-3 text-xs font-semibold text-ink transition-colors hover:border-line-strong hover:text-accent"
          >
            <Bookmark
              className={`h-4 w-4 ${
                savedCount > 0 ? "fill-accent text-accent" : "text-ink-2"
              }`}
              aria-hidden="true"
            />
            <span className="hidden sm:inline">{t("headerSaved")}</span>
            <span
              className={`rounded-full px-1.5 py-0.5 text-[11px] font-semibold tabular-nums ${
                savedCount > 0
                  ? "bg-accent-soft text-accent"
                  : "bg-surface-2 text-ink-3"
              }`}
            >
              {savedCount}
            </span>
          </button>
        </div>
      </div>
    </header>
  );
}
