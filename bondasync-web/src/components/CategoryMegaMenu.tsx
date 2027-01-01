"use client";

import Link from "next/link";
import { Suspense, useEffect, useState } from "react";
import {
  Briefcase,
  ChevronRight,
  Flame,
  LayoutGrid,
  Star,
  X,
} from "lucide-react";
import { getCategoryLabel } from "@/lib/i18n";
import type { MobileCategoryStats } from "@/lib/categories";
import type { Category } from "@/lib/listings";
import { CATEGORY_META } from "./categories";
import { useLanguage } from "./LanguageProvider";
import { MobileCategories } from "./mobile/MobileCategories";

export interface MegaMenuTile {
  label: string;
  href: string;
  image: string | null;
  hot?: boolean;
}

export interface CategoryShowcaseData {
  forYou: MegaMenuTile[];
  byCategory: Record<string, MegaMenuTile[]>;
  spotlight: Array<{
    category: Category;
    label: string;
    image: string | null;
    count: number;
  }>;
}

const ORDERED_CATEGORIES: Category[] = [
  "phones",
  "fashion",
  "shoes",
  "electronics",
  "furniture",
  "cosmetics",
  "cars",
  "toys",
  "home",
  "other",
];

interface CategoryMegaMenuProps {
  open: boolean;
  initialCategory?: string;
  onClose: () => void;
  showcase: CategoryShowcaseData;
  mobileStats?: MobileCategoryStats;
}

export function CategoryMegaMenu({
  open,
  initialCategory = "for_you",
  onClose,
  showcase,
  mobileStats,
}: CategoryMegaMenuProps) {
  const { locale } = useLanguage();
  const [activeKey, setActiveKey] = useState<string>(initialCategory);

  useEffect(() => {
    if (open) {
      setActiveKey(initialCategory || "for_you");
    }
  }, [open, initialCategory]);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open, onClose]);

  if (!open) return null;

  const isForYou = activeKey === "for_you";
  const activeTiles: MegaMenuTile[] = isForYou
    ? showcase.forYou
    : showcase.byCategory[activeKey] ?? [];
  const activeHeading = isForYou
    ? locale === "am"
      ? "ለእርስዎ የተመረጡ ምድቦች"
      : "Categories for you"
    : getCategoryLabel(activeKey as Category, locale);

  const mobileInitialGroup =
    initialCategory === "cosmetics"
      ? "beauty"
      : initialCategory === "furniture"
        ? "home"
        : initialCategory === "for_you" || initialCategory === "other" || initialCategory === "toys"
          ? "fashion"
          : initialCategory;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Browse categories"
      className="fixed inset-0 z-50 flex items-center justify-center bg-ink/45 p-0 backdrop-blur-xs md:p-6"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      {mobileStats && (
        <Suspense fallback={null}>
          <MobileCategories
            stats={mobileStats}
            initialGroup={mobileInitialGroup}
            onClose={onClose}
          />
        </Suspense>
      )}

      <div
        className={`${
          mobileStats ? "hidden md:flex" : "flex"
        } h-dvh w-full max-w-5xl flex-col overflow-hidden bg-surface shadow-card sm:h-[620px] sm:flex-row sm:rounded-3xl sm:border sm:border-line`}
      >
        {/* Left Category Rail (Alibaba style) */}
        <aside className="flex shrink-0 flex-row gap-1 overflow-x-auto border-b border-line bg-surface-2 p-2 sm:w-64 sm:flex-col sm:overflow-y-auto sm:border-b-0 sm:border-r sm:p-3">
          <button
            type="button"
            onClick={() => setActiveKey("for_you")}
            onMouseEnter={() => setActiveKey("for_you")}
            className={`flex min-h-11 shrink-0 items-center justify-between gap-2 rounded-xl px-3 text-left text-xs font-semibold transition-colors ${
              activeKey === "for_you"
                ? "bg-surface text-accent shadow-xs"
                : "text-ink hover:bg-surface/70"
            }`}
          >
            <span className="inline-flex items-center gap-2.5 truncate">
              <Star className="h-4 w-4 shrink-0" aria-hidden="true" />
              <span className="truncate">
                {locale === "am" ? "ለእርስዎ" : "Categories for you"}
              </span>
            </span>
            <ChevronRight
              className="hidden h-3.5 w-3.5 shrink-0 text-ink-3 sm:block"
              aria-hidden="true"
            />
          </button>

          {ORDERED_CATEGORIES.map((cat) => {
            const meta = CATEGORY_META[cat];
            const Icon = meta.icon;
            const tiles = showcase.byCategory[cat];
            if (!tiles || tiles.length === 0) return null;
            const active = activeKey === cat;
            return (
              <button
                key={cat}
                type="button"
                onClick={() => setActiveKey(cat)}
                onMouseEnter={() => setActiveKey(cat)}
                className={`flex min-h-11 shrink-0 items-center justify-between gap-2 rounded-xl px-3 text-left text-xs font-medium transition-colors ${
                  active
                    ? "bg-surface font-semibold text-accent shadow-xs"
                    : "text-ink-2 hover:bg-surface/70 hover:text-ink"
                }`}
              >
                <span className="inline-flex items-center gap-2.5 truncate">
                  <Icon className="h-4 w-4 shrink-0" aria-hidden="true" />
                  <span className="truncate">{getCategoryLabel(cat, locale)}</span>
                </span>
                <ChevronRight
                  className="hidden h-3.5 w-3.5 shrink-0 text-ink-3 sm:block"
                  aria-hidden="true"
                />
              </button>
            );
          })}

          <div className="hidden border-t border-line pt-2 sm:mt-2 sm:block">
            <Link
              href="/?sector=job"
              onClick={onClose}
              className="flex min-h-11 items-center justify-between gap-2 rounded-xl px-3 text-xs font-medium text-ink-2 transition-colors hover:bg-surface hover:text-accent"
            >
              <span className="inline-flex items-center gap-2.5 truncate">
                <Briefcase className="h-4 w-4 shrink-0" aria-hidden="true" />
                <span>
                  {locale === "am" ? "ስራዎች እና እድሎች" : "Jobs & Opportunities"}
                </span>
              </span>
              <ChevronRight className="h-3.5 w-3.5 text-ink-3" aria-hidden="true" />
            </Link>
          </div>
        </aside>

        {/* Right Circular Visual Photo Grid (Alibaba Screenshots #1-#4) */}
        <div className="flex flex-1 flex-col overflow-hidden bg-surface">
          <div className="flex items-center justify-between gap-3 border-b border-line px-5 py-4">
            <div className="flex items-center gap-3">
              <h2 className="font-display text-lg font-semibold text-ink">
                {activeHeading}
              </h2>
              {!isForYou && (
                <Link
                  href={`/?category=${encodeURIComponent(activeKey)}`}
                  onClick={onClose}
                  className="text-xs font-semibold text-accent underline underline-offset-2 hover:text-accent-hover"
                >
                  {locale === "am" ? "ሁሉንም ይመልከቱ" : "Browse all selections"}
                </Link>
              )}
            </div>
            <button
              type="button"
              onClick={onClose}
              aria-label="Close category explorer"
              className="inline-flex min-h-11 min-w-11 items-center justify-center rounded-full text-ink-2 transition-colors hover:bg-surface-2 hover:text-ink"
            >
              <X className="h-5 w-5" aria-hidden="true" />
            </button>
          </div>

          <div className="flex-1 overflow-y-auto p-5">
            <div className="grid grid-cols-3 gap-x-4 gap-y-6 sm:grid-cols-4 md:grid-cols-5 lg:grid-cols-6">
              {activeTiles.map((tile) => (
                <Link
                  key={`${activeKey}-${tile.label}-${tile.href}`}
                  href={tile.href}
                  onClick={onClose}
                  className="group flex flex-col items-center text-center"
                >
                  <div className="relative h-20 w-20 overflow-hidden rounded-full border border-line bg-surface-2 transition-transform duration-200 motion-safe:group-hover:scale-105 sm:h-22 sm:w-22">
                    {tile.image ? (
                      <img
                        src={tile.image}
                        alt={tile.label}
                        width={88}
                        height={88}
                        loading="lazy"
                        decoding="async"
                        referrerPolicy="no-referrer"
                        className="h-full w-full object-cover"
                      />
                    ) : (
                      <div className="flex h-full w-full items-center justify-center text-ink-3">
                        <LayoutGrid className="h-6 w-6" aria-hidden="true" />
                      </div>
                    )}
                    {tile.hot && (
                      <span
                        title="Trending"
                        className="absolute right-1 top-1 inline-flex h-5 w-5 items-center justify-center rounded-full bg-accent text-accent-ink shadow-xs"
                      >
                        <Flame className="h-3 w-3" aria-hidden="true" />
                      </span>
                    )}
                  </div>
                  <span className="mt-2 line-clamp-2 text-xs font-medium text-ink transition-colors group-hover:text-accent">
                    {tile.label}
                  </span>
                </Link>
              ))}

              {/* Alibaba "View all" Circle Tile */}
              <Link
                href={isForYou ? "/trending" : `/?category=${encodeURIComponent(activeKey)}`}
                onClick={onClose}
                className="group flex flex-col items-center text-center"
              >
                <div className="flex h-20 w-20 items-center justify-center rounded-full border border-line bg-surface-2 text-ink-2 transition-colors group-hover:border-accent group-hover:bg-accent-soft group-hover:text-accent sm:h-22 sm:w-22">
                  <LayoutGrid className="h-6 w-6" aria-hidden="true" />
                </div>
                <span className="mt-2 text-xs font-semibold text-ink-2 group-hover:text-accent">
                  {locale === "am" ? "ሁሉንም" : "View all"}
                </span>
              </Link>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
