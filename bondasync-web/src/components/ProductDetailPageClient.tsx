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
  Eye,
  Flag,
  Handshake,
  ImageOff,
  Loader2,
  MapPin,
  MessageCircle,
  Scale,
  Send,
  Share2,
  ShieldAlert,
  ShieldCheck,
  X,
  ZoomIn,
} from "lucide-react";
import {
  buildSellerDmUrl,
  extractSellerDmHandle,
  parseCaptionKeyValues,
} from "@/lib/caption-parser";
import { getCategoryLabel } from "@/lib/i18n";
import type { CatalogItem, ShopSummary } from "@/lib/listings";
import { recordRecentlyViewed } from "@/lib/recently-viewed";
import { recordItemTasteSignal } from "@/lib/taste";
import { haptic, openExternal } from "@/lib/telegram";
import { trackEvent } from "@/lib/track-client";
import { AnalyticsBeacon } from "./AnalyticsBeacon";
import {
  formatConditionLabel,
  formatETB,
  formatPostDate,
  formatRecencyLabel,
} from "./categories";
import { useCompare } from "./CompareProvider";
import { Dialog } from "./Dialog";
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
  const { isComparing, toggleCompare } = useCompare();
  const saved = isSaved(item.id);
  const comparing = isComparing(item.id);

  const [photoIdx, setPhotoIdx] = useState(0);
  const [mobilePhotoIdx, setMobilePhotoIdx] = useState(0);
  const [failedImages, setFailedImages] = useState<Record<number, boolean>>({});
  const [hoverZoom, setHoverZoom] = useState<{ active: boolean; x: number; y: number }>({
    active: false,
    x: 50,
    y: 50,
  });
  const [lightboxOpen, setLightboxOpen] = useState(false);
  const [offerModalOpen, setOfferModalOpen] = useState(false);
  const [descExpanded, setDescExpanded] = useState(false);
  const [desktopNotesExpanded, setDesktopNotesExpanded] = useState(false);
  const [showSectionTabs, setShowSectionTabs] = useState(false);
  const [activeSection, setActiveSection] = useState<"top" | "details" | "similar">("top");
  const [refCopied, setRefCopied] = useState(false);
  const [linkCopied, setLinkCopied] = useState(false);
  const [reportedSold, setReportedSold] = useState(item.status === "sold");
  const [isReportingSold, setIsReportingSold] = useState(false);
  const [scamModalOpen, setScamModalOpen] = useState(false);
  const [scamReason, setScamReason] = useState("scam_deposit");
  const [scamNote, setScamNote] = useState("");
  const [scamBusy, setScamBusy] = useState(false);
  const [scamSubmitted, setScamSubmitted] = useState(false);
  const [scamError, setScamError] = useState<string | null>(null);

  const trackRef = useRef<HTMLDivElement>(null);
  const mobileGallerySentinelRef = useRef<HTMLDivElement>(null);

  const isSold = reportedSold || item.status === "sold";
  const recencyLabel = formatRecencyLabel(shop?.lastActiveAt ?? item.postedAt);
  const postType = item.postType ?? "product";
  const sectorMeta = SECTOR_META[postType];
  const canMakeOffer =
    !isSold &&
    (postType === "product" ||
      postType === "real_estate" ||
      postType === "service" ||
      postType === "fitness");

  useEffect(() => {
    recordRecentlyViewed(item);
    recordItemTasteSignal(item, "view");
  }, [item]);

  // Show sticky mobile section tabs (Top / Details / Similar) after scrolling past photos
  useEffect(() => {
    const sentinel = mobileGallerySentinelRef.current;
    if (!sentinel || typeof IntersectionObserver === "undefined") return;
    const observer = new IntersectionObserver(
      (entries) => {
        const entry = entries[0];
        if (!entry) return;
        setShowSectionTabs(!entry.isIntersecting && entry.boundingClientRect.top < 0);
      },
      { threshold: 0 }
    );
    observer.observe(sentinel);
    return () => observer.disconnect();
  }, []);

  const handleGalleryScroll = () => {
    const track = trackRef.current;
    if (!track || track.clientWidth === 0) return;
    const nextIdx = Math.round(track.scrollLeft / track.clientWidth);
    if (nextIdx !== photoIdx) setPhotoIdx(nextIdx);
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
      return `https://hulutera.com/p/${encodeURIComponent(item.channel)}/${item.messageId}`;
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
    const text = `${item.title} — ${formatETB(item.priceETB)} on HuluTera: ${url}`;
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

  const openTelegramPost = () => {
    trackEvent({
      type: "telegram_click",
      channel: item.channel,
      messageId: item.messageId,
    });
    openExternal(item.postUrl);
  };

  const sellerDmHandle = extractSellerDmHandle(item.rawCaption, item.channel);
  const isPriceOnRequest = item.priceETB === null;
  const isLongCaption =
    Boolean(item.rawCaption) &&
    (item.rawCaption.length > 260 || item.rawCaption.split(/\r?\n/).length > 7);

  const openSellerDm = () => {
    if (!sellerDmHandle) {
      openTelegramPost();
      return;
    }
    trackEvent({
      type: "telegram_click",
      channel: item.channel,
      messageId: item.messageId,
    });
    const dmUrl = buildSellerDmUrl(
      sellerDmHandle,
      item.title,
      getCanonicalUrl(),
      isPriceOnRequest
    );
    openExternal(dmUrl);
  };

  /** Renders raw seller notes with clickable @telegram_handles (100% React-safe, zero innerHTML). */
  const renderInteractiveNotes = (text: string) => {
    const parts = text.split(/(@[a-zA-Z][a-zA-Z0-9_]{3,31})/g);
    return parts.map((part, idx) => {
      if (/^@[a-zA-Z][a-zA-Z0-9_]{3,31}$/.test(part)) {
        const clean = part.slice(1);
        const href = buildSellerDmUrl(
          clean,
          item.title,
          getCanonicalUrl(),
          isPriceOnRequest
        );
        return (
          <a
            key={`${clean}-${idx}`}
            href={href}
            target="_blank"
            rel="noopener noreferrer"
            onClick={(e) => {
              e.preventDefault();
              trackEvent({
                type: "telegram_click",
                channel: item.channel,
                messageId: item.messageId,
              });
              openExternal(href);
            }}
            className="inline-flex items-center gap-0.5 rounded-md bg-accent-soft px-1.5 py-0.5 font-semibold text-accent underline-offset-2 hover:bg-accent hover:text-accent-ink"
          >
            {part}
          </a>
        );
      }
      return <span key={idx}>{part}</span>;
    });
  };

  const jumpToSection = (sec: "top" | "details" | "similar") => {
    setActiveSection(sec);
    if (sec === "top") {
      window.scrollTo({ top: 0, behavior: "smooth" });
      return;
    }
    const target = document.getElementById(
      sec === "details" ? "product-details-section" : "similar-items-section"
    );
    target?.scrollIntoView({ behavior: "smooth", block: "start" });
  };

  const conditionLabel = formatConditionLabel(item.condition);

  const coreDetailEntries: Array<{ label: string; value: string; tabular?: boolean }> = [
    { label: locale === "am" ? "ምድብ" : "Category", value: getCategoryLabel(item.category, locale) },
    ...(item.brand ? [{ label: locale === "am" ? "ብራንድ" : "Brand", value: item.brand }] : []),
    ...(conditionLabel
      ? [{ label: locale === "am" ? "ሁኔታ" : "Condition", value: conditionLabel }]
      : []),
    ...(item.location
      ? [{ label: locale === "am" ? "ቦታ" : "Location", value: item.location }]
      : []),
    ...(item.size ? [{ label: locale === "am" ? "መጠን" : "Size", value: item.size, tabular: true }] : []),
    ...(item.color ? [{ label: locale === "am" ? "ቀለም" : "Color", value: item.color }] : []),
    ...(item.organization ? [{ label: "Organization", value: item.organization }] : []),
    ...(item.employmentType ? [{ label: "Type / mode", value: item.employmentType }] : []),
    ...(item.deadline ? [{ label: "Deadline", value: item.deadline }] : []),
    {
      label: locale === "am" ? "የተለጠፈበት ቀን" : "Posted date",
      value: formatPostDate(item.postedAt),
      tabular: true,
    },
  ];

  // Auto-parse structured Key: Value pairs from Telegram captions (e.g. Make, Model, Year, Mileage, Battery, Bank, Cash)
  const coreKeysLower = new Set(coreDetailEntries.map((e) => e.label.toLowerCase()));
  const coreBrandLower = (item.brand ?? "").trim().toLowerCase();
  const parsedCaptionSpecs = parseCaptionKeyValues(item.rawCaption).filter((kv) => {
    const k = kv.label.toLowerCase();
    if (coreKeysLower.has(k)) return false;
    // Avoid duplicating "Make: BYD" right next to "Brand: BYD"
    if (k === "make" && coreBrandLower && kv.value.trim().toLowerCase() === coreBrandLower) {
      return false;
    }
    return true;
  });
  const detailEntries: Array<{ label: string; value: string; tabular?: boolean }> = [
    ...coreDetailEntries,
    ...parsedCaptionSpecs.map((kv) => ({
      label: kv.label,
      value: kv.value,
      tabular: /\d/.test(kv.value),
    })),
  ];
  const hasRichSpecs = parsedCaptionSpecs.length >= 3;
  const primarySpecs = detailEntries.slice(0, 6);
  const secondarySpecs = detailEntries.slice(6);

  const priceDisplay =
    item.priceETB !== null
      ? formatETB(item.priceETB)
      : postType !== "product"
        ? sectorMeta.emptyPriceLabel
        : formatETB(null);

  return (
    <>
      <AnalyticsBeacon
        type="product_view"
        channel={item.channel}
        messageId={item.messageId}
      />

      <main
        id="main-content"
        className="ios-enter mx-auto max-w-[1680px] px-3 pb-24 pt-3 sm:px-6 sm:pt-6 lg:px-8 lg:pb-12"
      >
        {/* ================= MOBILE AMAZON PRODUCT LAYOUT (< 640px) ================= */}
        <div className="sm:hidden">
          {/* Sticky Section Tabs — appear after scrolling past the photos */}
          {showSectionTabs && (
            <nav
              aria-label="Product sections"
              className="sticky top-[var(--safe-top)] z-20 -mx-3 grid grid-cols-3 border-b border-line bg-surface"
            >
              {(
                [
                  ["top", locale === "am" ? "ላይ" : "Top"],
                  ["details", locale === "am" ? "ዝርዝር" : "Details"],
                  ["similar", locale === "am" ? "ተመሳሳይ" : "Similar"],
                ] as const
              ).map(([sec, label]) => (
                <button
                  key={sec}
                  type="button"
                  onClick={() => jumpToSection(sec)}
                  className={`min-h-11 text-xs transition-colors ${
                    activeSection === sec
                      ? "border-b-4 border-accent font-bold text-accent"
                      : "border-b-4 border-transparent font-medium text-ink-2"
                  }`}
                >
                  {label}
                </button>
              ))}
            </nav>
          )}

          {/* 1. Shop row: "Visit @channel" left, views right */}
          <div className="flex items-center justify-between gap-2 py-1 text-xs">
            <Link
              href={`/s/${encodeURIComponent(item.channel)}`}
              className="inline-flex min-h-9 items-center font-medium text-accent hover:underline"
              translate="no"
            >
              {locale === "am" ? `@${item.channel} ጎብኝ` : `Visit @${item.channel}`}
            </Link>
            {item.viewsRaw && (
              <span className="inline-flex items-center gap-1 text-ink-3 tabular-nums">
                <Eye className="h-3.5 w-3.5" aria-hidden="true" />
                {item.viewsRaw}
              </span>
            )}
          </div>

          {/* 2. Title: text-[15px] text-ink-2, full, not bold */}
          <h1 className="mt-1 text-[15px] font-normal leading-snug text-ink-2">
            {item.title}
          </h1>

          {/* 3. Photos: full width, swipe, dots underneath + 4. Save & Share right of dots */}
          <div className="-mx-3 mt-2">
            <div
              onScroll={(e) => {
                const w = e.currentTarget.clientWidth;
                if (w > 0) {
                  setMobilePhotoIdx(Math.round(e.currentTarget.scrollLeft / w));
                }
              }}
              className="no-scrollbar flex snap-x snap-mandatory overflow-x-auto"
            >
              {item.images.length > 0 ? (
                item.images.map((src, n) => (
                  <button
                    key={src}
                    type="button"
                    onClick={() => {
                      setPhotoIdx(n);
                      setLightboxOpen(true);
                    }}
                    className="relative aspect-[3/4] w-full shrink-0 snap-center bg-surface-2"
                  >
                    {failedImages[n] ? (
                      <span className="flex h-full w-full items-center justify-center text-xs text-ink-3">
                        No photo
                      </span>
                    ) : (
                      <img
                        src={src}
                        alt={`${item.title}, photo ${n + 1}`}
                        referrerPolicy="no-referrer"
                        onError={() =>
                          setFailedImages((prev) => ({ ...prev, [n]: true }))
                        }
                        className="h-full w-full object-cover"
                      />
                    )}
                    {isSold && n === 0 && (
                      <span
                        className="absolute left-3 top-3 rounded bg-ink px-2.5 py-1 text-xs font-semibold text-surface"
                        lang="am"
                      >
                        ተሽጧል
                      </span>
                    )}
                  </button>
                ))
              ) : (
                <div className="flex aspect-[3/4] w-full items-center justify-center bg-surface-2 text-xs text-ink-3">
                  No photo
                </div>
              )}
            </div>

            {/* Dots centered + Save & Share icons on the right */}
            <div
              ref={mobileGallerySentinelRef}
              className="flex items-center justify-between px-3 py-2"
            >
              <div className="w-20" aria-hidden="true" />
              <div className="flex items-center justify-center gap-2" aria-hidden="true">
                {item.images.length > 1 &&
                  item.images.map((src, n) => (
                    <span
                      key={src}
                      className={`h-2 w-2 rounded-full ${
                        n === mobilePhotoIdx ? "bg-ink" : "bg-line-strong"
                      }`}
                    />
                  ))}
              </div>
              <div className="flex items-center justify-end gap-1">
                <button
                  type="button"
                  aria-pressed={saved}
                  onClick={() => toggleSave(item)}
                  aria-label={saved ? t("savedItem") : t("saveItem")}
                  className="inline-flex h-11 w-11 items-center justify-center rounded-full text-ink hover:bg-surface-2"
                >
                  <Bookmark
                    className={`h-5 w-5 ${saved ? "fill-accent text-accent" : "text-ink"}`}
                    aria-hidden="true"
                  />
                </button>
                <button
                  type="button"
                  onClick={() => void handleNativeShare()}
                  aria-label="Share listing"
                  className="inline-flex h-11 w-11 items-center justify-center rounded-full text-ink hover:bg-surface-2"
                >
                  <Share2 className="h-5 w-5 text-ink" aria-hidden="true" />
                </button>
              </div>
            </div>
          </div>

          {/* 5. Price: text-3xl font-medium + 1-tap Ask Price DM button for Price on request */}
          <div className="mt-1 flex flex-wrap items-center gap-2.5">
            <p className="text-3xl font-medium tabular-nums text-ink">
              {priceDisplay}
            </p>
            {isPriceOnRequest && sellerDmHandle && !isSold && (
              <button
                type="button"
                onClick={openSellerDm}
                className="ios-press inline-flex min-h-10 items-center gap-1.5 rounded-full bg-accent px-3.5 text-xs font-semibold text-accent-ink transition-colors hover:bg-accent-hover"
              >
                <Send className="h-3.5 w-3.5" aria-hidden="true" />
                <span>
                  {locale === "am"
                    ? `ዋጋ ጠይቅ · @${sellerDmHandle}`
                    : `DM @${sellerDmHandle}`}
                </span>
              </button>
            )}
            {item.priceDropPercent && item.previousPriceETB ? (
              <>
                <span className="text-sm text-ink-3 line-through tabular-nums">
                  {formatETB(item.previousPriceETB)}
                </span>
                <span className="rounded bg-accent px-2 py-0.5 text-xs font-semibold text-accent-ink tabular-nums">
                  -{item.priceDropPercent}%
                </span>
              </>
            ) : item.dealPercentBelowMedian ? (
              <span className="rounded bg-accent-soft px-2 py-0.5 text-xs font-semibold text-accent tabular-nums">
                -{item.dealPercentBelowMedian}% avg
              </span>
            ) : null}
          </div>

          {/* 6. Size box (only if the listing has a size) */}
          {item.size && (
            <div className="mt-4">
              <p className="mb-1.5 text-xs font-bold text-ink">
                {locale === "am" ? "መጠን" : "Size"}
              </p>
              <span className="inline-flex min-h-16 min-w-20 items-center justify-center rounded-xl border-2 border-accent bg-accent-soft px-4 text-base font-bold tabular-nums text-ink">
                {item.size}
              </span>
            </div>
          )}

          {/* 7. Details: structured Key:Value Specification Box */}
          <section
            id="product-details-section"
            className="mt-6 scroll-mt-16 border-t border-line pt-4"
          >
            <h2 className="text-base font-bold text-ink">
              {locale === "am" ? "ዝርዝር መረጃ" : "Specifications"}
            </h2>
            <dl className="mt-3 grid grid-cols-2 gap-px overflow-hidden rounded-xl border border-line bg-line">
              {primarySpecs.map((row) => (
                <div key={row.label} className="min-w-0 bg-surface px-3 py-2.5">
                  <dt className="text-[11px] font-bold text-ink">{row.label}</dt>
                  <dd
                    className={`mt-0.5 break-words text-xs text-ink-2 ${
                      row.tabular ? "tabular-nums" : ""
                    }`}
                  >
                    {row.value}
                  </dd>
                </div>
              ))}
            </dl>
            {secondarySpecs.length > 0 && (
              <dl className="mt-2 grid grid-cols-3 gap-px overflow-hidden rounded-lg border border-line bg-line">
                {secondarySpecs.map((row) => (
                  <div key={row.label} className="min-w-0 bg-surface-2/60 px-2 py-1.5">
                    <dt className="truncate text-[10px] font-semibold text-ink-3">
                      {row.label}
                    </dt>
                    <dd
                      className={`truncate text-[11px] font-medium text-ink ${
                        row.tabular ? "tabular-nums" : ""
                      }`}
                    >
                      {row.value}
                    </dd>
                  </div>
                ))}
              </dl>
            )}
          </section>

          {/* Compact Seller Panel */}
          <div className="mt-5 flex items-center justify-between gap-3 rounded-xl border border-line bg-surface p-3.5">
            <Link
              href={`/s/${encodeURIComponent(item.channel)}`}
              className="min-w-0 flex-1"
            >
              <p className="truncate text-sm font-bold text-ink" translate="no">
                @{item.channel}
              </p>
              <p className="mt-0.5 text-xs text-ink-2 tabular-nums">
                {typeof shop?.trustScore === "number"
                  ? `Trust ${shop.trustScore}/100 · `
                  : ""}
                {shop ? `${shop.availableCount} ${t("headerAvailable")}` : "Telegram shop"}
              </p>
            </Link>
            <FollowButton channel={item.channel} compact />
          </div>

          {/* 8. Seller notes (collapsed accordion when structured specs already extracted to avoid repetition) */}
          {item.rawCaption && (
            <section className="mt-5">
              {hasRichSpecs ? (
                <details className="overflow-hidden rounded-xl border border-line bg-surface">
                  <summary className="flex min-h-11 cursor-pointer items-center justify-between bg-surface-2 px-3.5 py-2.5 text-xs font-bold text-ink">
                    <span>
                      {locale === "am" ? "ሙሉ የሻጭ ማስታወሻ" : "View full seller notes"}
                    </span>
                    <span className="text-[11px] font-medium text-ink-3">
                      {locale === "am" ? "ክፈት" : "Expand"}
                    </span>
                  </summary>
                  <div className="border-t border-line p-3.5">
                    <p className="whitespace-pre-line break-words text-sm leading-relaxed text-ink-2">
                      {renderInteractiveNotes(item.rawCaption)}
                    </p>
                  </div>
                </details>
              ) : (
                <div className="overflow-hidden rounded-xl border border-line bg-surface">
                  <div className="border-b border-line bg-surface-2 px-3.5 py-2.5">
                    <h2 className="text-xs font-bold text-ink">
                      {locale === "am" ? "የሻጭ ማስታወሻ" : "Seller notes"}
                    </h2>
                  </div>
                  <div className="p-3.5">
                    <p
                      className={`whitespace-pre-line break-words text-sm leading-relaxed text-ink-2 ${
                        descExpanded ? "" : "line-clamp-8"
                      }`}
                    >
                      {renderInteractiveNotes(item.rawCaption)}
                    </p>
                    {item.rawCaption.length > 220 && (
                      <button
                        type="button"
                        onClick={() => setDescExpanded((prev) => !prev)}
                        className="mt-2 inline-flex min-h-11 items-center text-sm font-semibold text-accent hover:underline"
                      >
                        {descExpanded
                          ? locale === "am"
                            ? "ትንሽ አሳይ"
                            : "See less"
                          : locale === "am"
                            ? "ተጨማሪ አሳይ"
                            : "See more"}
                      </button>
                    )}
                  </div>
                </div>
              )}
            </section>
          )}

          {/* Report sold & Copy ref utility row */}
          <div className="mt-4 flex flex-wrap items-center gap-2 border-t border-line pt-4">
            <button
              type="button"
              onClick={() => void handleCopyRef()}
              className="inline-flex min-h-11 items-center gap-1.5 rounded-full border border-line bg-surface-2 px-3.5 text-xs font-medium text-ink-2"
            >
              {refCopied ? (
                <Check className="h-3.5 w-3.5 text-accent" aria-hidden="true" />
              ) : (
                <Copy className="h-3.5 w-3.5" aria-hidden="true" />
              )}
              {refCopied ? t("linkCopied") : t("copyRef")}
            </button>
            <button
              type="button"
              disabled={isSold || isReportingSold}
              onClick={() => void handleReportSold()}
              className="inline-flex min-h-11 items-center gap-1.5 rounded-full border border-line bg-surface-2 px-3.5 text-xs font-medium text-ink-2 disabled:opacity-60"
            >
              {isReportingSold ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
              ) : (
                <Flag className="h-3.5 w-3.5" aria-hidden="true" />
              )}
              {isSold ? t("markedSold") : t("reportSold")}
            </button>
          </div>
        </div>

        {/* ================= DESKTOP / TABLET 3-COLUMN ALIBABA×AMAZON LAYOUT (>= 640px) ================= */}
        <div className="hidden sm:block">
          {/* Breadcrumb */}
          <nav
            aria-label="Breadcrumb"
            className="mb-5 flex flex-wrap items-center gap-2 text-xs text-ink-2"
          >
            <Link
              href="/"
              className="inline-flex items-center gap-1.5 font-semibold text-ink-2 transition-colors hover:text-ink"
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

          <div className="grid grid-cols-1 gap-6 lg:grid-cols-[minmax(0,6.5fr)_minmax(0,4.5fr)_340px] lg:items-start lg:gap-8">
            {/* Col 1: Sticky Vertical Thumbnail Strip + Large Desktop Gallery + Seller Trust Card */}
            <div className="space-y-4 lg:sticky lg:top-24">
              <div className="flex gap-3.5">
                {item.images.length > 1 && (
                  <div className="no-scrollbar flex max-h-[640px] w-20 shrink-0 flex-col gap-2.5 overflow-y-auto">
                    {item.images.map((img, idx) => (
                      <button
                        key={img}
                        type="button"
                        onClick={() => scrollToPhoto(idx)}
                        aria-label={`View photo ${idx + 1}`}
                        aria-pressed={idx === photoIdx}
                        className={`h-20 w-20 shrink-0 overflow-hidden rounded-xl border-2 transition-opacity ${
                          idx === photoIdx
                            ? "border-accent opacity-100"
                            : "border-line opacity-65 hover:opacity-100"
                        }`}
                      >
                        <img
                          src={img}
                          alt=""
                          width={80}
                          height={80}
                          referrerPolicy="no-referrer"
                          className="h-full w-full object-cover"
                        />
                      </button>
                    ))}
                  </div>
                )}

                <div className="relative min-w-0 flex-1 overflow-hidden rounded-2xl border border-line bg-surface-2">
                  <div
                    ref={trackRef}
                    onScroll={handleGalleryScroll}
                    className="no-scrollbar flex snap-x snap-mandatory overflow-x-auto"
                  >
                    {item.images.length > 0 ? (
                      item.images.map((img, idx) => (
                        <div
                          key={img}
                          className="flex aspect-square w-full shrink-0 snap-center items-center justify-center bg-surface-2"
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
                                height={800}
                                referrerPolicy="no-referrer"
                                onError={() =>
                                  setFailedImages((prev) => ({ ...prev, [idx]: true }))
                                }
                                style={
                                  hoverZoom.active && idx === photoIdx
                                    ? { transformOrigin: `${hoverZoom.x}% ${hoverZoom.y}%` }
                                    : undefined
                                }
                                className={`h-full w-full object-cover transition-transform duration-150 ${
                                  hoverZoom.active && idx === photoIdx
                                    ? "scale-[2.15]"
                                    : "scale-100"
                                }`}
                              />
                              <span className="pointer-events-none absolute bottom-3 left-3 inline-flex items-center gap-1 rounded-full bg-ink/75 px-2.5 py-1 text-[11px] font-semibold text-surface backdrop-blur-sm">
                                <ZoomIn className="h-3.5 w-3.5" aria-hidden="true" />
                                Hover or click to zoom
                              </span>
                            </div>
                          )}
                        </div>
                      ))
                    ) : (
                      <div className="flex aspect-square w-full flex-col items-center justify-center gap-2 text-ink-3">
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
                        className="absolute left-3 top-1/2 inline-flex h-10 w-10 -translate-y-1/2 items-center justify-center rounded-full border border-line bg-surface/90 text-ink shadow-card hover:bg-surface"
                      >
                        <ChevronLeft className="h-5 w-5" aria-hidden="true" />
                      </button>
                      <button
                        type="button"
                        onClick={() => handleStep(1)}
                        aria-label="Next photo"
                        className="absolute right-3 top-1/2 inline-flex h-10 w-10 -translate-y-1/2 items-center justify-center rounded-full border border-line bg-surface/90 text-ink shadow-card hover:bg-surface"
                      >
                        <ChevronRight className="h-5 w-5" aria-hidden="true" />
                      </button>
                    </>
                  )}
                </div>
              </div>

              {/* Alibaba-Style Merchant Summary Card under Gallery */}
              <div className="panel flex items-center justify-between gap-3">
                <Link
                  href={`/s/${encodeURIComponent(item.channel)}`}
                  className="group flex min-w-0 flex-1 items-center gap-3"
                >
                  <div className="h-12 w-12 shrink-0 overflow-hidden rounded-full border border-line bg-surface-2">
                    {shop?.previewImage ? (
                      <img
                        src={shop.previewImage}
                        alt={shop.name}
                        width={48}
                        height={48}
                        referrerPolicy="no-referrer"
                        className="h-full w-full object-cover"
                      />
                    ) : (
                      <div className="flex h-full w-full items-center justify-center text-xs font-bold uppercase text-accent">
                        {item.channel.slice(0, 2)}
                      </div>
                    )}
                  </div>
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <span
                        className="truncate text-sm font-bold text-ink group-hover:text-accent"
                        translate="no"
                      >
                        @{item.channel}
                      </span>
                      {typeof shop?.trustScore === "number" && (
                        <span className="inline-flex items-center gap-0.5 rounded-full bg-accent-soft px-2 py-0.5 text-[11px] font-semibold text-accent tabular-nums">
                          <ShieldCheck className="h-3 w-3" aria-hidden="true" />
                          {shop.trustScore}/100
                        </span>
                      )}
                    </div>
                    <p className="mt-0.5 text-xs text-ink-2 tabular-nums">
                      {shop ? `${shop.availableCount} ${t("headerAvailable")}` : "Telegram shop"}
                      {recencyLabel ? ` · ${recencyLabel}` : ""}
                    </p>
                  </div>
                </Link>
                <FollowButton channel={item.channel} compact />
              </div>
            </div>

            {/* Col 2: Center Details, Attributes Grid & Caption */}
            <div className="space-y-5">
              <div>
                <div className="flex flex-wrap items-center gap-2">
                  {isSold ? (
                    <span className="rounded bg-ink px-2.5 py-0.5 text-xs font-semibold text-surface" lang="am">
                      ተሽጧል
                    </span>
                  ) : (
                    <span className="rounded-full bg-accent-soft px-2.5 py-0.5 text-xs font-semibold text-accent">
                      {t("available")}
                    </span>
                  )}
                  <span className="rounded-full bg-surface-2 px-2.5 py-0.5 text-xs font-medium text-ink-2">
                    {getSectorLabel(postType, locale)}
                  </span>
                  {item.viewsRaw && (
                    <span className="inline-flex items-center gap-1 text-xs text-ink-3 tabular-nums">
                      <Eye className="h-3.5 w-3.5" aria-hidden="true" />
                      {item.viewsRaw}
                    </span>
                  )}
                </div>

                <h1 className="mt-2.5 text-xl font-bold leading-snug text-ink lg:text-2xl">
                  {item.title}
                </h1>

                <div className="mt-3 flex flex-wrap items-center gap-3">
                  <p className="text-3xl font-bold tabular-nums text-ink">
                    {priceDisplay}
                  </p>
                  {isPriceOnRequest && sellerDmHandle && !isSold && (
                    <button
                      type="button"
                      onClick={openSellerDm}
                      className="ios-press inline-flex min-h-10 items-center gap-1.5 rounded-full bg-accent px-4 text-xs font-semibold text-accent-ink transition-colors hover:bg-accent-hover"
                    >
                      <Send className="h-3.5 w-3.5" aria-hidden="true" />
                      <span>
                        {locale === "am"
                          ? `ዋጋ ጠይቅ · DM @${sellerDmHandle}`
                          : `Ask Price · DM @${sellerDmHandle}`}
                      </span>
                    </button>
                  )}
                  {item.priceDropPercent && item.previousPriceETB ? (
                    <>
                      <span className="text-sm text-ink-3 line-through tabular-nums">
                        {formatETB(item.previousPriceETB)}
                      </span>
                      <span className="rounded bg-accent px-2 py-0.5 text-xs font-bold text-accent-ink tabular-nums">
                        -{item.priceDropPercent}%
                      </span>
                    </>
                  ) : item.dealPercentBelowMedian ? (
                    <span className="rounded bg-accent-soft px-2 py-0.5 text-xs font-bold text-accent tabular-nums">
                      {item.dealPercentBelowMedian}% below Addis avg
                    </span>
                  ) : null}
                </div>
              </div>

              {item.size && (
                <div>
                  <p className="mb-1.5 text-xs font-bold text-ink">Size</p>
                  <span className="inline-flex min-h-12 min-w-16 items-center justify-center rounded-xl border-2 border-accent bg-accent-soft px-4 text-sm font-bold tabular-nums text-ink">
                    {item.size}
                  </span>
                </div>
              )}

              {/* Alibaba Key Attributes: 6 major specs + compact 3-col micro-grid for extra specs */}
              <div>
                <h2 className="mb-2 text-sm font-bold text-ink">
                  {t("specsTitle")}
                </h2>
                <dl className="grid grid-cols-2 gap-px overflow-hidden rounded-xl border border-line bg-line">
                  {primarySpecs.map((row) => (
                    <div key={row.label} className="bg-surface px-3.5 py-2.5">
                      <dt className="text-[11px] font-medium text-ink-3">
                        {row.label}
                      </dt>
                      <dd
                        className={`mt-0.5 truncate text-xs font-semibold text-ink ${
                          row.tabular ? "tabular-nums" : ""
                        }`}
                      >
                        {row.value}
                      </dd>
                    </div>
                  ))}
                </dl>
                {secondarySpecs.length > 0 && (
                  <dl className="mt-2 grid grid-cols-3 gap-px overflow-hidden rounded-lg border border-line bg-line">
                    {secondarySpecs.map((row) => (
                      <div key={row.label} className="min-w-0 bg-surface-2/60 px-2.5 py-1.5">
                        <dt className="truncate text-[10px] font-medium text-ink-3">
                          {row.label}
                        </dt>
                        <dd
                          title={row.value}
                          className={`truncate text-[11px] font-semibold text-ink ${
                            row.tabular ? "tabular-nums" : ""
                          }`}
                        >
                          {row.value}
                        </dd>
                      </div>
                    ))}
                  </dl>
                )}
              </div>

              {/* Seller Notes on Desktop (always neatly clamped so long captions never dwarf the product photo!) */}
              {item.rawCaption && (
                hasRichSpecs ? (
                  <details className="overflow-hidden rounded-xl border border-line bg-surface">
                    <summary className="flex cursor-pointer items-center justify-between bg-surface-2 px-4 py-3 text-xs font-bold text-ink">
                      <span>
                        {locale === "am" ? "ሙሉ የሻጭ ማስታወሻ" : "View full seller notes"}
                      </span>
                      <span className="text-[11px] font-medium text-ink-3">
                        {locale === "am" ? "ክፈት" : "Expand"}
                      </span>
                    </summary>
                    <div className="border-t border-line p-4">
                      <p className="whitespace-pre-line break-words text-xs leading-relaxed text-ink-2">
                        {renderInteractiveNotes(item.rawCaption)}
                      </p>
                    </div>
                  </details>
                ) : (
                  <div className="overflow-hidden rounded-xl border border-line bg-surface">
                    <div className="flex items-center justify-between border-b border-line bg-surface-2 px-4 py-2.5">
                      <h2 className="text-xs font-bold text-ink">
                        {locale === "am" ? "የሻጭ ማስታወሻ" : "Seller notes"}
                      </h2>
                      {sellerDmHandle && (
                        <button
                          type="button"
                          onClick={openSellerDm}
                          className="inline-flex items-center gap-1 rounded-full bg-accent px-2.5 py-1 text-[11px] font-semibold text-accent-ink transition-colors hover:bg-accent-hover"
                        >
                          <Send className="h-3 w-3" aria-hidden="true" />
                          <span>DM @{sellerDmHandle}</span>
                        </button>
                      )}
                    </div>
                    <div className="relative p-4">
                      <p
                        className={`whitespace-pre-line break-words text-xs leading-relaxed text-ink-2 ${
                          !desktopNotesExpanded && isLongCaption ? "line-clamp-7" : ""
                        }`}
                      >
                        {renderInteractiveNotes(item.rawCaption)}
                      </p>
                      {isLongCaption && (
                        <button
                          type="button"
                          onClick={() => setDesktopNotesExpanded((prev) => !prev)}
                          className="mt-2.5 inline-flex min-h-9 items-center gap-1 rounded-full border border-line bg-surface-2 px-3.5 text-xs font-semibold text-ink transition-colors hover:border-line-strong hover:text-accent"
                        >
                          {desktopNotesExpanded
                            ? locale === "am"
                              ? "ትንሽ አሳይ"
                              : "Show less"
                            : locale === "am"
                              ? "ሙሉ ማስታወሻ አሳይ"
                              : "Show full seller notes"}
                        </button>
                      )}
                    </div>
                  </div>
                )
              )}
            </div>

            {/* Col 3: Sticky Alibaba×Amazon Right Action Buy Box */}
            <aside className="panel space-y-4 lg:sticky lg:top-24">
              <div className="space-y-2 border-b border-line pb-3.5 text-xs text-ink-2">
                <p className="text-sm font-bold text-ink tabular-nums">
                  {priceDisplay}
                </p>
                {item.location && (
                  <p className="inline-flex items-center gap-1.5">
                    <MapPin className="h-3.5 w-3.5 text-accent" aria-hidden="true" />
                    <span>Pickup / delivery around {item.location}</span>
                  </p>
                )}
                <p className="inline-flex items-center gap-1.5">
                  <ShieldCheck className="h-3.5 w-3.5 text-accent" aria-hidden="true" />
                  <span>Direct deal on Telegram — zero commission</span>
                </p>
              </div>

              <div className="space-y-2.5">
                {sellerDmHandle && !isSold && (
                  <button
                    type="button"
                    onClick={openSellerDm}
                    className="btn-primary w-full"
                  >
                    <Send className="h-4 w-4" aria-hidden="true" />
                    {isPriceOnRequest
                      ? locale === "am"
                        ? `ዋጋ ጠይቅ · DM @${sellerDmHandle}`
                        : `Ask Price · DM @${sellerDmHandle}`
                      : `DM @${sellerDmHandle}`}
                  </button>
                )}

                <a
                  href={item.postUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  onClick={(e) => {
                    e.preventDefault();
                    openTelegramPost();
                  }}
                  className={sellerDmHandle && !isSold ? "btn-outline w-full" : "btn-primary w-full"}
                >
                  {postType === "product" ? t("openOnTelegram") : sectorMeta.ctaLabel}
                  <ExternalLink className="h-4 w-4" aria-hidden="true" />
                </a>

                <button
                  type="button"
                  disabled={!canMakeOffer}
                  onClick={() => setOfferModalOpen(true)}
                  className="btn-outline w-full disabled:cursor-not-allowed disabled:opacity-45"
                >
                  <Handshake className="h-4 w-4" aria-hidden="true" />
                  {locale === "am" ? "ዋጋ ድርድር" : "Make Offer"}
                </button>

                {item.applyUrl && (
                  <a
                    href={item.applyUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="btn-outline w-full"
                  >
                    Direct link
                    <ArrowUpRight className="h-4 w-4" aria-hidden="true" />
                  </a>
                )}
              </div>

              <div className="flex flex-wrap items-center gap-1.5 border-t border-line pt-3.5">
                <button
                  type="button"
                  aria-pressed={saved}
                  onClick={() => toggleSave(item)}
                  className={`inline-flex min-h-10 flex-1 items-center justify-center gap-1.5 rounded-full border px-3 text-xs font-semibold transition-colors ${
                    saved
                      ? "border-accent bg-accent-soft text-accent"
                      : "border-line bg-surface-2 text-ink hover:border-line-strong"
                  }`}
                >
                  <Bookmark
                    className={`h-3.5 w-3.5 ${saved ? "fill-accent" : ""}`}
                    aria-hidden="true"
                  />
                  {saved ? t("savedItem") : t("saveItem")}
                </button>
                <button
                  type="button"
                  aria-pressed={comparing}
                  onClick={() => toggleCompare(item)}
                  aria-label={comparing ? "Remove from comparison" : "Add to comparison"}
                  className={`inline-flex min-h-10 items-center justify-center gap-1.5 rounded-full border px-3 text-xs font-semibold transition-colors ${
                    comparing
                      ? "border-accent bg-accent text-accent-ink"
                      : "border-line bg-surface-2 text-ink hover:border-line-strong"
                  }`}
                >
                  <Scale className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>{comparing ? "Added" : "Compare"}</span>
                </button>
                <button
                  type="button"
                  onClick={handleShareTelegram}
                  aria-label={t("shareTelegram")}
                  className="inline-flex h-10 w-10 items-center justify-center rounded-full border border-line bg-surface-2 text-ink hover:border-line-strong hover:text-accent"
                >
                  <Send className="h-4 w-4" aria-hidden="true" />
                </button>
                <button
                  type="button"
                  onClick={handleShareWhatsApp}
                  aria-label={t("shareWhatsApp")}
                  className="inline-flex h-10 w-10 items-center justify-center rounded-full border border-line bg-surface-2 text-ink hover:border-line-strong hover:text-accent"
                >
                  <MessageCircle className="h-4 w-4" aria-hidden="true" />
                </button>
                <button
                  type="button"
                  onClick={() => void handleCopyLink()}
                  aria-label={t("copyLink")}
                  className="inline-flex h-10 w-10 items-center justify-center rounded-full border border-line bg-surface-2 text-ink hover:border-line-strong"
                >
                  {linkCopied ? (
                    <Check className="h-4 w-4 text-accent" aria-hidden="true" />
                  ) : (
                    <Copy className="h-4 w-4" aria-hidden="true" />
                  )}
                </button>
              </div>

              <div className="flex items-center justify-between gap-2 border-t border-line pt-3 text-[11px] text-ink-3">
                <button
                  type="button"
                  onClick={() => void handleCopyRef()}
                  className="hover:text-ink hover:underline"
                >
                  {refCopied ? t("linkCopied") : `Ref #${item.messageId}`}
                </button>
                <div className="flex items-center gap-3">
                  <button
                    type="button"
                    disabled={isSold || isReportingSold}
                    onClick={() => void handleReportSold()}
                    className="inline-flex items-center gap-1 hover:text-danger disabled:opacity-50"
                  >
                    <Flag className="h-3 w-3" aria-hidden="true" />
                    {isSold ? t("markedSold") : t("reportSold")}
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setScamError(null);
                      setScamModalOpen(true);
                    }}
                    className="inline-flex items-center gap-1 hover:text-danger"
                  >
                    <ShieldAlert className="h-3 w-3" aria-hidden="true" />
                    {scamSubmitted ? "Reported" : "Report scam"}
                  </button>
                </div>
              </div>

              {(item.priceETB ?? 0) >= 5000 && (
                <div className="rounded-xl border border-line bg-surface-2/70 p-3 text-[11px] leading-relaxed text-ink-2">
                  <p className="inline-flex items-center gap-1 font-semibold text-ink">
                    <ShieldCheck className="h-3.5 w-3.5 text-accent" aria-hidden="true" />
                    {locale === "am" ? "ደህንነቱ የተጠበቀ ግዢ" : "Safe buying in Ethiopia"}
                  </p>
                  <p className="mt-1">
                    {locale === "am"
                      ? "በሕዝብ ቦታ ተገናኝተው እቃውን ሳያዩ በቴሌብር ወይም ባንክ ቅድሚያ ክፍያ አይላኩ።"
                      : "Meet in a public place and inspect the item in person before paying via Telebirr or bank transfer. Never pay advance booking fees to unverified sellers."}
                  </p>
                </div>
              )}
            </aside>
          </div>
        </div>

        {/* 9. Similar Products: same 2-column Amazon mobile cards, 3/4/5-column desktop */}
        {similarItems.length > 0 && (
          <section
            id="similar-items-section"
            aria-labelledby="similar-items-heading"
            className="mt-8 scroll-mt-16 border-t border-line pt-6 sm:mt-12"
          >
            <div className="mb-4 flex items-center justify-between gap-2">
              <h2 id="similar-items-heading" className="section-title">
                {t("similarItemsTitle")}
              </h2>
              <Link
                href={`/?category=${encodeURIComponent(item.category)}`}
                className="inline-flex min-h-11 items-center gap-1 text-xs font-semibold text-accent hover:underline"
              >
                {getCategoryLabel(item.category, locale)}
                <ArrowUpRight className="h-3.5 w-3.5" aria-hidden="true" />
              </Link>
            </div>

            <div className="grid grid-cols-2 gap-x-2.5 gap-y-4 sm:grid-cols-2 sm:gap-4 lg:grid-cols-3 xl:grid-cols-4 2xl:grid-cols-5">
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

      {/* Mobile / Tablet Fixed Bottom Bar: Make offer + Open in Telegram (the only 2 large buttons) */}
      <div className="fixed inset-x-0 bottom-0 z-30 flex gap-2 border-t border-line bg-surface p-3 pb-[calc(0.75rem+var(--safe-bottom))] lg:hidden">
        <button
          type="button"
          disabled={!canMakeOffer}
          onClick={() => setOfferModalOpen(true)}
          className="btn-outline flex-1 disabled:cursor-not-allowed disabled:opacity-45"
        >
          {locale === "am" ? "ዋጋ ድርድር" : "Make offer"}
        </button>

        {isPriceOnRequest && sellerDmHandle && !isSold ? (
          <button
            type="button"
            onClick={openSellerDm}
            className="btn-primary flex-1"
          >
            <Send className="h-4 w-4" aria-hidden="true" />
            <span className="truncate">DM @{sellerDmHandle}</span>
          </button>
        ) : (
          <a
            href={item.postUrl}
            target="_blank"
            rel="noopener noreferrer"
            onClick={(e) => {
              e.preventDefault();
              openTelegramPost();
            }}
            className="btn-primary flex-1"
          >
            {postType === "product" ? t("openOnTelegram") : sectorMeta.ctaLabel}
          </a>
        )}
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

      <Dialog
        open={scamModalOpen}
        onClose={() => setScamModalOpen(false)}
        labelledBy="report-scam-title"
        size="sm"
      >
        <div className="p-5 pb-[calc(1.25rem+var(--safe-bottom))] sm:p-6">
          <div className="flex items-start justify-between gap-3">
            <div>
              <p className="text-xs font-semibold text-danger">Buyer Safety</p>
              <h2
                id="report-scam-title"
                className="mt-0.5 font-display text-lg font-bold text-ink"
              >
                Report suspicious listing
              </h2>
            </div>
            <button
              type="button"
              onClick={() => setScamModalOpen(false)}
              aria-label="Close report dialog"
              className="flex h-10 w-10 items-center justify-center rounded-full border border-line text-ink-2 hover:text-ink"
            >
              <X className="h-4 w-4" aria-hidden="true" />
            </button>
          </div>

          {scamSubmitted ? (
            <div className="mt-4 rounded-2xl border border-accent/30 bg-accent-soft/60 p-4 text-xs text-ink">
              <p className="font-semibold text-accent">Thank you — report recorded.</p>
              <p className="mt-1 text-ink-2">
                Listings with multiple independent reports are automatically flagged for
                HuluTera moderation review.
              </p>
            </div>
          ) : (
            <form
              onSubmit={async (e) => {
                e.preventDefault();
                if (scamBusy) return;
                setScamBusy(true);
                setScamError(null);
                try {
                  const res = await fetch("/api/products/report-scam", {
                    method: "POST",
                    headers: { "Content-Type": "application/json" },
                    body: JSON.stringify({
                      channel: item.channel,
                      messageId: item.messageId,
                      reason: scamReason,
                      note: scamNote.trim() || undefined,
                    }),
                  });
                  const data = (await res.json()) as { error?: string };
                  if (!res.ok) {
                    setScamError(data.error ?? "Could not submit report.");
                    return;
                  }
                  setScamSubmitted(true);
                  setScamNote("");
                } catch {
                  setScamError("Network error submitting report.");
                } finally {
                  setScamBusy(false);
                }
              }}
              className="mt-4 space-y-3.5"
            >
              <div>
                <label
                  htmlFor="scam-reason"
                  className="block text-xs font-semibold text-ink"
                >
                  What is the issue?
                </label>
                <select
                  id="scam-reason"
                  value={scamReason}
                  onChange={(e) => setScamReason(e.target.value)}
                  className="mt-1.5 min-h-11 w-full rounded-xl border border-line bg-surface-2 px-3 text-sm text-ink focus:border-accent focus:bg-surface focus:outline-none"
                >
                  <option value="scam_deposit">Asked for advance deposit / suspected scam</option>
                  <option value="fake_price">Fake or misleading ETB price</option>
                  <option value="wrong_info">Wrong photos or item details</option>
                  <option value="duplicate">Duplicate / spam post</option>
                </select>
              </div>

              <div>
                <label
                  htmlFor="scam-note"
                  className="block text-xs font-semibold text-ink"
                >
                  Optional details
                </label>
                <textarea
                  id="scam-note"
                  rows={2}
                  maxLength={280}
                  value={scamNote}
                  onChange={(e) => setScamNote(e.target.value)}
                  placeholder="Share brief context to help protect other buyers…"
                  className="mt-1.5 w-full rounded-xl border border-line bg-surface-2 px-3 py-2 text-sm text-ink placeholder:text-ink-3 focus:border-accent focus:bg-surface focus:outline-none"
                />
              </div>

              {scamError && (
                <p role="alert" className="text-xs font-semibold text-danger">
                  {scamError}
                </p>
              )}

              <button
                type="submit"
                disabled={scamBusy}
                className="inline-flex min-h-11 w-full items-center justify-center gap-2 rounded-full bg-danger px-4 text-sm font-semibold text-surface transition-opacity hover:opacity-90 disabled:opacity-60"
              >
                {scamBusy && <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />}
                Submit safety report
              </button>
            </form>
          )}
        </div>
      </Dialog>
    </>
  );
}
