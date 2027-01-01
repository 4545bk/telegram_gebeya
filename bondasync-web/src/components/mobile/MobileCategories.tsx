"use client";

import Image from "next/image";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { useEffect, useState } from "react";
import { Search, X } from "lucide-react";
import {
  CATEGORIES,
  buildMobileCategoryHref,
  type MobileCategoryStats,
} from "@/lib/categories";
import { useLanguage } from "../LanguageProvider";

interface MobileCategoriesProps {
  stats: MobileCategoryStats;
  initialGroup?: string;
  onClose?: () => void;
}

export function MobileCategories({
  stats,
  initialGroup = "fashion",
  onClose,
}: MobileCategoriesProps) {
  const { locale, t } = useLanguage();
  const searchParams = useSearchParams();
  const queryGroup = onClose ? null : searchParams.get("group");
  const resolvedInitial =
    queryGroup && CATEGORIES.some((g) => g.slug === queryGroup)
      ? queryGroup
      : initialGroup;
  const [active, setActive] = useState(resolvedInitial);

  useEffect(() => {
    if (resolvedInitial && CATEGORIES.some((g) => g.slug === resolvedInitial)) {
      setActive(resolvedInitial);
    }
  }, [resolvedInitial]);

  const group = CATEGORIES.find((g) => g.slug === active) ?? CATEGORIES[0];
  const visible = group.subs.filter(
    (s) => (stats[`${group.slug}/${s.slug}`]?.count ?? 0) > 0
  );

  const groupLabel = locale === "am" ? group.am : group.en;

  return (
    <div
      className={`flex flex-col bg-canvas font-sans text-ink md:hidden ${
        onClose ? "h-dvh w-full" : "h-[calc(100dvh-7.5rem)]"
      }`}
    >
      <div className="bg-brand px-3.5 py-3 text-accent-ink">
        <div className="mb-2.5 flex items-center justify-between gap-2">
          <h1 className="text-xl font-bold">{t("tabCategories")}</h1>
          {onClose && (
            <button
              type="button"
              onClick={onClose}
              aria-label={locale === "am" ? "ዝጋ" : "Close"}
              className="inline-flex h-10 w-10 items-center justify-center rounded-full bg-accent-ink/15 text-accent-ink"
            >
              <X size={18} aria-hidden="true" />
            </button>
          )}
        </div>
        <form
          action="/"
          method="get"
          className="flex h-11 items-center gap-2 rounded-full bg-canvas px-4 text-ink transition-shadow focus-within:ring-2 focus-within:ring-accent-ink/40"
        >
          <Search size={16} aria-hidden="true" className="shrink-0 text-ink-3" />
          <input
            name="q"
            aria-label={t("mobileSearchProducts")}
            placeholder={t("mobileSearchProducts")}
            className="min-w-0 flex-1 border-0 bg-transparent text-base text-ink outline-none placeholder:text-ink-3 focus:outline-none focus-visible:outline-none"
          />
        </form>
      </div>

      <div className="flex min-h-0 flex-1">
        <div className="w-[104px] shrink-0 overflow-y-auto bg-surface-2">
          {CATEGORIES.map((g) => {
            const label = locale === "am" ? g.am : g.en;
            const isSelected = g.slug === group.slug;
            return (
              <button
                key={g.slug}
                type="button"
                onClick={() => setActive(g.slug)}
                aria-pressed={isSelected}
                className={`block min-h-16 w-full border-l-4 px-2.5 text-left text-[13px] font-semibold transition-colors ${
                  isSelected
                    ? "border-brand bg-canvas text-ink"
                    : "border-transparent text-ink-2"
                }`}
              >
                {label}
              </button>
            );
          })}
        </div>

        <div className="min-w-0 flex-1 overflow-y-auto px-2.5 py-3.5">
          <div className="mb-3.5 flex items-center justify-between gap-2">
            <h2 className="font-bold text-ink">{groupLabel}</h2>
            <Link
              href={buildMobileCategoryHref(group)}
              onClick={onClose}
              className="shrink-0 py-2 text-[13px] font-semibold text-ink"
            >
              {t("mobileSeeAll")}
            </Link>
          </div>

          {visible.length === 0 && (
            <p className="text-sm text-ink-2">{t("mobileEmptyCategory")}</p>
          )}

          <div className="grid grid-cols-3 gap-x-1.5 gap-y-4">
            {visible.map((s) => {
              const stat = stats[`${group.slug}/${s.slug}`];
              const subLabel = locale === "am" ? s.am : s.en;
              return (
                <Link
                  key={s.slug}
                  href={buildMobileCategoryHref(group, s)}
                  onClick={onClose}
                  className="flex min-w-0 flex-col items-center gap-1.5 text-center text-xs text-ink"
                >
                  <span className="relative flex aspect-square w-full max-w-[76px] items-center justify-center overflow-hidden rounded-full bg-accent-soft text-xl font-bold text-brand">
                    {stat?.image ? (
                      <Image
                        src={stat.image}
                        alt=""
                        fill
                        sizes="76px"
                        className="object-cover"
                      />
                    ) : (
                      subLabel.charAt(0)
                    )}
                  </span>
                  <span className="line-clamp-2 w-full leading-tight">
                    {subLabel}
                  </span>
                </Link>
              );
            })}
          </div>
        </div>
      </div>
    </div>
  );
}
