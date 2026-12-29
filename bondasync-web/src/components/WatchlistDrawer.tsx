"use client";

import Link from "next/link";
import { useState } from "react";
import {
  Bookmark,
  Columns3,
  ExternalLink,
  ImageOff,
  Trash2,
  X,
} from "lucide-react";
import { openExternal } from "@/lib/telegram";
import { formatETB } from "./categories";
import { Dialog } from "./Dialog";
import { useLanguage } from "./LanguageProvider";
import { useWatchlist } from "./WatchlistProvider";

export function WatchlistDrawer() {
  const { savedItems, drawerOpen, setDrawerOpen, removeSaved, clearSaved } =
    useWatchlist();
  const { t } = useLanguage();
  const [compareMode, setCompareMode] = useState(false);
  const [selectedIds, setSelectedIds] = useState<string[]>([]);

  const toggleSelectForCompare = (id: string) => {
    setSelectedIds((prev) => {
      if (prev.includes(id)) return prev.filter((x) => x !== id);
      if (prev.length >= 3) return [...prev.slice(1), id];
      return [...prev, id];
    });
  };

  const comparedItems =
    selectedIds.length >= 2
      ? savedItems.filter((i) => selectedIds.includes(i.id)).slice(0, 3)
      : savedItems.slice(0, 3);

  const lowestComparedPrice = comparedItems.reduce<number | null>((min, i) => {
    if (typeof i.priceETB !== "number") return min;
    return min === null || i.priceETB < min ? i.priceETB : min;
  }, null);

  return (
    <Dialog
      open={drawerOpen}
      onClose={() => {
        setCompareMode(false);
        setDrawerOpen(false);
      }}
      labelledBy="watchlist-drawer-title"
      size={compareMode ? "lg" : "sm"}
    >
      <div className="flex shrink-0 items-center justify-between gap-2 border-b border-line px-4 py-3 sm:px-5">
        <div className="flex items-center gap-2">
          <Bookmark className="h-4 w-4 text-accent" aria-hidden="true" />
          <h2
            id="watchlist-drawer-title"
            className="font-display text-lg font-semibold text-ink"
          >
            {compareMode ? "Compare saved items" : t("watchlistTitle")}
          </h2>
          <span className="rounded-full bg-accent-soft px-2 py-0.5 text-xs font-semibold text-accent tabular-nums">
            {savedItems.length}
          </span>
        </div>

        <div className="flex items-center gap-1">
          {savedItems.length >= 2 && (
            <button
              type="button"
              aria-pressed={compareMode}
              onClick={() => setCompareMode((m) => !m)}
              className={`inline-flex min-h-11 items-center gap-1.5 rounded-xl border px-3 text-xs font-semibold transition-colors ${
                compareMode
                  ? "border-accent bg-accent text-accent-ink"
                  : "border-line bg-surface-2 text-ink hover:border-line-strong"
              }`}
            >
              <Columns3 className="h-3.5 w-3.5" aria-hidden="true" />
              <span>{compareMode ? "List" : "Compare"}</span>
            </button>
          )}
          {savedItems.length > 0 && !compareMode && (
            <button
              type="button"
              onClick={clearSaved}
              className="inline-flex min-h-11 items-center rounded-lg px-2.5 text-xs font-semibold text-ink-2 transition-colors hover:text-danger"
            >
              {t("watchlistClear")}
            </button>
          )}
          <button
            type="button"
            onClick={() => {
              setCompareMode(false);
              setDrawerOpen(false);
            }}
            aria-label="Close saved watchlist"
            className="inline-flex min-h-11 min-w-11 items-center justify-center rounded-full text-ink-2 transition-colors hover:bg-surface-2 hover:text-ink"
          >
            <X className="h-5 w-5" aria-hidden="true" />
          </button>
        </div>
      </div>

      <div className="flex-1 overflow-y-auto overscroll-contain p-4 sm:p-5">
        {savedItems.length === 0 ? (
          <div className="rounded-2xl border border-dashed border-line-strong bg-surface-2/50 px-6 py-12 text-center">
            <Bookmark
              className="mx-auto h-7 w-7 text-ink-3"
              aria-hidden="true"
            />
            <p className="mt-3 font-display text-base font-semibold text-ink">
              {t("watchlistEmptyTitle")}
            </p>
            <p className="mx-auto mt-1.5 max-w-xs text-xs leading-relaxed text-ink-2">
              {t("watchlistEmptyBody")}
            </p>
          </div>
        ) : compareMode ? (
          <div className="space-y-4">
            <p className="text-xs text-ink-2">
              Comparing {comparedItems.length} saved listings side-by-side. Lowest ETB price
              is highlighted.
            </p>
            <div className="overflow-x-auto">
              <table className="w-full min-w-[520px] border-collapse text-left text-xs">
                <thead>
                  <tr className="border-b border-line align-top">
                    <th className="w-24 py-2 pr-3 font-semibold text-ink-3">Field</th>
                    {comparedItems.map((item) => (
                      <th key={item.id} className="px-2 py-2 font-semibold text-ink">
                        <Link
                          href={`/p/${encodeURIComponent(item.channel)}/${item.messageId}`}
                          onClick={() => setDrawerOpen(false)}
                          className="group block space-y-2"
                        >
                          <div className="aspect-square w-28 overflow-hidden rounded-xl bg-surface-2">
                            {item.image ? (
                              <img
                                src={item.image}
                                alt={item.title}
                                width={112}
                                height={112}
                                referrerPolicy="no-referrer"
                                className="h-full w-full object-cover"
                              />
                            ) : (
                              <div className="flex h-full w-full items-center justify-center text-ink-3">
                                <ImageOff className="h-5 w-5" aria-hidden="true" />
                              </div>
                            )}
                          </div>
                          <p className="line-clamp-2 text-xs font-semibold text-ink group-hover:text-accent">
                            {item.title}
                          </p>
                        </Link>
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody className="divide-y divide-line">
                  <tr>
                    <td className="py-2.5 pr-3 text-ink-2">Price</td>
                    {comparedItems.map((item) => {
                      const isBest =
                        lowestComparedPrice !== null &&
                        item.priceETB === lowestComparedPrice;
                      return (
                        <td
                          key={item.id}
                          className={`px-2 py-2.5 font-bold tabular-nums ${
                            isBest ? "text-accent" : "text-ink"
                          }`}
                        >
                          {formatETB(item.priceETB)}
                          {isBest && (
                            <span className="ml-1.5 rounded-full bg-accent-soft px-1.5 py-0.5 text-[10px] font-semibold text-accent">
                              Lowest
                            </span>
                          )}
                        </td>
                      );
                    })}
                  </tr>
                  <tr>
                    <td className="py-2.5 pr-3 text-ink-2">Shop</td>
                    {comparedItems.map((item) => (
                      <td key={item.id} className="px-2 py-2.5 font-semibold text-accent" translate="no">
                        @{item.channel}
                      </td>
                    ))}
                  </tr>
                  <tr>
                    <td className="py-2.5 pr-3 text-ink-2">Size / spec</td>
                    {comparedItems.map((item) => (
                      <td key={item.id} className="px-2 py-2.5 text-ink tabular-nums">
                        {item.size ?? "—"}
                      </td>
                    ))}
                  </tr>
                  <tr>
                    <td className="py-2.5 pr-3 text-ink-2">Location</td>
                    {comparedItems.map((item) => (
                      <td key={item.id} className="px-2 py-2.5 text-ink">
                        {item.location ?? "—"}
                      </td>
                    ))}
                  </tr>
                  <tr>
                    <td className="py-2.5 pr-3 text-ink-2">Category</td>
                    {comparedItems.map((item) => (
                      <td key={item.id} className="px-2 py-2.5 capitalize text-ink">
                        {item.category}
                      </td>
                    ))}
                  </tr>
                  <tr>
                    <td className="py-2.5 pr-3 text-ink-2">Status</td>
                    {comparedItems.map((item) => (
                      <td key={item.id} className="px-2 py-2.5">
                        <span
                          className={`rounded-full px-2 py-0.5 text-[10px] font-semibold ${
                            item.status === "sold"
                              ? "bg-danger-soft text-danger"
                              : "bg-accent-soft text-accent"
                          }`}
                        >
                          {item.status === "sold" ? "Sold" : "Available"}
                        </span>
                      </td>
                    ))}
                  </tr>
                </tbody>
              </table>
            </div>
          </div>
        ) : (
          <ul className="space-y-3">
            {savedItems.map((item) => {
              const detailHref = `/p/${encodeURIComponent(item.channel)}/${item.messageId}`;
              const checked = selectedIds.includes(item.id);
              return (
                <li
                  key={item.id}
                  className="flex items-center gap-3 rounded-2xl border border-line bg-surface p-2.5"
                >
                  {savedItems.length >= 2 && (
                    <input
                      type="checkbox"
                      checked={checked}
                      onChange={() => toggleSelectForCompare(item.id)}
                      aria-label={`Select ${item.title} to compare`}
                      className="h-4 w-4 shrink-0 accent-[var(--accent)]"
                    />
                  )}

                  <Link
                    href={detailHref}
                    onClick={() => setDrawerOpen(false)}
                    className="h-20 w-20 shrink-0 overflow-hidden rounded-xl bg-surface-2"
                  >
                    {item.image ? (
                      <img
                        src={item.image}
                        alt={item.title}
                        width={80}
                        height={80}
                        loading="lazy"
                        decoding="async"
                        referrerPolicy="no-referrer"
                        className="h-full w-full object-cover"
                      />
                    ) : (
                      <div className="flex h-full w-full items-center justify-center text-ink-3">
                        <ImageOff className="h-5 w-5" aria-hidden="true" />
                      </div>
                    )}
                  </Link>

                  <div className="min-w-0 flex-1">
                    <div className="flex items-baseline justify-between gap-2">
                      <p className="truncate text-sm font-bold text-ink tabular-nums">
                        {formatETB(item.priceETB)}
                      </p>
                      {item.size && (
                        <span className="shrink-0 rounded bg-surface-2 px-1.5 py-0.5 text-[10px] font-semibold text-ink-2 tabular-nums">
                          {item.size}
                        </span>
                      )}
                    </div>
                    <Link
                      href={detailHref}
                      onClick={() => setDrawerOpen(false)}
                      className="mt-0.5 line-clamp-1 text-sm font-medium text-ink transition-colors hover:text-accent"
                    >
                      {item.title}
                    </Link>
                    <p
                      className="mt-0.5 truncate text-xs text-ink-2"
                      translate="no"
                    >
                      @{item.channel}
                      {item.location ? ` · ${item.location}` : ""}
                    </p>
                  </div>

                  <div className="flex shrink-0 flex-col gap-1">
                    <a
                      href={item.postUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      onClick={(e) => {
                        e.preventDefault();
                        openExternal(item.postUrl);
                      }}
                      aria-label={`Open ${item.title} on Telegram`}
                      className="inline-flex min-h-11 min-w-11 items-center justify-center rounded-xl bg-accent text-accent-ink transition-colors hover:bg-accent-hover"
                    >
                      <ExternalLink className="h-4 w-4" aria-hidden="true" />
                    </a>
                    <button
                      type="button"
                      onClick={() => removeSaved(item.id)}
                      aria-label={`${t("watchlistRemove")}: ${item.title}`}
                      className="inline-flex min-h-11 min-w-11 items-center justify-center rounded-xl border border-line bg-surface-2 text-ink-2 transition-colors hover:border-danger hover:text-danger"
                    >
                      <Trash2 className="h-4 w-4" aria-hidden="true" />
                    </button>
                  </div>
                </li>
              );
            })}
          </ul>
        )}
      </div>
    </Dialog>
  );
}
