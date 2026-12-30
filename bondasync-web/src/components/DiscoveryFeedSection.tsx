"use client";

import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import { Bookmark, Flame, Heart, ImageOff, Loader2, Sparkles } from "lucide-react";
import type { FeedItem, FeedMode, FeedResponse } from "@/lib/feed";
import type { CatalogItem } from "@/lib/listings";
import { readTasteProfile, subscribeTasteProfile } from "@/lib/taste";
import { formatETB, formatPostDate } from "./categories";
import { useLanguage } from "./LanguageProvider";
import { getSectorLabel, SECTOR_META } from "./sectors";
import { useWatchlist } from "./WatchlistProvider";

interface DiscoveryFeedSectionProps {
  initialDrops: CatalogItem[];
}

export function DiscoveryFeedSection({ initialDrops }: DiscoveryFeedSectionProps) {
  const { locale, t } = useLanguage();
  const { isSaved, toggleSave } = useWatchlist();

  const [mode, setMode] = useState<FeedMode>("for_you");
  const [followedCount, setFollowedCount] = useState(0);
  const [personalized, setPersonalized] = useState(false);
  const [loading, setLoading] = useState(false);
  const [feedItems, setFeedItems] = useState<FeedItem[]>(() =>
    initialDrops.map((item) => ({
      item,
      score: 0,
      reason: item.priceDropPercent
        ? `-${item.priceDropPercent}% drop`
        : item.dealPercentBelowMedian
          ? `-${item.dealPercentBelowMedian}% avg`
          : "",
    }))
  );

  const loadFeed = useCallback(async (targetMode: FeedMode) => {
    const taste = readTasteProfile();
    setFollowedCount(taste.followedChannels.length);

    if (targetMode === "for_you" && taste.signalCount === 0 && taste.followedChannels.length === 0) {
      setPersonalized(false);
      return;
    }

    setLoading(true);
    try {
      const res = await fetch("/api/feed", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ mode: targetMode, taste, limit: 12 }),
      });
      if (!res.ok) return;
      const data = (await res.json()) as FeedResponse;
      setFeedItems(data.items);
      setPersonalized(data.personalized);
    } catch {
      // Keep existing SSR items gracefully on network error
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadFeed(mode);
    return subscribeTasteProfile(() => {
      const taste = readTasteProfile();
      setFollowedCount(taste.followedChannels.length);
      if (mode === "following" || mode === "for_you") {
        void loadFeed(mode);
      }
    });
  }, [mode, loadFeed]);

  const handleTabChange = (nextMode: FeedMode) => {
    setMode(nextMode);
    if (nextMode === "for_you") {
      const taste = readTasteProfile();
      if (taste.signalCount === 0 && taste.followedChannels.length === 0) {
        setFeedItems(
          initialDrops.map((item) => ({
            item,
            score: 0,
            reason: item.priceDropPercent
              ? `-${item.priceDropPercent}% drop`
              : item.dealPercentBelowMedian
                ? `-${item.dealPercentBelowMedian}% avg`
                : "",
          }))
        );
        setPersonalized(false);
        return;
      }
    }
    void loadFeed(nextMode);
  };

  if (initialDrops.length === 0 && feedItems.length === 0) return null;

  return (
    <section aria-labelledby="discovery-feed-heading" className="mb-8 sm:mb-10">
      <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <h2 id="discovery-feed-heading" className="sr-only">
            Discovery Feed
          </h2>
          <div
            role="tablist"
            aria-label="Discovery feed tabs"
            className="inline-flex rounded-xl border border-line bg-surface p-1"
          >
            <button
              type="button"
              role="tab"
              aria-selected={mode === "for_you"}
              onClick={() => handleTabChange("for_you")}
              className={`inline-flex min-h-9 items-center gap-1.5 rounded-lg px-3 text-xs font-semibold transition-colors ${
                mode === "for_you"
                  ? "bg-accent text-accent-ink"
                  : "text-ink-2 hover:text-ink"
              }`}
            >
              <Sparkles className="h-3.5 w-3.5" aria-hidden="true" />
              <span>{locale === "am" ? "ለእርስዎ" : "For You"}</span>
            </button>

            <button
              type="button"
              role="tab"
              aria-selected={mode === "trending"}
              onClick={() => handleTabChange("trending")}
              className={`inline-flex min-h-9 items-center gap-1.5 rounded-lg px-3 text-xs font-semibold transition-colors ${
                mode === "trending"
                  ? "bg-accent text-accent-ink"
                  : "text-ink-2 hover:text-ink"
              }`}
            >
              <Flame className="h-3.5 w-3.5" aria-hidden="true" />
              <span>{locale === "am" ? "ታዋቂ" : "Trending"}</span>
            </button>

            <button
              type="button"
              role="tab"
              aria-selected={mode === "following"}
              onClick={() => handleTabChange("following")}
              className={`inline-flex min-h-9 items-center gap-1.5 rounded-lg px-3 text-xs font-semibold transition-colors ${
                mode === "following"
                  ? "bg-accent text-accent-ink"
                  : "text-ink-2 hover:text-ink"
              }`}
            >
              <Heart className="h-3.5 w-3.5" aria-hidden="true" />
              <span>
                {locale === "am" ? "የሚከተሏቸው" : "Following"}
                {followedCount > 0 ? ` (${followedCount})` : ""}
              </span>
            </button>
          </div>

          {loading && (
            <Loader2
              className="h-4 w-4 animate-spin text-accent"
              aria-label="Refreshing feed"
            />
          )}
        </div>

        <span className="text-xs text-ink-3">
          {mode === "for_you" && personalized
            ? locale === "am"
              ? "ከተለያዩ የአዲስ አበባ ሱቆች የተመረጡ"
              : "Top ranked picks across Addis shops"
            : mode === "trending"
              ? locale === "am"
                ? "በአዲስ አበባ ብዙ የታዩ"
                : "Most viewed in Addis"
              : mode === "following"
                ? locale === "am"
                  ? "ከሚከተሏቸው ቻናሎች"
                  : "Latest from followed channels"
                : t("freshDropsSub")}
        </span>
      </div>

      {mode === "following" && feedItems.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-line-strong bg-surface p-6 text-center text-xs text-ink-2">
          <p className="font-semibold text-ink">
            {locale === "am"
              ? "እስካሁን የሚከተሉት ቻናል የለም"
              : "You aren't following any channels yet"}
          </p>
          <p className="mt-1">
            {locale === "am"
              ? "የሚወዱትን ሱቅ ወይም የስራ ቻናል ይክፈቱና 'ተከተል' የሚለውን ይጫኑ።"
              : "Open any storefront or product below and tap Follow to build your personal Telegram stream."}
          </p>
        </div>
      ) : (
        <div className="no-scrollbar -mx-4 flex snap-x scroll-px-4 gap-3 overflow-x-auto px-4 pb-1 sm:mx-0 sm:scroll-px-0 sm:px-0">
          {feedItems.map(({ item, reason }) => {
            const detailHref = `/p/${encodeURIComponent(item.channel)}/${item.messageId}`;
            const saved = isSaved(item.id);
            const cover = item.images[0];
            const postType = item.postType ?? "product";
            const SectorIcon = SECTOR_META[postType].icon;

            return (
              <article
                key={`${mode}-${item.id}`}
                className="group relative flex w-48 shrink-0 snap-start flex-col overflow-hidden rounded-2xl border border-line bg-surface transition-shadow motion-safe:hover:shadow-card sm:w-52"
              >
                <Link
                  href={detailHref}
                  className="relative aspect-square w-full overflow-hidden bg-surface-2"
                >
                  {cover ? (
                    <img
                      src={cover}
                      alt={item.title}
                      width={220}
                      height={220}
                      loading="lazy"
                      decoding="async"
                      referrerPolicy="no-referrer"
                      className="h-full w-full object-cover transition-transform duration-300 motion-safe:[@media(hover:hover)]:group-hover:scale-[1.07]"
                    />
                  ) : postType !== "product" ? (
                    <div className="flex h-full w-full flex-col justify-between bg-accent-soft/50 p-3.5 text-ink">
                      <span className="inline-flex h-9 w-9 items-center justify-center rounded-xl bg-surface text-accent">
                        <SectorIcon className="h-4 w-4" aria-hidden="true" />
                      </span>
                      <div>
                        <p className="text-[11px] font-semibold text-accent">
                          {getSectorLabel(postType, locale)}
                        </p>
                        {item.organization && (
                          <p className="mt-0.5 line-clamp-2 text-xs font-semibold text-ink">
                            {item.organization}
                          </p>
                        )}
                      </div>
                    </div>
                  ) : (
                    <div className="flex h-full w-full items-center justify-center text-ink-3">
                      <ImageOff className="h-5 w-5" aria-hidden="true" />
                    </div>
                  )}

                  {reason && (
                    <span className="absolute left-2 top-2 max-w-[130px] truncate rounded-full bg-gold-soft px-2 py-0.5 text-[10px] font-bold text-gold tabular-nums backdrop-blur-sm">
                      {reason}
                    </span>
                  )}
                </Link>

                <button
                  type="button"
                  aria-pressed={saved}
                  aria-label={
                    saved
                      ? `${t("savedItem")}: ${item.title}`
                      : `${t("saveItem")}: ${item.title}`
                  }
                  onClick={() => toggleSave(item)}
                  className="absolute right-1.5 top-1.5 inline-flex min-h-11 min-w-11 items-center justify-center rounded-full bg-surface/85 text-ink backdrop-blur-sm transition-colors hover:bg-surface"
                >
                  <Bookmark
                    className={`h-4 w-4 ${
                      saved ? "fill-accent text-accent" : "text-ink-2"
                    }`}
                    aria-hidden="true"
                  />
                </button>

                <div className="flex flex-1 flex-col p-3">
                  <p className="truncate text-sm font-bold text-ink tabular-nums">
                    {item.priceETB !== null
                      ? formatETB(item.priceETB)
                      : SECTOR_META[postType].emptyPriceLabel}
                  </p>
                  <Link
                    href={detailHref}
                    className="mt-0.5 line-clamp-1 text-xs font-medium text-ink transition-colors hover:text-accent"
                  >
                    {item.title}
                  </Link>
                  <div className="mt-auto flex items-center justify-between gap-2 pt-2 text-[11px] text-ink-3">
                    <Link
                      href={`/s/${encodeURIComponent(item.channel)}`}
                      className="truncate font-semibold text-accent hover:underline"
                      translate="no"
                    >
                      @{item.channel}
                    </Link>
                    <span className="shrink-0 tabular-nums">
                      {formatPostDate(item.postedAt)}
                    </span>
                  </div>
                </div>
              </article>
            );
          })}
        </div>
      )}
    </section>
  );
}
