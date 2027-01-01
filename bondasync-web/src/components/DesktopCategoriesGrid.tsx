"use client";

import Link from "next/link";
import {
  CATEGORIES,
  buildMobileCategoryHref,
  type MobileCategoryStats,
} from "@/lib/categories";
import { useLanguage } from "./LanguageProvider";

interface DesktopCategoriesGridProps {
  stats: MobileCategoryStats;
}

export function DesktopCategoriesGrid({ stats }: DesktopCategoriesGridProps) {
  const { locale, t } = useLanguage();
  const isAm = locale === "am";

  return (
    <div className="mx-auto hidden max-w-[1680px] px-6 py-8 md:block lg:px-8">
      <div className="mb-6 flex items-baseline justify-between gap-4">
        <h1 className="font-display text-2xl font-bold text-ink">
          {isAm ? "ሁሉም ምድቦች" : "All Categories"}
        </h1>
        <Link
          href="/"
          className="text-sm font-semibold text-accent hover:underline"
        >
          {t("backToMarketplace")} →
        </Link>
      </div>

      <div className="grid grid-cols-2 gap-5 lg:grid-cols-4">
        {CATEGORIES.map((group) => {
          const visibleSubs = group.subs.filter(
            (s) => (stats[`${group.slug}/${s.slug}`]?.count ?? 0) > 0
          );
          const totalInGroup = visibleSubs.reduce(
            (sum, s) => sum + (stats[`${group.slug}/${s.slug}`]?.count ?? 0),
            0
          );
          return (
            <section
              key={group.slug}
              className="rounded-2xl border border-line bg-surface p-5"
            >
              <div className="flex items-center justify-between gap-2">
                <Link
                  href={buildMobileCategoryHref(group)}
                  className="font-display text-lg font-bold text-ink hover:text-accent"
                >
                  {isAm ? group.am : group.en}
                </Link>
                <span className="text-xs font-medium text-ink-3 tabular-nums">
                  {totalInGroup}
                </span>
              </div>
              <ul className="mt-3 space-y-1.5 text-sm text-ink-2">
                {visibleSubs.map((sub) => (
                  <li key={sub.slug}>
                    <Link
                      href={buildMobileCategoryHref(group, sub)}
                      className="flex items-center justify-between rounded-lg px-2 py-1 transition-colors hover:bg-surface-2 hover:text-ink"
                    >
                      <span>{sub.en}</span>
                      <span className="text-xs text-ink-3 tabular-nums">
                        {stats[`${group.slug}/${sub.slug}`]?.count ?? 0}
                      </span>
                    </Link>
                  </li>
                ))}
              </ul>
            </section>
          );
        })}
      </div>
    </div>
  );
}
