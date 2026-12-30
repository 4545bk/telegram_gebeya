"use client";

import Link from "next/link";
import {
  Bookmark,
  Briefcase,
  Flame,
  LayoutGrid,
  MapPin,
  Store,
} from "lucide-react";
import { useLanguage } from "./LanguageProvider";
import { useWatchlist } from "./WatchlistProvider";

interface SiteHeaderProps {
  shopCount?: number;
  availableCount?: number;
  aiCount?: number;
  dataSource?: "mongodb" | "json";
  compact?: boolean;
}

export function SiteHeader({ compact = false }: SiteHeaderProps) {
  const { locale, setLocale, t } = useLanguage();
  const { savedCount, setDrawerOpen } = useWatchlist();

  const openMegaMenu = () => {
    if (typeof window !== "undefined") {
      window.dispatchEvent(
        new CustomEvent("tg:open-mega-menu", { detail: { category: "for_you" } })
      );
    }
  };

  return (
    <header className="z-30 border-b border-line bg-surface/95 pt-[var(--safe-top)] backdrop-blur-md sm:sticky sm:top-0">
      {/* Tier 1: Alibaba × Amazon Main Utility Row */}
      <div className="mx-auto flex h-14 max-w-7xl items-center justify-between gap-2 px-4 sm:h-16 sm:gap-3 sm:px-6">
        <Link
          href="/"
          className="flex min-h-11 min-w-0 items-center gap-2 rounded-xl pr-1 sm:gap-2.5 sm:pr-2"
          translate="no"
        >
          <span
            aria-hidden="true"
            className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-brand font-display text-sm font-bold tracking-tight text-accent-ink"
          >
            TG
          </span>
          <span className="truncate font-display text-lg font-bold tracking-tight text-brand sm:text-xl">
            Telegram Gebeya
          </span>
        </Link>

        <div className="flex shrink-0 items-center gap-1.5 text-xs font-medium sm:gap-2.5">
          {/* Deliver / Market indicator (Alibaba top utility style) */}
          <span className="hidden items-center gap-1 text-ink-2 md:inline-flex">
            <MapPin className="h-3.5 w-3.5 text-accent" aria-hidden="true" />
            <span>Addis · ETB</span>
          </span>

          {/* EN / አማ Bilingual Toggle */}
          <div
            role="group"
            aria-label="Language"
            className="inline-flex min-h-11 items-center rounded-full border border-line bg-surface-2 p-0.5"
          >
            <button
              type="button"
              aria-pressed={locale === "en"}
              onClick={() => setLocale("en")}
              className={`min-h-9 rounded-full px-2.5 text-[11px] font-semibold transition-colors ${
                locale === "en"
                  ? "bg-surface text-ink shadow-xs"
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
                  ? "bg-surface text-ink shadow-xs"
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

          {/* Alibaba-style Top-Right Primary Orange Pill CTA */}
          <Link
            href="/merchant"
            className="hidden min-h-10 items-center gap-1.5 rounded-full bg-accent px-4 text-xs font-semibold text-accent-ink transition-colors hover:bg-accent-hover sm:inline-flex"
          >
            <Store className="h-3.5 w-3.5" aria-hidden="true" />
            <span>{locale === "am" ? "የነጋዴ ፖርታል" : "Merchant Portal"}</span>
          </Link>
        </div>
      </div>

      {/* Tier 2: Slim Alibaba × Amazon Sub-Navigation Bar */}
      {!compact && (
        <div className="border-t border-line/70 bg-surface">
          <div className="no-scrollbar mx-auto flex h-10 max-w-7xl items-center justify-between gap-4 overflow-x-auto px-4 text-xs sm:px-6">
            <nav
              aria-label="Primary marketplace navigation"
              className="flex shrink-0 items-center gap-5"
            >
              <button
                type="button"
                onClick={openMegaMenu}
                className="inline-flex min-h-9 shrink-0 items-center gap-1.5 font-semibold text-ink transition-colors hover:text-accent"
              >
                <LayoutGrid className="h-3.5 w-3.5 text-accent" aria-hidden="true" />
                <span>{locale === "am" ? "ሁሉም ምድቦች" : "All categories"}</span>
              </button>

              <Link
                href="/#storefronts"
                className="inline-flex min-h-9 shrink-0 items-center gap-1 font-medium text-ink-2 transition-colors hover:text-ink"
              >
                {locale === "am" ? "የተረጋገጡ ሱቆች" : "Verified shops"}
              </Link>

              <Link
                href="/trending"
                className="inline-flex min-h-9 shrink-0 items-center gap-1 font-medium text-ink-2 transition-colors hover:text-accent"
              >
                <Flame className="h-3.5 w-3.5 text-accent" aria-hidden="true" />
                <span>{locale === "am" ? "የዛሬ ቅናሾች" : "Today's deals"}</span>
              </Link>

              <Link
                href="/?sector=job"
                className="inline-flex min-h-9 shrink-0 items-center gap-1 font-medium text-ink-2 transition-colors hover:text-ink"
              >
                <Briefcase className="h-3.5 w-3.5 text-ink-3" aria-hidden="true" />
                <span>
                  {locale === "am" ? "ስራዎች እና እድሎች" : "Jobs & Opportunities"}
                </span>
              </Link>
            </nav>

            <div className="hidden shrink-0 items-center gap-4 text-ink-2 lg:flex">
              <Link href="/merchant" className="transition-colors hover:text-ink">
                {locale === "am" ? "በገበያ ይሽጡ" : "Sell on Telegram Gebeya"}
              </Link>
              <Link href="/legal" className="transition-colors hover:text-ink">
                {locale === "am" ? "ህጋዊ" : "Help & Legal"}
              </Link>
            </div>
          </div>
        </div>
      )}
    </header>
  );
}
