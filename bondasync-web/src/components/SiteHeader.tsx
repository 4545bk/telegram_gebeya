"use client";

import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import {
  Bookmark,
  Briefcase,
  Check,
  ChevronDown,
  Flame,
  LayoutGrid,
  MapPin,
  Store,
} from "lucide-react";
import { ETHIOPIAN_CITIES, getCityLabel } from "@/lib/cities";
import { useCity } from "./CityProvider";
import { useLanguage } from "./LanguageProvider";
import { PushBellButton } from "./PushBellButton";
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
  const { city, strictCity, setCity, setStrictCity } = useCity();
  const { savedCount, setDrawerOpen } = useWatchlist();
  const [cityOpen, setCityOpen] = useState(false);
  const cityMenuRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!cityOpen) return;
    const onPointerDown = (e: MouseEvent) => {
      if (cityMenuRef.current && !cityMenuRef.current.contains(e.target as Node)) {
        setCityOpen(false);
      }
    };
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") setCityOpen(false);
    };
    document.addEventListener("mousedown", onPointerDown);
    document.addEventListener("keydown", onKeyDown);
    return () => {
      document.removeEventListener("mousedown", onPointerDown);
      document.removeEventListener("keydown", onKeyDown);
    };
  }, [cityOpen]);

  const openMegaMenu = () => {
    if (typeof window !== "undefined") {
      window.dispatchEvent(
        new CustomEvent("tg:open-mega-menu", { detail: { category: "for_you" } })
      );
    }
  };

  return (
    <header className="sticky top-0 z-30 shadow-xs">
      {/* Tier 1: Full-Width Alibaba-Proportion Midnight Slate Sticky Brand Bar */}
      <div className="bg-brand pt-[var(--safe-top)] text-accent-ink">
        <div className="mx-auto flex h-15 w-full items-center justify-between gap-2 px-4 py-2 sm:h-[68px] sm:gap-3 sm:px-7 lg:px-12 xl:px-14">
          <Link
            href="/"
            className="group flex min-h-11 min-w-0 items-center gap-2.5 rounded-xl py-1 pr-2 sm:gap-3"
            translate="no"
          >
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src="/logo-white.png"
              alt=""
              width={38}
              height={38}
              aria-hidden="true"
              className="h-8 w-8 shrink-0 object-contain transition-transform duration-200 ease-out group-hover:scale-105 sm:h-9 sm:w-9"
            />
            <span className="flex min-w-0 flex-col leading-none">
              <span className="truncate font-display text-lg font-bold tracking-tight text-accent-ink sm:text-[21px]">
                HuluTera
              </span>
              <span
                lang="am"
                className="hidden text-[10px] font-medium tracking-wide text-accent-ink/70 sm:block"
              >
                ሁሉ ተራ
              </span>
            </span>
          </Link>

          <div className="flex shrink-0 items-center gap-1.5 text-xs font-medium sm:gap-2.5">
            {/* Interactive All-Ethiopia City Switcher */}
            <div ref={cityMenuRef} className="relative">
              <button
                type="button"
                onClick={() => setCityOpen((prev) => !prev)}
                aria-expanded={cityOpen}
                aria-haspopup="listbox"
                aria-label={
                  locale === "am" ? "ከተማ ይምረጡ" : "Choose Ethiopian city"
                }
                className={`inline-flex min-h-9 items-center gap-1 rounded-full border px-2.5 text-xs font-semibold transition-colors sm:min-h-9 sm:px-3.5 ${
                  city
                    ? "border-surface bg-surface text-brand shadow-xs"
                    : "border-accent-ink/20 bg-accent-ink/10 text-accent-ink hover:border-accent-ink/35 hover:bg-accent-ink/20"
                }`}
              >
                <MapPin className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                <span className="max-w-[84px] truncate sm:max-w-[120px]">
                  {getCityLabel(city, locale)}
                </span>
                <ChevronDown
                  className={`h-3.5 w-3.5 shrink-0 transition-transform ${
                    cityOpen ? "rotate-180" : ""
                  }`}
                  aria-hidden="true"
                />
              </button>

              {cityOpen && (
                <div
                  role="listbox"
                  aria-label={locale === "am" ? "የኢትዮጵያ ከተሞች" : "Ethiopian cities"}
                  className="ios-pop absolute right-0 top-[calc(100%+6px)] z-50 w-64 overflow-hidden rounded-2xl border border-line bg-surface p-2 text-ink shadow-modal"
                >
                  <div className="px-2.5 pb-1.5 pt-1">
                    <p className="text-[11px] font-bold uppercase tracking-wide text-ink-3">
                      {locale === "am" ? "ከተማዎን ይምረጡ" : "Shop by Ethiopian City"}
                    </p>
                    <p className="mt-0.5 text-[11px] text-ink-2">
                      {locale === "am"
                        ? "የከተማዎ ሱቆች መጀመሪያ ይታያሉ"
                        : "Boosts local shops to the top first"}
                    </p>
                  </div>

                  <div className="max-h-64 space-y-0.5 overflow-y-auto py-1">
                    <button
                      type="button"
                      role="option"
                      aria-selected={city === null}
                      onClick={() => {
                        setCity(null);
                        setCityOpen(false);
                      }}
                      className={`flex min-h-10 w-full items-center justify-between rounded-xl px-2.5 text-left text-xs font-semibold transition-colors ${
                        city === null
                          ? "bg-accent-soft text-accent"
                          : "text-ink hover:bg-surface-2"
                      }`}
                    >
                      <span>
                        {locale === "am" ? "መላው ኢትዮጵያ (ሁሉም)" : "All Ethiopia"}
                      </span>
                      {city === null && <Check className="h-3.5 w-3.5" aria-hidden="true" />}
                    </button>

                    {ETHIOPIAN_CITIES.map((entry) => {
                      const active = city === entry.name;
                      return (
                        <button
                          key={entry.slug}
                          type="button"
                          role="option"
                          aria-selected={active}
                          onClick={() => {
                            setCity(entry.name);
                            setCityOpen(false);
                          }}
                          className={`flex min-h-10 w-full items-center justify-between rounded-xl px-2.5 text-left text-xs font-medium transition-colors ${
                            active
                              ? "bg-accent-soft font-semibold text-accent"
                              : "text-ink hover:bg-surface-2"
                          }`}
                        >
                          <span className="truncate">
                            {locale === "am" ? entry.am : entry.name}
                            <span className="ml-1.5 text-[11px] text-ink-3">
                              {locale === "am" ? entry.name : entry.am}
                            </span>
                          </span>
                          {active && <Check className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />}
                        </button>
                      );
                    })}
                  </div>

                  {city && (
                    <div className="mt-1 border-t border-line pt-2">
                      <button
                        type="button"
                        role="switch"
                        aria-checked={strictCity}
                        onClick={() => setStrictCity(!strictCity)}
                        className="flex min-h-10 w-full items-center justify-between rounded-xl px-2.5 text-left text-[11px] font-semibold text-ink transition-colors hover:bg-surface-2"
                      >
                        <span>
                          {locale === "am"
                            ? `የ${getCityLabel(city, "am")} ብቻ አሳይ`
                            : `Only show ${city}`}
                        </span>
                        <span
                          className={`inline-flex h-5 w-9 items-center rounded-full p-0.5 transition-colors ${
                            strictCity ? "bg-accent justify-end" : "bg-line justify-start"
                          }`}
                        >
                          <span className="h-4 w-4 rounded-full bg-surface shadow-xs" />
                        </span>
                      </button>
                    </div>
                  )}
                </div>
              )}
            </div>

            {/* EN / አማ Bilingual Toggle */}
            <div
              role="group"
              aria-label="Language"
              className="inline-flex min-h-9 items-center rounded-full border border-accent-ink/20 bg-accent-ink/10 p-0.5"
            >
              <button
                type="button"
                aria-pressed={locale === "en"}
                onClick={() => setLocale("en")}
                className={`min-h-8 rounded-full px-2.5 text-[11px] font-semibold transition-colors ${
                  locale === "en"
                    ? "bg-surface text-brand shadow-xs"
                    : "text-accent-ink/80 hover:text-accent-ink"
                }`}
              >
                EN
              </button>
              <button
                type="button"
                lang="am"
                aria-pressed={locale === "am"}
                onClick={() => setLocale("am")}
                className={`min-h-8 rounded-full px-2.5 text-[11px] font-semibold transition-colors ${
                  locale === "am"
                    ? "bg-surface text-brand shadow-xs"
                    : "text-accent-ink/80 hover:text-accent-ink"
                }`}
              >
                አማ
              </button>
            </div>

            {/* Native Web Push Alert Bell (auto-hides if VAPID unset or in Telegram WebView) */}
            <PushBellButton variant="dark" />

            {/* Saved Watchlist Trigger */}
            <button
              type="button"
              onClick={() => setDrawerOpen(true)}
              aria-label={`${t("watchlistTitle")} (${savedCount})`}
              className="inline-flex min-h-9 items-center gap-1.5 rounded-full border border-accent-ink/20 bg-accent-ink/10 px-3 text-xs font-semibold text-accent-ink transition-colors hover:border-accent-ink/35 hover:bg-accent-ink/20"
            >
              <Bookmark
                className={`h-4 w-4 ${
                  savedCount > 0 ? "fill-accent-ink text-accent-ink" : "text-accent-ink/80"
                }`}
                aria-hidden="true"
              />
              <span className="hidden sm:inline">{t("headerSaved")}</span>
              <span
                className={`rounded-full px-1.5 py-0.5 text-[11px] font-semibold tabular-nums ${
                  savedCount > 0
                    ? "bg-surface text-brand"
                    : "bg-accent-ink/15 text-accent-ink/85"
                }`}
              >
                {savedCount}
              </span>
            </button>

            {/* High-Contrast White Primary Pill CTA on Midnight Slate */}
            <Link
              href="/merchant"
              className="hidden min-h-9 items-center gap-1.5 rounded-full bg-surface px-4 text-xs font-bold text-brand shadow-xs transition-colors hover:bg-surface-2 sm:inline-flex"
            >
              <Store className="h-3.5 w-3.5" aria-hidden="true" />
              <span>{locale === "am" ? "የነጋዴ ፖርታል" : "Merchant Portal"}</span>
            </Link>
          </div>
        </div>
      </div>

      {/* Tier 2: Full-Width Crisp White Sub-Navigation Bar (Desktop & Tablet >= 768px only) */}
      {!compact && (
        <div className="hidden border-b border-line bg-surface/95 backdrop-blur-md md:block">
          <div className="no-scrollbar mx-auto flex h-10 w-full items-center justify-between gap-4 overflow-x-auto px-4 text-xs sm:px-7 lg:px-12 xl:px-14">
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
                href="/shops"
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
              <Link href="/submit" className="font-semibold text-accent transition-colors hover:underline">
                {locale === "am" ? "+ ቻናል ያስገቡ" : "+ Add Channel"}
              </Link>
              <Link href="/merchant" className="transition-colors hover:text-ink">
                {locale === "am" ? "በሁሉ ተራ ይሽጡ" : "Sell on HuluTera"}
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
