"use client";

import Link from "next/link";
import { Bookmark, ExternalLink, ImageOff, Trash2, X } from "lucide-react";
import { openExternal } from "@/lib/telegram";
import { formatETB } from "./categories";
import { Dialog } from "./Dialog";
import { useLanguage } from "./LanguageProvider";
import { useWatchlist } from "./WatchlistProvider";

export function WatchlistDrawer() {
  const { savedItems, drawerOpen, setDrawerOpen, removeSaved, clearSaved } =
    useWatchlist();
  const { t } = useLanguage();

  return (
    <Dialog
      open={drawerOpen}
      onClose={() => setDrawerOpen(false)}
      labelledBy="watchlist-drawer-title"
      size="sm"
    >
      <div className="flex shrink-0 items-center justify-between gap-3 border-b border-line px-4 py-3 sm:px-5">
        <div className="flex items-center gap-2">
          <Bookmark className="h-4 w-4 text-accent" aria-hidden="true" />
          <h2
            id="watchlist-drawer-title"
            className="font-display text-lg font-semibold text-ink"
          >
            {t("watchlistTitle")}
          </h2>
          <span className="rounded-full bg-accent-soft px-2 py-0.5 text-xs font-semibold text-accent tabular-nums">
            {savedItems.length}
          </span>
        </div>

        <div className="flex items-center gap-1">
          {savedItems.length > 0 && (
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
            onClick={() => setDrawerOpen(false)}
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
        ) : (
          <ul className="space-y-3">
            {savedItems.map((item) => {
              const detailHref = `/p/${encodeURIComponent(item.channel)}/${item.messageId}`;
              return (
                <li
                  key={item.id}
                  className="flex items-center gap-3 rounded-2xl border border-line bg-surface p-2.5"
                >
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
