"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { History, ImageOff } from "lucide-react";
import {
  clearRecentlyViewed,
  readRecentlyViewed,
  type RecentListingSnapshot,
} from "@/lib/recently-viewed";
import { formatETB } from "./categories";
import { useLanguage } from "./LanguageProvider";

export function RecentlyViewedRail() {
  const { locale } = useLanguage();
  const [recent, setRecent] = useState<RecentListingSnapshot[]>([]);

  useEffect(() => {
    setRecent(readRecentlyViewed());
  }, []);

  if (recent.length === 0) return null;

  return (
    <section aria-labelledby="recently-viewed-heading" className="mb-8 sm:mb-10">
      <div className="mb-3 flex items-center justify-between gap-2">
        <h2
          id="recently-viewed-heading"
          className="inline-flex items-center gap-1.5 text-xs font-semibold text-ink-2"
        >
          <History className="h-3.5 w-3.5 text-accent" aria-hidden="true" />
          {locale === "am" ? "በቅርቡ የታዩ" : "Recently viewed"}
        </h2>
        <button
          type="button"
          onClick={() => {
            clearRecentlyViewed();
            setRecent([]);
          }}
          className="text-xs font-medium text-ink-3 transition-colors hover:text-ink"
        >
          {locale === "am" ? "አጽዳ" : "Clear"}
        </button>
      </div>

      <div className="no-scrollbar -mx-4 flex snap-x scroll-px-4 gap-2.5 overflow-x-auto px-4 pb-1 sm:mx-0 sm:scroll-px-0 sm:px-0">
        {recent.map((item) => (
          <Link
            key={item.id}
            href={`/p/${encodeURIComponent(item.channel)}/${item.messageId}`}
            className="group flex w-56 shrink-0 snap-start items-center gap-2.5 rounded-2xl border border-line bg-surface p-2 transition-shadow motion-safe:hover:shadow-card"
          >
            <div className="h-14 w-14 shrink-0 overflow-hidden rounded-xl bg-surface-2">
              {item.image ? (
                <img
                  src={item.image}
                  alt={item.title}
                  width={56}
                  height={56}
                  loading="lazy"
                  decoding="async"
                  referrerPolicy="no-referrer"
                  className="h-full w-full object-cover"
                />
              ) : (
                <div className="flex h-full w-full items-center justify-center text-ink-3">
                  <ImageOff className="h-4 w-4" aria-hidden="true" />
                </div>
              )}
            </div>
            <div className="min-w-0 flex-1">
              <p className="truncate text-xs font-bold text-ink tabular-nums">
                {formatETB(item.priceETB)}
              </p>
              <p className="mt-0.5 line-clamp-1 text-xs font-medium text-ink transition-colors group-hover:text-accent">
                {item.title}
              </p>
              <p className="mt-0.5 truncate text-[11px] text-ink-3" translate="no">
                @{item.channel}
              </p>
            </div>
          </Link>
        ))}
      </div>
    </section>
  );
}
