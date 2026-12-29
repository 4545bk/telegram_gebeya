"use client";

import Link from "next/link";
import { ArrowUpRight, Bookmark, Building2, Calendar, Eye, MapPin } from "lucide-react";
import type { CatalogItem } from "@/lib/listings";
import { formatETB, formatPostDate } from "./categories";
import { useLanguage } from "./LanguageProvider";
import { getSectorLabel, SECTOR_META } from "./sectors";
import { useWatchlist } from "./WatchlistProvider";

interface JobListCardProps {
  item: CatalogItem;
  isSold: boolean;
  showShopLink: boolean;
}

export function JobListCard({ item, isSold, showShopLink }: JobListCardProps) {
  const { locale, t } = useLanguage();
  const { isSaved, toggleSave } = useWatchlist();

  const postType = item.postType ?? "job";
  const sectorMeta = SECTOR_META[postType];
  const SectorIcon = sectorMeta.icon;
  const detailHref = `/p/${encodeURIComponent(item.channel)}/${item.messageId}`;
  const saved = isSaved(item.id);
  const priceDisplay =
    item.priceETB !== null
      ? formatETB(item.priceETB)
      : sectorMeta.emptyPriceLabel;

  return (
    <article className="group flex flex-col justify-between gap-3 rounded-2xl border border-line bg-surface p-4 transition-shadow motion-safe:hover:shadow-card sm:flex-row sm:items-center sm:gap-4">
      <div className="flex min-w-0 flex-1 items-start gap-3.5">
        <Link
          href={detailHref}
          aria-label={`${t("viewDetails")}: ${item.title}`}
          className={`flex h-12 w-12 shrink-0 items-center justify-center rounded-xl border border-line transition-colors ${
            postType === "opportunity"
              ? "bg-gold-soft text-gold"
              : "bg-accent-soft text-accent"
          }`}
        >
          <SectorIcon className="h-5 w-5" aria-hidden="true" />
        </Link>

        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-1.5">
            <span
              className={`rounded-full px-2 py-0.5 text-[10px] font-semibold ${
                isSold
                  ? "bg-danger-soft text-danger"
                  : postType === "opportunity"
                    ? "bg-gold-soft text-gold"
                    : "bg-accent-soft text-accent"
              }`}
            >
              {isSold ? "Closed" : getSectorLabel(postType, locale)}
            </span>
            {item.employmentType && (
              <span className="rounded-full border border-line bg-surface-2 px-2 py-0.5 text-[10px] font-semibold text-ink-2">
                {item.employmentType}
              </span>
            )}
            {item.deadline && (
              <span className="inline-flex items-center gap-1 rounded-full bg-surface-2 px-2 py-0.5 text-[10px] font-medium text-ink-2">
                <Calendar className="h-2.5 w-2.5 shrink-0 text-accent" aria-hidden="true" />
                <span className="truncate">{item.deadline}</span>
              </span>
            )}
          </div>

          <Link
            href={detailHref}
            className="mt-1.5 line-clamp-2 block text-sm font-semibold leading-snug text-ink transition-colors group-hover:text-accent sm:text-[15px]"
          >
            {item.title}
          </Link>

          <div className="mt-1.5 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-ink-2">
            {item.organization && (
              <span className="inline-flex items-center gap-1 font-medium text-ink">
                <Building2 className="h-3 w-3 shrink-0 text-ink-3" aria-hidden="true" />
                <span className="truncate">{item.organization}</span>
              </span>
            )}
            {item.location && (
              <span className="inline-flex items-center gap-1">
                <MapPin className="h-3 w-3 shrink-0 text-ink-3" aria-hidden="true" />
                <span>{item.location}</span>
              </span>
            )}
            {showShopLink && (
              <Link
                href={`/s/${encodeURIComponent(item.channel)}`}
                className="font-semibold text-accent hover:underline"
                translate="no"
              >
                @{item.channel}
              </Link>
            )}
            <span className="text-ink-3 tabular-nums">
              {formatPostDate(item.postedAt)}
            </span>
            {item.viewsRaw && (
              <span className="inline-flex items-center gap-0.5 text-ink-3 tabular-nums">
                <Eye className="h-3 w-3" aria-hidden="true" />
                {item.viewsRaw}
              </span>
            )}
          </div>
        </div>
      </div>

      <div className="flex shrink-0 items-center justify-between gap-2 border-t border-line pt-3 sm:flex-col sm:items-end sm:border-t-0 sm:pt-0">
        <p className="text-sm font-bold text-ink tabular-nums">{priceDisplay}</p>

        <div className="flex items-center gap-1.5">
          <button
            type="button"
            aria-pressed={saved}
            aria-label={saved ? `${t("savedItem")}: ${item.title}` : `${t("saveItem")}: ${item.title}`}
            onClick={() => toggleSave(item)}
            className={`inline-flex min-h-11 min-w-11 items-center justify-center rounded-xl border transition-colors ${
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

          <Link
            href={detailHref}
            className="inline-flex min-h-11 items-center justify-center gap-1 rounded-xl bg-accent px-3.5 text-xs font-semibold text-accent-ink transition-colors hover:bg-accent-hover"
          >
            <span>{t("viewDetails")}</span>
            <ArrowUpRight className="h-3.5 w-3.5" aria-hidden="true" />
          </Link>
        </div>
      </div>
    </article>
  );
}
