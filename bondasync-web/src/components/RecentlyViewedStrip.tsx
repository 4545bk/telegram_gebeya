"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { Clock, X } from "lucide-react";
import {
  clearRecentlyViewed,
  readRecentlyViewed,
  type RecentListingSnapshot,
} from "@/lib/recently-viewed";
import { formatETB } from "./categories";
import { useLanguage } from "./LanguageProvider";

export function RecentlyViewedStrip() {
  const { locale } = useLanguage();
  const [recent, setRecent] = useState<RecentListingSnapshot[]>([]);

  useEffect(() => {
    setRecent(readRecentlyViewed());
  }, []);

  if (recent.length < 2) return null;

  return (
    <section
      aria-label={locale === "am" ? "በቅርቡ የታዩ እቃዎች" : "Recently viewed items"}
      className="mb-6 rounded-2xl border border-line bg-surface p-4"
    >
      <div className="mb-3 flex items-center justify-between gap-2">
        <div className="flex items-center gap-1.5">
          <Clock className="h-4 w-4 text-accent" aria-hidden="true" />
          <h2 className="font-display text-sm font-bold text-ink sm:text-base">
            {locale === "am" ? "በቅርቡ የተመለከቷቸው" : "Continue shopping · Recently viewed"}
          </h2>
        </div>
        <button
          type="button"
          onClick={() => {
            clearRecentlyViewed();
            setRecent([]);
          }}
          className="inline-flex min-h-8 items-center gap-1 rounded-full px-2.5 text-[11px] font-semibold text-ink-3 transition-colors hover:bg-surface-2 hover:text-ink"
        >
          <X className="h-3 w-3" aria-hidden="true" />
          <span>{locale === "am" ? "አጽዳ" : "Clear"}</span>
        </button>
      </div>

      <div className="no-scrollbar flex gap-2.5 overflow-x-auto pb-1">
        {recent.slice(0, 8).map((entry) => (
          <Link
            key={entry.id}
            href={`/p/${encodeURIComponent(entry.channel)}/${entry.messageId}`}
            className="ios-press group flex w-36 shrink-0 flex-col overflow-hidden rounded-xl border border-line bg-surface transition-colors hover:border-line-strong sm:w-40"
          >
            <div className="aspect-[4/3] overflow-hidden bg-surface-2">
              {entry.image ? (
                <img
                  src={entry.image}
                  alt={entry.title}
                  width={160}
                  height={120}
                  loading="lazy"
                  referrerPolicy="no-referrer"
                  className="h-full w-full object-cover transition-transform duration-300 group-hover:scale-105"
                />
              ) : (
                <span className="flex h-full items-center justify-center text-[11px] text-ink-3">
                  No photo
                </span>
              )}
            </div>
            <div className="p-2">
              <p className="line-clamp-1 text-xs font-medium text-ink group-hover:text-accent">
                {entry.title}
              </p>
              <p className="mt-0.5 truncate text-xs font-bold tabular-nums text-ink">
                {formatETB(entry.priceETB)}
              </p>
              <p className="truncate text-[10px] text-ink-3" translate="no">
                @{entry.channel}
              </p>
            </div>
          </Link>
        ))}
      </div>
    </section>
  );
}
