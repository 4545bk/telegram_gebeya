"use client";

import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import {
  ArrowUpRight,
  Bookmark,
  Check,
  ChevronLeft,
  ChevronRight,
  Copy,
  ExternalLink,
  Flag,
  ImageOff,
  Loader2,
  Share2,
  Sparkles,
  X,
} from "lucide-react";
import type { CatalogItem } from "@/lib/listings";
import { haptic, openExternal } from "@/lib/telegram";
import { trackEvent } from "@/lib/track-client";
import { CATEGORY_META, formatConditionLabel, formatETB, formatPostDate } from "./categories";
import { Dialog } from "./Dialog";
import { useWatchlist } from "./WatchlistProvider";

interface ProductDetailSheetProps {
  item: CatalogItem | null;
  isSold: boolean;
  isReportingSold: boolean;
  onClose: () => void;
  onReportSold: (item: CatalogItem) => void;
}

export function ProductDetailSheet({
  item,
  isSold,
  isReportingSold,
  onClose,
  onReportSold,
}: ProductDetailSheetProps) {
  const [photoIdx, setPhotoIdx] = useState(0);
  const [failedImages, setFailedImages] = useState<Record<number, boolean>>({});
  const [refCopied, setRefCopied] = useState(false);
  const trackRef = useRef<HTMLDivElement>(null);
  const { isSaved, toggleSave } = useWatchlist();
  const saved = item ? isSaved(item.id) : false;

  useEffect(() => {
    setPhotoIdx(0);
    setFailedImages({});
    setRefCopied(false);
    if (trackRef.current) {
      trackRef.current.scrollLeft = 0;
    }
  }, [item?.id]);

  const handleGalleryScroll = () => {
    const track = trackRef.current;
    if (!track || track.clientWidth === 0) return;
    const nextIdx = Math.round(track.scrollLeft / track.clientWidth);
    if (nextIdx !== photoIdx) {
      setPhotoIdx(nextIdx);
    }
  };

  const scrollToPhoto = (idx: number) => {
    const track = trackRef.current;
    if (!track || !item) return;
    const clamped = Math.max(0, Math.min(idx, item.images.length - 1));
    setPhotoIdx(clamped);
    track.scrollTo({ left: clamped * track.clientWidth, behavior: "smooth" });
  };

  const handleStep = (delta: number) => {
    if (!item) return;
    const track = trackRef.current;
    if (!track) return;
    const nextIdx = (photoIdx + delta + item.images.length) % item.images.length;
    setPhotoIdx(nextIdx);
    track.scrollTo({ left: nextIdx * track.clientWidth, behavior: "smooth" });
  };

  const handleCopyRef = async () => {
    if (!item) return;
    const refText = `@${item.channel}/${item.messageId}`;
    try {
      await navigator.clipboard.writeText(refText);
      haptic("light");
      setRefCopied(true);
      setTimeout(() => setRefCopied(false), 2000);
    } catch {
      setRefCopied(false);
    }
  };

  const handleShare = async () => {
    if (!item) return;
    const shareUrl = `${window.location.origin}/p/${encodeURIComponent(item.channel)}/${item.messageId}`;
    if (typeof navigator !== "undefined" && navigator.share) {
      try {
        await navigator.share({ title: item.title, url: shareUrl });
        return;
      } catch {
        // User cancelled or share failed; fall through only if share isn't supported
        return;
      }
    }
    const tgShare = `https://t.me/share/url?url=${encodeURIComponent(shareUrl)}&text=${encodeURIComponent(item.title)}`;
    openExternal(tgShare);
  };

  const specRows: Array<{ label: string; value: string; tabular?: boolean }> = item
    ? [
        { label: "Listed price", value: formatETB(item.priceETB), tabular: true },
        { label: "Currency", value: "ETB — Ethiopian Birr" },
        ...(formatConditionLabel(item.condition)
          ? [{ label: "Condition", value: formatConditionLabel(item.condition)! }]
          : []),
        { label: "Availability", value: isSold ? "Sold (ተሽጧል)" : "Available" },
        { label: "Category", value: CATEGORY_META[item.category].label },
        ...(item.size ? [{ label: "Size / spec", value: item.size, tabular: true }] : []),
        ...(item.brand ? [{ label: "Brand", value: item.brand }] : []),
        ...(item.color ? [{ label: "Color", value: item.color }] : []),
        ...(item.location ? [{ label: "Location", value: item.location }] : []),
        { label: "Posted", value: formatPostDate(item.postedAt), tabular: true },
        ...(item.viewsRaw ? [{ label: "Views", value: item.viewsRaw, tabular: true }] : []),
      ]
    : [];

  return (
    <Dialog
      open={item !== null}
      onClose={onClose}
      labelledBy="product-detail-title"
      size="lg"
    >
      {item && (
        <>
          {/* Sticky Header */}
          <div className="flex shrink-0 items-center justify-between gap-3 border-b border-line px-4 py-3 sm:px-5">
            <div className="flex min-w-0 items-center gap-3">
              <span
                aria-hidden="true"
                className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-accent-soft text-xs font-bold uppercase text-accent"
              >
                {item.channel.slice(0, 2)}
              </span>
              <div className="min-w-0">
                <Link
                  href={`/s/${item.channel}`}
                  onClick={onClose}
                  className="inline-block max-w-full truncate rounded-sm text-sm font-semibold text-ink transition-colors hover:text-accent hover:underline"
                  translate="no"
                >
                  @{item.channel}
                </Link>
                <p className="truncate text-xs text-ink-2">
                  Public Telegram channel · synced automatically
                </p>
              </div>
            </div>

            <div className="flex shrink-0 items-center gap-1">
              <Link
                href={`/p/${encodeURIComponent(item.channel)}/${item.messageId}`}
                onClick={onClose}
                className="inline-flex min-h-11 items-center gap-1 rounded-xl border border-line bg-surface-2 px-3 text-xs font-semibold text-ink transition-colors hover:border-line-strong hover:text-accent"
              >
                Full page
                <ArrowUpRight className="h-3.5 w-3.5" aria-hidden="true" />
              </Link>
              <button
                type="button"
                onClick={onClose}
                aria-label="Close product details"
                className="inline-flex min-h-11 min-w-11 shrink-0 items-center justify-center rounded-full text-ink-2 transition-colors hover:bg-surface-2 hover:text-ink"
              >
                <X className="h-5 w-5" aria-hidden="true" />
              </button>
            </div>
          </div>

          {/* Scrollable Body */}
          <div className="grid flex-1 grid-cols-1 overflow-y-auto overscroll-contain md:grid-cols-2">
            {/* Swipeable Gallery */}
            <div className="flex flex-col bg-surface-2 md:justify-center md:border-r md:border-line">
              <div className="relative">
                <div
                  ref={trackRef}
                  onScroll={handleGalleryScroll}
                  className="no-scrollbar flex snap-x snap-mandatory overflow-x-auto"
                >
                  {item.images.length > 0 ? (
                    item.images.map((img, idx) => (
                      <div
                        key={img}
                        className="flex aspect-[4/5] w-full shrink-0 snap-center items-center justify-center bg-surface-2"
                      >
                        {failedImages[idx] ? (
                          <div className="flex h-full w-full flex-col items-center justify-center gap-2 text-ink-3">
                            <ImageOff className="h-7 w-7" aria-hidden="true" />
                            <span className="text-xs">Image unavailable</span>
                          </div>
                        ) : (
                          <img
                            src={img}
                            alt={`${item.title} — photo ${idx + 1} of ${item.images.length}`}
                            width={600}
                            height={750}
                            referrerPolicy="no-referrer"
                            onError={() =>
                              setFailedImages((prev) => ({ ...prev, [idx]: true }))
                            }
                            className="h-full w-full object-contain"
                          />
                        )}
                      </div>
                    ))
                  ) : (
                    <div className="flex aspect-[4/5] w-full flex-col items-center justify-center gap-2 text-ink-3">
                      <ImageOff className="h-7 w-7" aria-hidden="true" />
                      <span className="text-xs">No photo available</span>
                    </div>
                  )}
                </div>

                {item.images.length > 1 && (
                  <>
                    <button
                      type="button"
                      onClick={() => handleStep(-1)}
                      aria-label="Previous photo"
                      className="absolute left-2.5 top-1/2 inline-flex min-h-11 min-w-11 -translate-y-1/2 items-center justify-center rounded-full border border-line bg-surface/90 text-ink shadow-card transition-opacity hover:bg-surface"
                    >
                      <ChevronLeft className="h-5 w-5" aria-hidden="true" />
                    </button>
                    <button
                      type="button"
                      onClick={() => handleStep(1)}
                      aria-label="Next photo"
                      className="absolute right-2.5 top-1/2 inline-flex min-h-11 min-w-11 -translate-y-1/2 items-center justify-center rounded-full border border-line bg-surface/90 text-ink shadow-card transition-opacity hover:bg-surface"
                    >
                      <ChevronRight className="h-5 w-5" aria-hidden="true" />
                    </button>
                    <span className="absolute bottom-3 right-3 rounded-full bg-ink/80 px-2.5 py-1 text-[11px] font-semibold text-surface tabular-nums">
                      {photoIdx + 1} / {item.images.length}
                    </span>
                  </>
                )}
              </div>

              {item.images.length > 1 && (
                <div className="no-scrollbar flex items-center gap-2 overflow-x-auto border-t border-line p-3">
                  {item.images.map((img, idx) => (
                    <button
                      key={img}
                      type="button"
                      onClick={() => scrollToPhoto(idx)}
                      aria-label={`View photo ${idx + 1}`}
                      aria-pressed={idx === photoIdx}
                      className={`h-14 w-14 shrink-0 overflow-hidden rounded-lg border-2 transition-opacity ${
                        idx === photoIdx
                          ? "border-accent opacity-100"
                          : "border-transparent opacity-60 hover:opacity-100"
                      }`}
                    >
                      <img
                        src={img}
                        alt=""
                        width={56}
                        height={56}
                        referrerPolicy="no-referrer"
                        className="h-full w-full object-cover"
                      />
                    </button>
                  ))}
                </div>
              )}
            </div>

            {/* Info Panel */}
            <div className="flex flex-col gap-5 p-4 sm:p-6">
              <div>
                <div className="flex flex-wrap items-center gap-2">
                  {isSold ? (
                    <span className="inline-flex items-center gap-1 rounded-full bg-danger-soft px-2.5 py-1 text-xs font-semibold text-danger">
                      Sold · <span lang="am">ተሽጧል</span>
                    </span>
                  ) : (
                    <span className="inline-flex items-center gap-1.5 rounded-full bg-accent-soft px-2.5 py-1 text-xs font-semibold text-accent">
                      <span
                        aria-hidden="true"
                        className="h-1.5 w-1.5 rounded-full bg-accent"
                      />
                      Available
                    </span>
                  )}
                  <span className="rounded-full border border-line bg-surface-2 px-2.5 py-1 text-xs font-medium capitalize text-ink-2">
                    {item.subCategory ?? CATEGORY_META[item.category].label}
                  </span>
                </div>

                <h2
                  id="product-detail-title"
                  className="mt-3 text-balance font-display text-2xl font-semibold leading-tight tracking-tight text-ink"
                >
                  {item.title}
                </h2>

                <p className="mt-2 text-2xl font-bold text-ink tabular-nums">
                  {formatETB(item.priceETB)}
                </p>
              </div>

              {/* Specification Breakdown */}
              <div className="overflow-hidden rounded-xl border border-line">
                <dl className="divide-y divide-line text-sm">
                  {specRows.map((row) => (
                    <div
                      key={row.label}
                      className="flex items-center justify-between gap-4 bg-surface px-3.5 py-2.5 odd:bg-surface-2/60"
                    >
                      <dt className="text-xs text-ink-2">{row.label}</dt>
                      <dd
                        className={`text-right text-xs font-semibold text-ink ${
                          row.tabular ? "tabular-nums" : ""
                        }`}
                      >
                        {row.value}
                      </dd>
                    </div>
                  ))}
                </dl>
              </div>

              {/* Original Telegram Caption */}
              <div className="rounded-xl border border-line bg-surface-2 p-3.5">
                <p className="text-xs font-semibold text-ink-2">
                  Original Telegram caption
                </p>
                <p className="mt-1.5 whitespace-pre-wrap break-words text-sm leading-relaxed text-ink">
                  {item.rawCaption || "No caption text provided."}
                </p>
              </div>

              {/* Copyable Reference & Extraction Source */}
              <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-line bg-surface px-3.5 py-2.5">
                <div className="min-w-0">
                  <p className="text-[11px] text-ink-3">Listing reference</p>
                  <p
                    className="truncate text-xs font-semibold text-ink tabular-nums"
                    translate="no"
                  >
                    @{item.channel}/{item.messageId}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={handleCopyRef}
                  className="inline-flex min-h-11 items-center gap-1.5 rounded-lg border border-line bg-surface-2 px-3 text-xs font-semibold text-ink transition-colors hover:border-line-strong"
                >
                  {refCopied ? (
                    <>
                      <Check className="h-3.5 w-3.5 text-accent" aria-hidden="true" />
                      Copied
                    </>
                  ) : (
                    <>
                      <Copy className="h-3.5 w-3.5" aria-hidden="true" />
                      Copy ref
                    </>
                  )}
                </button>
                <span className="sr-only" aria-live="polite">
                  {refCopied ? "Listing reference copied to clipboard." : ""}
                </span>
              </div>

              <p className="inline-flex items-center gap-1.5 text-xs text-ink-3">
                <Sparkles className="h-3.5 w-3.5 text-accent" aria-hidden="true" />
                {item.aiExtracted
                  ? "Structured automatically with multimodal Gemini AI"
                  : "Parsed from public post caption (fallback mode)"}
              </p>
            </div>
          </div>

          {/* Sticky Bottom Action Bar */}
          <div className="shrink-0 border-t border-line bg-surface px-4 pb-[calc(0.75rem+var(--safe-bottom))] pt-3 sm:px-5">
            <div className="flex items-center gap-2">
              <a
                href={item.postUrl}
                target="_blank"
                rel="noopener noreferrer"
                onClick={(e) => {
                  e.preventDefault();
                  trackEvent({
                    type: "telegram_click",
                    channel: item.channel,
                    messageId: item.messageId,
                  });
                  openExternal(item.postUrl);
                }}
                className="inline-flex min-h-12 flex-1 items-center justify-center gap-2 rounded-xl bg-accent px-4 text-sm font-semibold text-accent-ink transition-colors hover:bg-accent-hover"
              >
                Open on Telegram
                <ExternalLink className="h-4 w-4" aria-hidden="true" />
              </a>

              <button
                type="button"
                aria-pressed={saved}
                onClick={() => toggleSave(item)}
                aria-label={saved ? "Remove from saved watchlist" : "Save to watchlist"}
                className={`inline-flex min-h-12 min-w-12 shrink-0 items-center justify-center rounded-xl border transition-colors ${
                  saved
                    ? "border-accent/40 bg-accent-soft text-accent"
                    : "border-line bg-surface-2 text-ink hover:border-line-strong hover:bg-canvas"
                }`}
              >
                <Bookmark
                  className={`h-4 w-4 ${saved ? "fill-accent" : ""}`}
                  aria-hidden="true"
                />
              </button>

              <button
                type="button"
                onClick={() => void handleShare()}
                aria-label="Share this listing"
                className="inline-flex min-h-12 min-w-12 shrink-0 items-center justify-center rounded-xl border border-line bg-surface-2 text-ink transition-colors hover:border-line-strong hover:bg-canvas"
              >
                <Share2 className="h-4 w-4" aria-hidden="true" />
              </button>

              <button
                type="button"
                disabled={isReportingSold || isSold}
                onClick={() => onReportSold(item)}
                aria-label={isSold ? "Marked as sold" : "Report as sold"}
                title={isSold ? "Marked as sold" : "Report as sold"}
                className="inline-flex min-h-12 shrink-0 items-center justify-center gap-1.5 rounded-xl border border-line bg-surface-2 px-3 text-xs font-semibold text-ink-2 transition-colors hover:border-danger hover:text-danger disabled:cursor-default disabled:opacity-60"
              >
                {isReportingSold ? (
                  <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
                ) : (
                  <Flag className="h-4 w-4" aria-hidden="true" />
                )}
                <span className="hidden sm:inline">
                  {isSold ? "Marked as sold" : "Report sold"}
                </span>
              </button>
            </div>
          </div>
        </>
      )}
    </Dialog>
  );
}
