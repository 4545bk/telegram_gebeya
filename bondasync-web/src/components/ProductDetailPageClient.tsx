"use client";

import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import {
  ArrowLeft,
  ArrowUpRight,
  Bookmark,
  Check,
  ChevronLeft,
  ChevronRight,
  Copy,
  ExternalLink,
  Flag,
  Handshake,
  ImageOff,
  Loader2,
  MessageCircle,
  Send,
  Share2,
  ShieldCheck,
  Sparkles,
  Store,
  ZoomIn,
} from "lucide-react";
import { getCategoryLabel } from "@/lib/i18n";
import type { CatalogItem, ShopSummary } from "@/lib/listings";
import { recordRecentlyViewed } from "@/lib/recently-viewed";
import { recordItemTasteSignal } from "@/lib/taste";
import { haptic, openExternal } from "@/lib/telegram";
import { trackEvent } from "@/lib/track-client";
import { AnalyticsBeacon } from "./AnalyticsBeacon";
import { formatConditionLabel, formatETB, formatPostDate, formatRecencyLabel } from "./categories";
import { FollowButton } from "./FollowButton";
import { ImageLightbox } from "./ImageLightbox";
import { useLanguage } from "./LanguageProvider";
import { MakeOfferModal } from "./MakeOfferModal";
import { ProductCard } from "./ProductCard";
import { getSectorLabel, SECTOR_META } from "./sectors";
import { useWatchlist } from "./WatchlistProvider";

interface ProductDetailPageClientProps {
  item: CatalogItem;
  shop: ShopSummary | null;
  similarItems: CatalogItem[];
}

export function ProductDetailPageClient({
  item,
  shop,
  similarItems,
}: ProductDetailPageClientProps) {
  const { locale, t } = useLanguage();
  const { isSaved, toggleSave } = useWatchlist();
  const saved = isSaved(item.id);

  const [photoIdx, setPhotoIdx] = useState(0);
  const [failedImages, setFailedImages] = useState<Record<number, boolean>>({});
  const [hoverZoom, setHoverZoom] = useState<{ active: boolean; x: number; y: number }>({
    active: false,
    x: 50,
    y: 50,
  });
  const [lightboxOpen, setLightboxOpen] = useState(false);
  const [offerModalOpen, setOfferModalOpen] = useState(false);
  const [refCopied, setRefCopied] = useState(false);
  const [linkCopied, setLinkCopied] = useState(false);
  const [reportedSold, setReportedSold] = useState(item.status === "sold");
  const [isReportingSold, setIsReportingSold] = useState(false);
  const trackRef = useRef<HTMLDivElement>(null);

  const isSold = reportedSold || item.status === "sold";
  const recencyLabel = formatRecencyLabel(shop?.lastActiveAt ?? item.postedAt);

  useEffect(() => {
    recordRecentlyViewed(item);
    recordItemTasteSignal(item, "view");
  }, [item]);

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
    if (!track) return;
    const clamped = Math.max(0, Math.min(idx, item.images.length - 1));
    setPhotoIdx(clamped);
    track.scrollTo({ left: clamped * track.clientWidth, behavior: "smooth" });
  };

  const handleStep = (delta: number) => {
    const track = trackRef.current;
    if (!track || item.images.length === 0) return;
    const nextIdx = (photoIdx + delta + item.images.length) % item.images.length;
    setPhotoIdx(nextIdx);
    track.scrollTo({ left: nextIdx * track.clientWidth, behavior: "smooth" });
  };

  const getCanonicalUrl = () => {
    if (typeof window === "undefined") {
      return `https://telegram-gebeya.vercel.app/p/${encodeURIComponent(item.channel)}/${item.messageId}`;
    }
    return `${window.location.origin}/p/${encodeURIComponent(item.channel)}/${item.messageId}`;
  };

  const handleCopyRef = async () => {
    try {
      await navigator.clipboard.writeText(`@${item.channel}/${item.messageId}`);
      haptic("light");
      setRefCopied(true);
      setTimeout(() => setRefCopied(false), 2000);
    } catch {
      setRefCopied(false);
    }
  };

  const handleCopyLink = async () => {
    try {
      await navigator.clipboard.writeText(getCanonicalUrl());
      haptic("light");
      setLinkCopied(true);
      setTimeout(() => setLinkCopied(false), 2000);
    } catch {
      setLinkCopied(false);
    }
  };

  const handleShareTelegram = () => {
    const url = getCanonicalUrl();
    const text = `${item.title} — ${formatETB(item.priceETB)} (@${item.channel})`;
    openExternal(
      `https://t.me/share/url?url=${encodeURIComponent(url)}&text=${encodeURIComponent(text)}`
    );
  };

  const handleShareWhatsApp = () => {
    const url = getCanonicalUrl();
    const text = `${item.title} — ${formatETB(item.priceETB)} on Telegram Gebeya: ${url}`;
    openExternal(`https://wa.me/?text=${encodeURIComponent(text)}`);
  };

  const handleNativeShare = async () => {
    const url = getCanonicalUrl();
    if (typeof navigator !== "undefined" && navigator.share) {
      try {
        await navigator.share({
          title: `${item.title} — ${formatETB(item.priceETB)}`,
          url,
        });
        return;
      } catch {
        return;
      }
    }
    handleShareTelegram();
  };

  const handleReportSold = async () => {
    if (isSold || isReportingSold) return;
    setIsReportingSold(true);
    try {
      const res = await fetch("/api/products/report-sold", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          channel: item.channel,
          messageId: item.messageId,
        }),
      });
      if (res.ok) {
        haptic("medium");
        setReportedSold(true);
      }
    } finally {
      setIsReportingSold(false);
    }
  };

  const postType = item.postType ?? "product";
  const sectorMeta = SECTOR_META[postType];
  const canMakeOffer =
    !isSold &&
    (postType === "product" ||
      postType === "real_estate" ||
      postType === "service" ||
      postType === "fitness");

  const specRows: Array<{ label: string; value: string; tabular?: boolean }> = [
    { label: "Sector", value: getSectorLabel(postType, locale) },
    {
      label: postType === "job" ? "Salary" : "Listed price",
      value:
        item.priceETB !== null
          ? formatETB(item.priceETB)
          : sectorMeta.emptyPriceLabel,
      tabular: true,
    },
    ...(item.organization
      ? [{ label: "Organization", value: item.organization }]
      : []),
    ...(item.employmentType
      ? [{ label: "Type / mode", value: item.employmentType }]
      : []),
    ...(item.deadline ? [{ label: "Deadline / date", value: item.deadline }] : []),
    ...(item.marketMedianETB
      ? [
          {
            label: "Addis median",
            value: item.dealPercentBelowMedian
              ? `${formatETB(item.marketMedianETB)} (${item.dealPercentBelowMedian}% below avg)`
              : formatETB(item.marketMedianETB),
            tabular: true,
          },
        ]
      : []),
    { label: "Currency", value: "ETB — Ethiopian Birr" },
    ...(formatConditionLabel(item.condition)
      ? [{ label: "Condition", value: formatConditionLabel(item.condition)! }]
      : []),
    { label: "Availability", value: isSold ? "Sold (ተሽጧል)" : t("available") },
    { label: "Category", value: getCategoryLabel(item.category, locale) },
    ...(item.size ? [{ label: "Size / spec", value: item.size, tabular: true }] : []),
    ...(item.brand ? [{ label: "Brand", value: item.brand }] : []),
    ...(item.color ? [{ label: "Color", value: item.color }] : []),
    ...(item.location ? [{ label: "Location", value: item.location }] : []),
    { label: "Posted", value: formatPostDate(item.postedAt), tabular: true },
    ...(item.viewsRaw ? [{ label: "Views", value: item.viewsRaw, tabular: true }] : []),
  ];

  return (
    <>
      <AnalyticsBeacon
        type="product_view"
        channel={item.channel}
        messageId={item.messageId}
      />
      <main
        id="main-content"
        className="mx-auto max-w-7xl px-4 pb-28 pt-5 sm:px-6 sm:pt-8 md:pb-12"
      >
        {/* Breadcrumb */}
        <nav
          aria-label="Breadcrumb"
          className="mb-5 flex flex-wrap items-center gap-2 text-xs text-ink-2"
        >
          <Link
            href="/"
            className="inline-flex min-h-11 items-center gap-1.5 font-semibold text-ink-2 transition-colors hover:text-ink sm:min-h-0"
          >
            <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
            {t("backToMarketplace")}
          </Link>
          <span aria-hidden="true" className="text-ink-3">/</span>
          <Link
            href={`/s/${encodeURIComponent(item.channel)}`}
            className="font-semibold text-accent hover:underline"
            translate="no"
          >
            @{item.channel}
          </Link>
          <span aria-hidden="true" className="text-ink-3">/</span>
          <Link
            href={`/?category=${encodeURIComponent(item.category)}`}
            className="capitalize text-ink-2 hover:text-ink hover:underline"
          >
            {getCategoryLabel(item.category, locale)}
          </Link>
        </nav>

        {/* Product Detail Two-Column Card */}
        <div className="overflow-hidden rounded-3xl border border-line bg-surface">
          <div className="grid grid-cols-1 lg:grid-cols-12">
            {/* Swipeable Gallery */}
            <div className="flex flex-col bg-surface-2 lg:col-span-6 lg:border-r lg:border-line">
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
                            <ImageOff className="h-8 w-8" aria-hidden="true" />
                            <span className="text-xs">Image unavailable</span>
                          </div>
                        ) : (
                          <div
                            onMouseMove={(e) => {
                              const rect = e.currentTarget.getBoundingClientRect();
                              const x = Math.max(
                                0,
                                Math.min(100, ((e.clientX - rect.left) / rect.width) * 100)
                              );
                              const y = Math.max(
                                0,
                                Math.min(100, ((e.clientY - rect.top) / rect.height) * 100)
                              );
                              setHoverZoom({ active: true, x, y });
                            }}
                            onMouseLeave={() =>
                              setHoverZoom((prev) => ({ ...prev, active: false }))
                            }
                            onClick={() => setLightboxOpen(true)}
                            className="relative h-full w-full cursor-zoom-in overflow-hidden"
                          >
                            <img
                              src={img}
                              alt={`${item.title} — photo ${idx + 1} of ${item.images.length}`}
                              width={800}
                              height={1000}
                              referrerPolicy="no-referrer"
                              onError={() =>
                                setFailedImages((prev) => ({ ...prev, [idx]: true }))
                              }
                              style={
                                hoverZoom.active && idx === photoIdx
                                  ? { transformOrigin: `${hoverZoom.x}% ${hoverZoom.y}%` }
                                  : undefined
                              }
                              className={`h-full w-full object-contain transition-transform duration-150 ${
                                hoverZoom.active && idx === photoIdx
                                  ? "md:scale-[2.15]"
                                  : "scale-100"
                              }`}
                            />
                            <span className="pointer-events-none absolute bottom-3 left-3 inline-flex items-center gap-1 rounded-full bg-ink/75 px-2.5 py-1 text-[11px] font-semibold text-surface backdrop-blur-sm">
                              <ZoomIn className="h-3.5 w-3.5" aria-hidden="true" />
                              <span className="hidden md:inline">Hover or tap to zoom</span>
                              <span className="md:hidden">Tap to zoom</span>
                            </span>
                          </div>
                        )}
                      </div>
                    ))
                  ) : (
                    <div className="flex aspect-[4/5] w-full flex-col items-center justify-center gap-2 text-ink-3">
                      <ImageOff className="h-8 w-8" aria-hidden="true" />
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
                      className="absolute left-3 top-1/2 inline-flex min-h-11 min-w-11 -translate-y-1/2 items-center justify-center rounded-full border border-line bg-surface/90 text-ink shadow-card transition-colors hover:bg-surface"
                    >
                      <ChevronLeft className="h-5 w-5" aria-hidden="true" />
                    </button>
                    <button
                      type="button"
                      onClick={() => handleStep(1)}
                      aria-label="Next photo"
                      className="absolute right-3 top-1/2 inline-flex min-h-11 min-w-11 -translate-y-1/2 items-center justify-center rounded-full border border-line bg-surface/90 text-ink shadow-card transition-colors hover:bg-surface"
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
                <div className="no-scrollbar flex items-center gap-2 overflow-x-auto border-t border-line p-3.5">
                  {item.images.map((img, idx) => (
                    <button
                      key={img}
                      type="button"
                      onClick={() => scrollToPhoto(idx)}
                      aria-label={`View photo ${idx + 1}`}
                      aria-pressed={idx === photoIdx}
                      className={`h-16 w-16 shrink-0 overflow-hidden rounded-xl border-2 transition-opacity ${
                        idx === photoIdx
                          ? "border-accent opacity-100"
                          : "border-transparent opacity-60 hover:opacity-100"
                      }`}
                    >
                      <img
                        src={img}
                        alt=""
                        width={64}
                        height={64}
                        referrerPolicy="no-referrer"
                        className="h-full w-full object-cover"
                      />
                    </button>
                  ))}
                </div>
              )}
            </div>

            {/* Product Details & Conversion Column */}
            <div className="flex flex-col gap-5 p-5 sm:p-7 lg:col-span-6">
              <div>
                <div className="flex flex-wrap items-center gap-2">
                  {isSold ? (
                    <span className="inline-flex items-center gap-1 rounded-full bg-danger-soft px-3 py-1 text-xs font-semibold text-danger">
                      {locale === "en" && <span>Sold · </span>}
                      <span lang="am">ተሽጧል</span>
                    </span>
                  ) : (
                    <span className="inline-flex items-center gap-1.5 rounded-full bg-accent-soft px-3 py-1 text-xs font-semibold text-accent">
                      <span
                        aria-hidden="true"
                        className="h-1.5 w-1.5 rounded-full bg-accent"
                      />
                      {t("available")}
                    </span>
                  )}
                  <span className="rounded-full border border-line bg-surface-2 px-3 py-1 text-xs font-medium capitalize text-ink-2">
                    {item.subCategory ?? getCategoryLabel(item.category, locale)}
                  </span>
                </div>

                <h1 className="mt-3 text-balance font-display text-2xl font-semibold leading-tight tracking-tight text-ink sm:text-3xl">
                  {item.title}
                </h1>

                <div className="mt-2.5 flex flex-wrap items-baseline gap-2.5">
                  <p className="font-display text-3xl font-bold text-ink tabular-nums">
                    {formatETB(item.priceETB)}
                  </p>
                  {item.priceDropPercent && item.previousPriceETB ? (
                    <>
                      <span className="text-sm text-ink-3 line-through tabular-nums">
                        {formatETB(item.previousPriceETB)}
                      </span>
                      <span className="rounded-full bg-gold-soft px-2.5 py-0.5 text-xs font-bold text-gold tabular-nums">
                        Price drop -{item.priceDropPercent}%
                      </span>
                    </>
                  ) : item.dealPercentBelowMedian ? (
                    <span className="rounded-full bg-accent-soft px-2.5 py-0.5 text-xs font-bold text-accent tabular-nums">
                      Great deal · {item.dealPercentBelowMedian}% below Addis avg
                    </span>
                  ) : null}
                </div>
              </div>

              {/* Desktop / Tablet Primary CTAs */}
              <div className="hidden flex-wrap items-center gap-2.5 md:flex">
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
                  className="inline-flex min-h-12 flex-1 items-center justify-center gap-2 rounded-xl bg-accent px-5 text-sm font-semibold text-accent-ink transition-colors hover:bg-accent-hover"
                >
                  {postType === "product" ? t("openOnTelegram") : sectorMeta.ctaLabel}
                  <ExternalLink className="h-4 w-4" aria-hidden="true" />
                </a>

                {canMakeOffer && (
                  <button
                    type="button"
                    onClick={() => setOfferModalOpen(true)}
                    className="inline-flex min-h-12 items-center justify-center gap-2 rounded-xl border border-gold/40 bg-gold-soft px-4 text-sm font-semibold text-gold transition-colors hover:bg-gold/15"
                  >
                    <Handshake className="h-4 w-4" aria-hidden="true" />
                    {locale === "am" ? "ዋጋ ድርድር" : "Make Offer"}
                  </button>
                )}

                {item.applyUrl && (
                  <a
                    href={item.applyUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex min-h-12 items-center justify-center gap-2 rounded-xl border border-accent/40 bg-accent-soft px-4 text-sm font-semibold text-accent transition-colors hover:bg-accent hover:text-accent-ink"
                  >
                    Direct link
                    <ArrowUpRight className="h-4 w-4" aria-hidden="true" />
                  </a>
                )}

                <button
                  type="button"
                  aria-pressed={saved}
                  onClick={() => toggleSave(item)}
                  className={`inline-flex min-h-12 items-center justify-center gap-2 rounded-xl border px-4 text-sm font-semibold transition-colors ${
                    saved
                      ? "border-accent/40 bg-accent-soft text-accent"
                      : "border-line bg-surface-2 text-ink hover:border-line-strong"
                  }`}
                >
                  <Bookmark
                    className={`h-4 w-4 ${saved ? "fill-accent" : ""}`}
                    aria-hidden="true"
                  />
                  {saved ? t("savedItem") : t("saveItem")}
                </button>
              </div>

              {/* Direct Share Row (WhatsApp, Telegram, Copy Link) */}
              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={handleShareTelegram}
                  className="inline-flex min-h-11 items-center gap-1.5 rounded-xl border border-line bg-surface-2 px-3.5 text-xs font-semibold text-ink transition-colors hover:border-line-strong hover:text-accent"
                >
                  <Send className="h-3.5 w-3.5 text-accent" aria-hidden="true" />
                  {t("shareTelegram")}
                </button>
                <button
                  type="button"
                  onClick={handleShareWhatsApp}
                  className="inline-flex min-h-11 items-center gap-1.5 rounded-xl border border-line bg-surface-2 px-3.5 text-xs font-semibold text-ink transition-colors hover:border-line-strong hover:text-accent"
                >
                  <MessageCircle className="h-3.5 w-3.5 text-accent" aria-hidden="true" />
                  {t("shareWhatsApp")}
                </button>
                <button
                  type="button"
                  onClick={() => void handleCopyLink()}
                  className="inline-flex min-h-11 items-center gap-1.5 rounded-xl border border-line bg-surface-2 px-3.5 text-xs font-semibold text-ink transition-colors hover:border-line-strong"
                >
                  {linkCopied ? (
                    <>
                      <Check className="h-3.5 w-3.5 text-accent" aria-hidden="true" />
                      {t("linkCopied")}
                    </>
                  ) : (
                    <>
                      <Copy className="h-3.5 w-3.5" aria-hidden="true" />
                      {t("copyLink")}
                    </>
                  )}
                </button>
                <button
                  type="button"
                  disabled={isReportingSold || isSold}
                  onClick={() => void handleReportSold()}
                  className="ml-auto inline-flex min-h-11 items-center gap-1.5 rounded-xl border border-line bg-surface-2 px-3 text-xs font-semibold text-ink-2 transition-colors hover:border-danger hover:text-danger disabled:cursor-default disabled:opacity-60"
                >
                  {isReportingSold ? (
                    <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
                  ) : (
                    <Flag className="h-3.5 w-3.5" aria-hidden="true" />
                  )}
                  {isSold ? t("markedSold") : t("reportSold")}
                </button>
              </div>

              {/* Seller Trust Card + 1-Tap Follow */}
              <div className="flex items-center gap-2 rounded-2xl border border-line bg-surface-2/60 p-3.5">
                <Link
                  href={`/s/${encodeURIComponent(item.channel)}`}
                  className="group flex min-w-0 flex-1 items-center gap-3.5"
                >
                  <div className="h-14 w-14 shrink-0 overflow-hidden rounded-xl border border-line bg-surface">
                    {shop?.previewImage ? (
                      <img
                        src={shop.previewImage}
                        alt={shop.name}
                        width={56}
                        height={56}
                        referrerPolicy="no-referrer"
                        className="h-full w-full object-cover"
                      />
                    ) : (
                      <div className="flex h-full w-full items-center justify-center text-sm font-bold uppercase text-accent">
                        {item.channel.slice(0, 2)}
                      </div>
                    )}
                  </div>

                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <p
                        className="truncate text-sm font-semibold text-ink group-hover:text-accent"
                        translate="no"
                      >
                        @{item.channel}
                      </p>
                      <span
                        className={`rounded-full px-2 py-0.5 text-[10px] font-semibold ${
                          shop?.claimed
                            ? "bg-gold-soft text-gold"
                            : "bg-accent-soft text-accent"
                        }`}
                      >
                        {shop?.claimed ? t("sellerVerified") : t("sellerAutoSynced")}
                      </span>
                      {typeof shop?.trustScore === "number" && (
                        <span className="inline-flex items-center gap-0.5 rounded-full bg-surface px-2 py-0.5 text-[10px] font-semibold text-ink tabular-nums">
                          <ShieldCheck className="h-3 w-3 text-accent" aria-hidden="true" />
                          {shop.trustScore}/100
                        </span>
                      )}
                      {recencyLabel && (
                        <span className="rounded-full bg-surface px-2 py-0.5 text-[10px] font-medium text-ink-2">
                          {recencyLabel}
                        </span>
                      )}
                    </div>
                    <p className="mt-0.5 text-xs text-ink-2 tabular-nums">
                      {shop ? (
                        <>
                          {shop.availableCount} {t("headerAvailable")} ·{" "}
                          {shop.soldCount} {t("sold").toLowerCase()}
                        </>
                      ) : (
                        "Public Telegram storefront"
                      )}
                    </p>
                  </div>
                </Link>

                <FollowButton channel={item.channel} compact />
              </div>

              {/* Specifications Table */}
              <div>
                <h2 className="mb-2 text-xs font-semibold text-ink-2">
                  {t("specsTitle")}
                </h2>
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
              </div>

              {/* Original Caption */}
              <div className="rounded-xl border border-line bg-surface-2 p-4">
                <p className="text-xs font-semibold text-ink-2">
                  {t("originalCaption")}
                </p>
                <p className="mt-1.5 whitespace-pre-wrap break-words text-sm leading-relaxed text-ink">
                  {item.rawCaption || "No caption text provided."}
                </p>
              </div>

              {/* Reference & AI Attribution */}
              <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-line bg-surface px-3.5 py-2.5">
                <div className="min-w-0">
                  <p className="text-[11px] text-ink-3">{t("listingRef")}</p>
                  <p
                    className="truncate text-xs font-semibold text-ink tabular-nums"
                    translate="no"
                  >
                    @{item.channel}/{item.messageId}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => void handleCopyRef()}
                  className="inline-flex min-h-11 items-center gap-1.5 rounded-lg border border-line bg-surface-2 px-3 text-xs font-semibold text-ink transition-colors hover:border-line-strong"
                >
                  {refCopied ? (
                    <>
                      <Check className="h-3.5 w-3.5 text-accent" aria-hidden="true" />
                      {t("linkCopied")}
                    </>
                  ) : (
                    <>
                      <Copy className="h-3.5 w-3.5" aria-hidden="true" />
                      {t("copyRef")}
                    </>
                  )}
                </button>
              </div>

              <p className="inline-flex items-center gap-1.5 text-xs text-ink-3">
                <Sparkles className="h-3.5 w-3.5 text-accent" aria-hidden="true" />
                {item.aiExtracted
                  ? "Structured automatically with multimodal Gemini AI"
                  : "Parsed from public post caption"}
              </p>
            </div>
          </div>
        </div>

        {/* Similar Items Recommendation Strip */}
        {similarItems.length > 0 && (
          <section
            aria-labelledby="similar-items-heading"
            className="mt-10 sm:mt-12"
          >
            <div className="mb-4 flex items-center justify-between gap-2">
              <div>
                <h2
                  id="similar-items-heading"
                  className="font-display text-xl font-semibold tracking-tight text-ink sm:text-2xl"
                >
                  {t("similarItemsTitle")}
                </h2>
                <p className="mt-0.5 text-xs text-ink-2">
                  {t("similarItemsSub")}
                </p>
              </div>
              <Link
                href={`/?category=${encodeURIComponent(item.category)}`}
                className="inline-flex min-h-11 items-center gap-1 text-xs font-semibold text-accent hover:underline"
              >
                {getCategoryLabel(item.category, locale)}
                <ArrowUpRight className="h-3.5 w-3.5" aria-hidden="true" />
              </Link>
            </div>

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 sm:gap-4 lg:grid-cols-3">
              {similarItems.map((similar) => (
                <ProductCard
                  key={similar.id}
                  item={similar}
                  isSold={similar.status === "sold"}
                  showShopLink
                />
              ))}
            </div>
          </section>
        )}
      </main>

      {/* Mobile Sticky Bottom Action Bar */}
      <div className="fixed inset-x-0 bottom-0 z-30 border-t border-line bg-surface/95 px-4 pb-[calc(0.75rem+var(--safe-bottom))] pt-3 backdrop-blur-md md:hidden">
        <div className="mx-auto flex max-w-7xl items-center gap-2">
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
            {t("openOnTelegram")}
            <ExternalLink className="h-4 w-4" aria-hidden="true" />
          </a>

          {canMakeOffer && (
            <button
              type="button"
              onClick={() => setOfferModalOpen(true)}
              className="inline-flex min-h-12 shrink-0 items-center justify-center gap-1.5 rounded-xl border border-gold/40 bg-gold-soft px-3.5 text-xs font-semibold text-gold"
            >
              <Handshake className="h-4 w-4" aria-hidden="true" />
              <span>{locale === "am" ? "ድርድር" : "Offer"}</span>
            </button>
          )}

          <button
            type="button"
            aria-pressed={saved}
            onClick={() => toggleSave(item)}
            aria-label={saved ? t("savedItem") : t("saveItem")}
            className={`inline-flex min-h-12 min-w-12 shrink-0 items-center justify-center rounded-xl border transition-colors ${
              saved
                ? "border-accent/40 bg-accent-soft text-accent"
                : "border-line bg-surface-2 text-ink"
            }`}
          >
            <Bookmark
              className={`h-4 w-4 ${saved ? "fill-accent" : ""}`}
              aria-hidden="true"
            />
          </button>

          <button
            type="button"
            onClick={() => void handleNativeShare()}
            aria-label="Share this listing"
            className="inline-flex min-h-12 min-w-12 shrink-0 items-center justify-center rounded-xl border border-line bg-surface-2 text-ink"
          >
            <Share2 className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>
      </div>
      <ImageLightbox
        open={lightboxOpen}
        images={item.images}
        title={item.title}
        initialIndex={photoIdx}
        onClose={() => setLightboxOpen(false)}
      />
      <MakeOfferModal
        open={offerModalOpen}
        item={item}
        onClose={() => setOfferModalOpen(false)}
      />
    </>
  );
}
