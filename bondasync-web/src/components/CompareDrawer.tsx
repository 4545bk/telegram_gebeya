"use client";

import Link from "next/link";
import { useMemo } from "react";
import { ArrowRight, ExternalLink, Scale, Trash2, Trophy, X } from "lucide-react";
import {
  buildComparisonSpecRows,
  findLowestPriceItemId,
  MAX_COMPARE_ITEMS,
} from "@/lib/compare";
import { openExternal } from "@/lib/telegram";
import { formatETB } from "./categories";
import { useCompare } from "./CompareProvider";
import { Dialog } from "./Dialog";
import { useLanguage } from "./LanguageProvider";

export function CompareDrawer() {
  const { locale } = useLanguage();
  const { items, drawerOpen, setDrawerOpen, removeCompare, clearCompare } =
    useCompare();

  const lowestPriceId = useMemo(() => findLowestPriceItemId(items), [items]);
  const specRows = useMemo(() => buildComparisonSpecRows(items), [items]);

  if (items.length === 0) return null;

  return (
    <>
      {/* Sleek Floating Compare Bar */}
      <div className="ios-pop fixed bottom-[76px] left-1/2 z-40 flex -translate-x-1/2 items-center gap-2.5 rounded-full border border-line-strong bg-surface/95 px-3 py-2 shadow-modal backdrop-blur-md lg:bottom-5">
        <div className="flex -space-x-2">
          {items.map((item) => (
            <div
              key={item.id}
              className="h-8 w-8 overflow-hidden rounded-full border-2 border-surface bg-surface-2"
            >
              {item.images[0] ? (
                <img
                  src={item.images[0]}
                  alt=""
                  width={32}
                  height={32}
                  referrerPolicy="no-referrer"
                  className="h-full w-full object-cover"
                />
              ) : (
                <img
                  src="/icon-192.png"
                  alt=""
                  width={32}
                  height={32}
                  className="h-full w-full object-cover"
                />
              )}
            </div>
          ))}
        </div>

        <button
          type="button"
          onClick={() => setDrawerOpen(true)}
          className="ios-press inline-flex min-h-9 items-center gap-1.5 rounded-full bg-accent px-3.5 text-xs font-semibold text-accent-ink transition-colors hover:bg-accent-hover"
        >
          <Scale className="h-3.5 w-3.5" aria-hidden="true" />
          <span>
            {locale === "am"
              ? `አወዳድር (${items.length}/${MAX_COMPARE_ITEMS})`
              : `Compare (${items.length}/${MAX_COMPARE_ITEMS})`}
          </span>
          <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
        </button>

        <button
          type="button"
          onClick={clearCompare}
          aria-label="Clear comparison list"
          className="flex h-9 w-9 items-center justify-center rounded-full text-ink-2 transition-colors hover:bg-surface-2 hover:text-ink"
        >
          <X className="h-4 w-4" aria-hidden="true" />
        </button>
      </div>

      {/* Full Side-by-Side Comparison Modal */}
      <Dialog
        open={drawerOpen}
        onClose={() => setDrawerOpen(false)}
        labelledBy="compare-drawer-title"
        size="lg"
      >
        <div className="flex max-h-[85dvh] flex-col">
        <div className="flex items-center justify-between gap-3 border-b border-line px-5 py-4">
          <div className="flex items-center gap-2">
            <Scale className="h-4 w-4 text-accent" aria-hidden="true" />
            <h2
              id="compare-drawer-title"
              className="font-display text-lg font-bold text-ink"
            >
              {locale === "am"
                ? `እቃዎችን አወዳድር (${items.length}/${MAX_COMPARE_ITEMS})`
                : `Side-by-side comparison (${items.length}/${MAX_COMPARE_ITEMS})`}
            </h2>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={clearCompare}
              className="inline-flex min-h-10 items-center gap-1 rounded-full border border-line px-3 text-xs font-semibold text-ink-2 transition-colors hover:border-line-strong hover:text-ink"
            >
              <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Clear</span>
            </button>
            <button
              type="button"
              onClick={() => setDrawerOpen(false)}
              aria-label="Close comparison"
              className="flex h-10 w-10 items-center justify-center rounded-full border border-line text-ink-2 transition-colors hover:border-line-strong hover:text-ink"
            >
              <X className="h-4 w-4" aria-hidden="true" />
            </button>
          </div>
        </div>

        <div className="flex-1 overflow-auto p-4 sm:p-5">
          <div className="min-w-[540px]">
            {/* Product Header Row */}
            <div
              className="grid gap-3"
              style={{
                gridTemplateColumns: `140px repeat(${items.length}, minmax(0, 1fr))`,
              }}
            >
              <div className="flex items-end pb-2 text-xs font-semibold uppercase tracking-wide text-ink-3">
                Listing
              </div>
              {items.map((item) => {
                const isBestPrice = lowestPriceId === item.id;
                const detailHref = `/p/${encodeURIComponent(item.channel)}/${item.messageId}`;
                return (
                  <div
                    key={item.id}
                    className={`relative flex flex-col rounded-2xl border p-3 ${
                      isBestPrice
                        ? "border-accent bg-accent-soft/30"
                        : "border-line bg-surface"
                    }`}
                  >
                    <button
                      type="button"
                      onClick={() => removeCompare(item.id)}
                      aria-label={`Remove ${item.title} from compare`}
                      className="absolute right-2 top-2 z-10 flex h-8 w-8 items-center justify-center rounded-full border border-line bg-surface/90 text-ink-2 transition-colors hover:text-ink"
                    >
                      <X className="h-3.5 w-3.5" aria-hidden="true" />
                    </button>

                    <Link
                      href={detailHref}
                      onClick={() => setDrawerOpen(false)}
                      className="aspect-[4/3] overflow-hidden rounded-xl bg-surface-2"
                    >
                      {item.images[0] ? (
                        <img
                          src={item.images[0]}
                          alt={item.title}
                          width={320}
                          height={240}
                          referrerPolicy="no-referrer"
                          className="h-full w-full object-cover"
                        />
                      ) : (
                        <span className="flex h-full items-center justify-center text-xs text-ink-3">
                          No photo
                        </span>
                      )}
                    </Link>

                    <Link
                      href={detailHref}
                      onClick={() => setDrawerOpen(false)}
                      className="mt-2.5 line-clamp-2 text-xs font-semibold text-ink hover:text-accent"
                    >
                      {item.title}
                    </Link>

                    <div className="mt-2 flex flex-wrap items-center gap-1.5">
                      <span className="text-base font-bold tabular-nums text-ink">
                        {formatETB(item.priceETB)}
                      </span>
                      {isBestPrice && (
                        <span className="inline-flex items-center gap-1 rounded-full bg-accent px-2 py-0.5 text-[10px] font-bold text-accent-ink">
                          <Trophy className="h-3 w-3" aria-hidden="true" />
                          Lowest Price
                        </span>
                      )}
                    </div>

                    <div className="mt-3 flex flex-wrap gap-1.5">
                      <a
                        href={item.postUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        onClick={(e) => {
                          e.preventDefault();
                          openExternal(item.postUrl);
                        }}
                        className="inline-flex min-h-9 flex-1 items-center justify-center gap-1 rounded-full bg-accent px-3 text-[11px] font-semibold text-accent-ink transition-colors hover:bg-accent-hover"
                      >
                        <span>Telegram</span>
                        <ExternalLink className="h-3 w-3" aria-hidden="true" />
                      </a>
                      <Link
                        href={detailHref}
                        onClick={() => setDrawerOpen(false)}
                        className="inline-flex min-h-9 items-center justify-center rounded-full border border-line bg-surface px-3 text-[11px] font-semibold text-ink hover:border-line-strong"
                      >
                        Details
                      </Link>
                    </div>
                  </div>
                );
              })}
            </div>

            {/* Structured Spec Matrix */}
            <div className="mt-4 divide-y divide-line overflow-hidden rounded-2xl border border-line">
              {specRows.map((row) => (
                <div
                  key={row.label}
                  className="grid items-center gap-3 px-3 py-2.5 text-xs odd:bg-surface-2/40"
                  style={{
                    gridTemplateColumns: `140px repeat(${items.length}, minmax(0, 1fr))`,
                  }}
                >
                  <span className="font-semibold text-ink-2">{row.label}</span>
                  {row.values.map((val, idx) => (
                    <span key={`${row.label}-${idx}`} className="text-ink">
                      {val ?? <span className="text-ink-3">—</span>}
                    </span>
                  ))}
                </div>
              ))}
            </div>
          </div>
        </div>
        </div>
      </Dialog>
    </>
  );
}
