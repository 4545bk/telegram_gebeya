"use client";

import Link from "next/link";
import { useState } from "react";
import { ArrowUpRight, Bookmark, Scale, ZoomIn } from "lucide-react";
import type { CatalogItem } from "@/lib/listings";
import { formatETB } from "./categories";
import { useCompare } from "./CompareProvider";
import { useLanguage } from "./LanguageProvider";
import { SECTOR_META } from "./sectors";
import { useWatchlist } from "./WatchlistProvider";

interface ProductCardProps {
  item: CatalogItem;
  isSold: boolean;
  showShopLink: boolean;
  onQuickZoom?: (item: CatalogItem) => void;
}

export function ProductCard({
  item,
  isSold,
  showShopLink,
  onQuickZoom,
}: ProductCardProps) {
  const [imgFailed, setImgFailed] = useState(false);
  const [secondFailed, setSecondFailed] = useState(false);
  const { locale, t } = useLanguage();
  const { isSaved, toggleSave } = useWatchlist();
  const { isComparing, toggleCompare } = useCompare();

  const cover = item.images[0];
  const hoverPhoto = item.images.length > 1 ? item.images[1] : null;
  const postType = item.postType ?? "product";
  const isNonProduct = postType !== "product";
  const sectorMeta = SECTOR_META[postType];
  const detailHref = `/p/${encodeURIComponent(item.channel)}/${item.messageId}`;
  const saved = isSaved(item.id);
  const comparing = isComparing(item.id);
  const priceDisplay =
    item.priceETB !== null
      ? formatETB(item.priceETB)
      : isNonProduct
        ? sectorMeta.emptyPriceLabel
        : formatETB(null);

  const metaLine = [item.size, item.brand, item.location]
    .filter(Boolean)
    .join(" | ");

  return (
    <article className="group relative flex min-w-0 flex-col bg-surface transition-transform duration-150 ease-out active:scale-[0.985]">
      {/* Photo container: Amazon 3:4 on phones, taller lush 10:11 showcase on PC */}
      <div className="relative aspect-[3/4] overflow-hidden rounded-lg bg-surface-2 sm:aspect-[10/11] sm:rounded-xl">
        {cover && !imgFailed ? (
          <>
            <img
              src={cover}
              alt=""
              width={400}
              height={533}
              loading="lazy"
              decoding="async"
              referrerPolicy="no-referrer"
              onError={() => setImgFailed(true)}
              className={`h-full w-full object-cover sm:transition-transform sm:duration-300 sm:ease-out sm:motion-safe:[@media(hover:hover)]:group-hover:scale-[1.06] ${
                isSold ? "opacity-65 grayscale-[35%]" : ""
              }`}
            />
            {hoverPhoto && !secondFailed && (
              <img
                src={hoverPhoto}
                alt=""
                aria-hidden="true"
                width={400}
                height={400}
                loading="lazy"
                decoding="async"
                referrerPolicy="no-referrer"
                onError={() => setSecondFailed(true)}
                className={`pointer-events-none absolute inset-0 hidden h-full w-full object-cover opacity-0 transition-all duration-300 ease-out sm:block sm:motion-safe:[@media(hover:hover)]:group-hover:scale-[1.06] sm:[@media(hover:hover)]:group-hover:opacity-100 ${
                  isSold ? "grayscale-[35%]" : ""
                }`}
              />
            )}
          </>
        ) : (
          <span className="flex h-full items-center justify-center text-xs text-ink-3">
            {locale === "am" ? "ምስል የለም" : "No photo"}
          </span>
        )}

        {/* Sold or Discount Badge (top-left) */}
        {isSold ? (
          <span
            className="absolute left-2 top-2 rounded bg-ink px-2 py-1 text-xs font-semibold text-surface"
            lang="am"
          >
            ተሽጧል
          </span>
        ) : item.priceDropPercent ? (
          <span className="absolute left-2 top-2 rounded bg-accent px-2 py-1 text-xs font-semibold text-accent-ink tabular-nums">
            -{item.priceDropPercent}%
          </span>
        ) : item.dealPercentBelowMedian ? (
          <span className="absolute left-2 top-2 rounded bg-accent px-2 py-1 text-xs font-semibold text-accent-ink tabular-nums">
            -{item.dealPercentBelowMedian}%
          </span>
        ) : null}

        {/* Desktop-only Quick Zoom & Compare triggers (hidden on phones per spec) */}
        <div className="absolute bottom-2 left-2 z-10 hidden items-center gap-1.5 sm:flex">
          {cover && !imgFailed && onQuickZoom && (
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                onQuickZoom(item);
              }}
              aria-label={`Quick zoom photos of ${item.title}`}
              className="hidden min-h-9 items-center gap-1 rounded-full bg-ink/80 px-2.5 text-[11px] font-semibold text-surface opacity-0 backdrop-blur-sm transition-opacity sm:[@media(hover:hover)]:inline-flex sm:[@media(hover:hover)]:group-hover:opacity-100 focus-visible:opacity-100"
            >
              <ZoomIn className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Zoom</span>
            </button>
          )}
          <button
            type="button"
            aria-pressed={comparing}
            onClick={(e) => {
              e.stopPropagation();
              toggleCompare(item);
            }}
            aria-label={
              comparing
                ? `Remove ${item.title} from comparison`
                : `Compare ${item.title}`
            }
            className={`min-h-9 items-center gap-1 rounded-full px-2.5 text-[11px] font-semibold backdrop-blur-sm transition-opacity focus-visible:opacity-100 ${
              comparing
                ? "inline-flex bg-accent text-accent-ink opacity-100"
                : "hidden bg-surface/90 text-ink opacity-0 border border-line sm:[@media(hover:hover)]:inline-flex sm:[@media(hover:hover)]:group-hover:opacity-100"
            }`}
          >
            <Scale className="h-3.5 w-3.5" aria-hidden="true" />
            <span>{comparing ? "Added" : "Compare"}</span>
          </button>
        </div>
      </div>

      {/* Text stack: whole card is clickable via after:absolute after:inset-0 */}
      <div className="flex flex-col gap-0.5 pb-3 pt-2.5">
        <div className="flex items-start justify-between gap-1.5">
          <Link
            href={detailHref}
            className="line-clamp-2 min-w-0 flex-1 text-[15px] leading-snug text-ink transition-colors group-hover:text-accent after:absolute after:inset-0 sm:text-sm"
          >
            {item.title}
          </Link>
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              toggleSave(item);
            }}
            aria-pressed={saved}
            aria-label={`${saved ? t("savedItem") : t("saveItem")}: ${item.title}`}
            className="ios-press relative z-10 -mr-1 -mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-full text-ink-2 transition-colors hover:bg-surface-2 hover:text-ink"
          >
            <Bookmark
              className={`h-4 w-4 ${saved ? "ios-pop fill-accent text-accent" : "text-ink-2"}`}
              aria-hidden="true"
            />
          </button>
        </div>
        {metaLine && (
          <p className="truncate text-xs text-ink-3">{metaLine}</p>
        )}
        <div className="mt-0.5 flex items-center justify-between gap-2">
          <div className="min-w-0">
            <p className="truncate text-xl font-medium tabular-nums text-ink sm:text-lg sm:font-bold">
              {priceDisplay}
            </p>
            {showShopLink && (
              <p className="truncate text-xs text-ink-3" translate="no">
                @{item.channel}
              </p>
            )}
          </div>

          {/* Very tiny mobile-only button cue navigating directly to the product */}
          <Link
            href={detailHref}
            aria-label={`${t("viewDetails")}: ${item.title}`}
            className="relative z-10 inline-flex shrink-0 items-center gap-0.5 rounded-full border border-accent/35 bg-accent-soft px-2 py-1 text-[11px] font-semibold text-accent sm:hidden"
          >
            <span>{locale === "am" ? "ይዩ" : "View"}</span>
            <ArrowUpRight className="h-3 w-3" aria-hidden="true" />
          </Link>
        </div>
      </div>
    </article>
  );
}
