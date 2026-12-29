"use client";

import Link from "next/link";
import { useState } from "react";
import { Bookmark, Building2, Calendar, ExternalLink, Eye, ImageOff, Images, MapPin } from "lucide-react";
import { getCategoryLabel } from "@/lib/i18n";
import type { CatalogItem } from "@/lib/listings";
import { openExternal } from "@/lib/telegram";
import { trackEvent } from "@/lib/track-client";
import { formatConditionLabel, formatETB, formatPostDate } from "./categories";
import { useLanguage } from "./LanguageProvider";
import { getSectorLabel, SECTOR_META } from "./sectors";
import { useWatchlist } from "./WatchlistProvider";

interface ProductCardProps {
  item: CatalogItem;
  isSold: boolean;
  showShopLink: boolean;
}

export function ProductCard({
  item,
  isSold,
  showShopLink,
}: ProductCardProps) {
  const [imgFailed, setImgFailed] = useState(false);
  const { locale, t } = useLanguage();
  const { isSaved, toggleSave } = useWatchlist();

  const cover = item.images[0];
  const postType = item.postType ?? "product";
  const isNonProduct = postType !== "product";
  const sectorMeta = SECTOR_META[postType];
  const SectorIcon = sectorMeta.icon;
  const conditionLabel = formatConditionLabel(item.condition);
  const categoryLabel = isNonProduct
    ? getSectorLabel(postType, locale)
    : locale === "am"
      ? getCategoryLabel(item.category, "am")
      : (item.subCategory ?? getCategoryLabel(item.category, "en"));
  const detailHref = `/p/${encodeURIComponent(item.channel)}/${item.messageId}`;
  const saved = isSaved(item.id);
  const priceDisplay =
    item.priceETB !== null
      ? formatETB(item.priceETB)
      : isNonProduct
        ? sectorMeta.emptyPriceLabel
        : formatETB(null);

  const handleTelegramClick = (e: React.MouseEvent<HTMLAnchorElement>) => {
    e.preventDefault();
    trackEvent({
      type: "telegram_click",
      channel: item.channel,
      messageId: item.messageId,
    });
    openExternal(item.postUrl);
  };

  return (
    <article className="group flex flex-row gap-3 overflow-hidden rounded-2xl border border-line bg-surface p-2.5 transition-shadow motion-safe:hover:shadow-card sm:flex-col sm:gap-0 sm:p-0">
      <Link
        href={detailHref}
        aria-label={`${t("viewDetails")}: ${item.title}`}
        className="relative h-28 w-28 shrink-0 overflow-hidden rounded-xl bg-surface-2 text-left sm:aspect-[4/5] sm:h-auto sm:w-full sm:rounded-none"
      >
        {cover && !imgFailed ? (
          <img
            src={cover}
            alt={item.title}
            width={400}
            height={500}
            loading="lazy"
            decoding="async"
            referrerPolicy="no-referrer"
            onError={() => setImgFailed(true)}
            className={`h-full w-full object-cover transition-transform duration-300 motion-safe:group-hover:scale-[1.03] ${
              isSold ? "opacity-65 grayscale-[35%]" : ""
            }`}
          />
        ) : isNonProduct ? (
          <div className="flex h-full w-full flex-col justify-between bg-accent-soft/50 p-3 text-ink sm:p-4">
            <span className="inline-flex h-9 w-9 items-center justify-center rounded-xl bg-surface text-accent shadow-sm">
              <SectorIcon className="h-4 w-4" aria-hidden="true" />
            </span>
            <div className="space-y-1">
              <p className="text-[11px] font-semibold text-accent">
                {getSectorLabel(postType, locale)}
              </p>
              {item.organization && (
                <p className="line-clamp-2 text-xs font-semibold text-ink">
                  {item.organization}
                </p>
              )}
              {item.employmentType && (
                <span className="inline-block rounded-md bg-surface px-1.5 py-0.5 text-[10px] font-semibold text-ink-2">
                  {item.employmentType}
                </span>
              )}
            </div>
          </div>
        ) : (
          <div className="flex h-full w-full flex-col items-center justify-center gap-1 text-ink-3">
            <ImageOff className="h-5 w-5" aria-hidden="true" />
            <span className="text-[11px]">No photo</span>
          </div>
        )}

        <div className="absolute left-1.5 top-1.5 sm:left-2.5 sm:top-2.5">
          {isSold ? (
            <span className="inline-flex items-center gap-1 rounded-full bg-danger-soft px-2 py-0.5 text-[10px] font-semibold text-danger sm:px-2.5 sm:text-[11px]">
              {locale === "en" && <span className="hidden sm:inline">Sold · </span>}
              <span lang="am">ተሽጧል</span>
            </span>
          ) : (
            <span className="inline-flex items-center gap-1 rounded-full bg-accent-soft px-2 py-0.5 text-[10px] font-semibold text-accent sm:px-2.5 sm:text-[11px]">
              <span
                aria-hidden="true"
                className="h-1.5 w-1.5 rounded-full bg-accent"
              />
              {t("available")}
            </span>
          )}
        </div>

        {item.images.length > 1 && (
          <span className="absolute bottom-1.5 right-1.5 inline-flex items-center gap-1 rounded-full bg-ink/75 px-1.5 py-0.5 text-[10px] font-semibold text-surface sm:bottom-2.5 sm:right-2.5 sm:px-2 sm:text-[11px]">
            <Images className="h-3 w-3" aria-hidden="true" />
            <span className="tabular-nums">{item.images.length}</span>
          </span>
        )}
      </Link>

      <div className="flex min-w-0 flex-1 flex-col sm:p-3.5">
        <div className="flex items-baseline justify-between gap-2">
          <div className="flex min-w-0 items-baseline gap-1.5">
            <p className="truncate text-[15px] font-semibold text-ink tabular-nums sm:text-base">
              {priceDisplay}
            </p>
            {item.priceDropPercent && item.previousPriceETB ? (
              <span className="shrink-0 rounded-md bg-gold-soft px-1.5 py-0.5 text-[10px] font-bold text-gold tabular-nums">
                -{item.priceDropPercent}%
              </span>
            ) : null}
          </div>
          {item.size && (
            <span className="shrink-0 rounded-md border border-line bg-surface-2 px-1.5 py-0.5 text-[11px] font-semibold text-ink-2 tabular-nums">
              {item.size}
            </span>
          )}
        </div>

        <Link
          href={detailHref}
          className="mt-1 line-clamp-2 text-left text-sm font-medium leading-snug text-ink transition-colors hover:text-accent"
        >
          {item.title}
        </Link>

        <div className="mt-1.5 flex flex-wrap items-center gap-1">
          {conditionLabel && (
            <span
              className={`rounded-md px-1.5 py-0.5 text-[10px] font-semibold ${
                item.condition === "new"
                  ? "bg-gold-soft text-gold"
                  : "bg-surface-2 text-ink-2"
              }`}
            >
              {conditionLabel}
            </span>
          )}
          <span className="rounded-md bg-surface-2 px-1.5 py-0.5 text-[10px] font-medium capitalize text-ink-2">
            {categoryLabel}
          </span>
          {item.organization && (
            <span className="inline-flex max-w-[140px] items-center gap-0.5 truncate rounded-md bg-accent-soft px-1.5 py-0.5 text-[10px] font-semibold text-accent">
              <Building2 className="h-2.5 w-2.5 shrink-0" aria-hidden="true" />
              <span className="truncate">{item.organization}</span>
            </span>
          )}
          {item.employmentType && (
            <span className="rounded-md bg-gold-soft px-1.5 py-0.5 text-[10px] font-semibold text-gold">
              {item.employmentType}
            </span>
          )}
          {item.deadline && (
            <span className="inline-flex max-w-[130px] items-center gap-0.5 truncate rounded-md bg-surface-2 px-1.5 py-0.5 text-[10px] font-medium text-ink-2">
              <Calendar className="h-2.5 w-2.5 shrink-0" aria-hidden="true" />
              <span className="truncate">{item.deadline}</span>
            </span>
          )}
          {item.brand && (
            <span className="max-w-[110px] truncate rounded-md bg-accent-soft px-1.5 py-0.5 text-[10px] font-semibold text-accent">
              {item.brand}
            </span>
          )}
          {item.location && (
            <span className="inline-flex max-w-[120px] items-center gap-0.5 truncate rounded-md bg-surface-2 px-1.5 py-0.5 text-[10px] font-medium text-ink-2">
              <MapPin className="h-2.5 w-2.5 shrink-0" aria-hidden="true" />
              <span className="truncate">{item.location}</span>
            </span>
          )}
        </div>

        <div className="mt-auto pt-2.5">
          <div className="flex items-center justify-between gap-2 text-[11px] text-ink-3">
            {showShopLink ? (
              <Link
                href={`/s/${item.channel}`}
                className="truncate font-semibold text-accent hover:underline"
                translate="no"
              >
                @{item.channel}
              </Link>
            ) : (
              <span className="tabular-nums">{formatPostDate(item.postedAt)}</span>
            )}
            <span className="inline-flex shrink-0 items-center gap-2 tabular-nums">
              {showShopLink && (
                <span className="hidden sm:inline">
                  {formatPostDate(item.postedAt)}
                </span>
              )}
              {item.viewsRaw && (
                <span className="inline-flex items-center gap-0.5">
                  <Eye className="h-3 w-3" aria-hidden="true" />
                  {item.viewsRaw}
                </span>
              )}
            </span>
          </div>

          <div className="mt-2 flex items-center gap-1.5">
            <Link
              href={detailHref}
              className="inline-flex min-h-11 flex-1 items-center justify-center rounded-xl border border-line bg-surface-2 px-3 text-xs font-semibold text-ink transition-colors hover:border-line-strong hover:bg-canvas"
            >
              {t("viewDetails")}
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
              className={`inline-flex min-h-11 min-w-11 shrink-0 items-center justify-center rounded-xl border transition-colors ${
                saved
                  ? "border-accent/40 bg-accent-soft text-accent"
                  : "border-line bg-surface-2 text-ink-2 hover:border-line-strong hover:text-ink"
              }`}
            >
              <Bookmark
                className={`h-4 w-4 ${saved ? "fill-accent" : ""}`}
                aria-hidden="true"
              />
            </button>
            <a
              href={item.postUrl}
              target="_blank"
              rel="noopener noreferrer"
              onClick={handleTelegramClick}
              aria-label={`${t("openOnTelegram")}: ${item.title}`}
              className="inline-flex min-h-11 min-w-11 shrink-0 items-center justify-center rounded-xl bg-accent text-accent-ink transition-colors hover:bg-accent-hover"
            >
              <ExternalLink className="h-4 w-4" aria-hidden="true" />
            </a>
          </div>
        </div>
      </div>
    </article>
  );
}
