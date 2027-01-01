"use client";

import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import {
  BarChart3,
  Check,
  Edit3,
  ExternalLink,
  Eye,
  EyeOff,
  Handshake,
  Loader2,
  LogOut,
  Megaphone,
  Package,
  Pin,
  Plus,
  RefreshCw,
  Send,
  ShieldCheck,
  Sparkles,
  Store,
  Tag,
  TrendingUp,
  X,
  Zap,
} from "lucide-react";
import { CATEGORY_META, formatETB } from "./categories";
import { MerchantBioShareKit } from "./MerchantBioShareKit";
import {
  MerchantAnalyticsTab,
  MerchantBoostTab,
  MerchantInboxTab,
  type MerchantBoostRow,
  type MerchantDailyPoint,
  type MerchantOfferRow,
  type MerchantTopProductRow,
} from "./MerchantProTabs";
import { SECTOR_META, SECTOR_ORDER } from "./sectors";
import type { Category, Condition, PostType } from "@/lib/listings";

interface MerchantShop {
  channel: string;
  name: string;
  bio: string;
  phone: string;
  location: string;
  deliveryNote: string;
  announcement: string;
  businessHours: string;
  claimed: boolean;
  featured: boolean;
  featuredUntil?: string | null;
  botConnected: boolean;
  isActive: boolean;
  lastSyncedAt: string | null;
}

interface MerchantProduct {
  messageId: number;
  postUrl: string;
  title: string;
  rawCaption: string;
  postType: string;
  category: string;
  size: string | null;
  brand: string | null;
  location: string | null;
  priceETB: number | null;
  status: "available" | "sold";
  pinned: boolean;
  archived: boolean;
  source: string;
  image: string | null;
  postedAt: string | null;
  viewsRaw: string | null;
  soldReports: number;
}

interface MerchantOverview {
  channel: string;
  shop: MerchantShop;
  products: MerchantProduct[];
  offers?: MerchantOfferRow[];
  boostRequests?: MerchantBoostRow[];
  insights: {
    last7Days: {
      shopViews: number;
      productViews: number;
      telegramClicks: number;
      ctrPercent: number;
    };
    last30Days: {
      shopViews: number;
      productViews: number;
      telegramClicks: number;
      ctrPercent: number;
    };
    dailySeries?: MerchantDailyPoint[];
    topProducts?: MerchantTopProductRow[];
  };
}

interface MerchantPortalClientProps {
  initialChannel: string | null;
  authError: string | null;
  botUsername: string | null;
}

type ActiveTab = "inventory" | "inbox" | "publish" | "analytics" | "boost" | "branding";
type InventoryFilter = "all" | "available" | "sold" | "hidden";

const CATEGORY_LIST = Object.keys(CATEGORY_META) as Category[];

export function MerchantPortalClient({
  initialChannel,
  authError,
  botUsername,
}: MerchantPortalClientProps) {
  const [channel, setChannel] = useState<string | null>(initialChannel);
  const [overview, setOverview] = useState<MerchantOverview | null>(null);
  const [loading, setLoading] = useState(Boolean(initialChannel));
  const [loadError, setLoadError] = useState<string | null>(null);
  const [activeTab, setActiveTab] = useState<ActiveTab>("inventory");

  // Inventory filter & inline editor
  const [invSearch, setInvSearch] = useState("");
  const [invFilter, setInvFilter] = useState<InventoryFilter>("all");
  const [mutatingId, setMutatingId] = useState<number | null>(null);
  const [editingId, setEditingId] = useState<number | null>(null);
  const [editTitle, setEditTitle] = useState("");
  const [editPrice, setEditPrice] = useState("");
  const [editSize, setEditSize] = useState("");
  const [editLocation, setEditLocation] = useState("");
  const [invToast, setInvToast] = useState<string | null>(null);

  // Storefront branding form
  const [brandName, setBrandName] = useState("");
  const [brandBio, setBrandBio] = useState("");
  const [brandPhone, setBrandPhone] = useState("");
  const [brandLocation, setBrandLocation] = useState("");
  const [brandDelivery, setBrandDelivery] = useState("");
  const [brandAnnouncement, setBrandAnnouncement] = useState("");
  const [brandHours, setBrandHours] = useState("");
  const [brandBusy, setBrandBusy] = useState(false);
  const [brandMessage, setBrandMessage] = useState<string | null>(null);

  // Direct listing publisher form
  const [pubSector, setPubSector] = useState<PostType>("product");
  const [pubCategory, setPubCategory] = useState<Category>("fashion");
  const [pubTitle, setPubTitle] = useState("");
  const [pubPrice, setPubPrice] = useState("");
  const [pubSize, setPubSize] = useState("");
  const [pubBrand, setPubBrand] = useState("");
  const [pubCondition, setPubCondition] = useState<Condition>("new");
  const [pubLocation, setPubLocation] = useState("");
  const [pubPhone, setPubPhone] = useState("");
  const [pubImageUrl, setPubImageUrl] = useState("");
  const [pubDescription, setPubDescription] = useState("");
  const [pubOrg, setPubOrg] = useState("");
  const [pubDeadline, setPubDeadline] = useState("");
  const [pubMode, setPubMode] = useState("");
  const [pubApplyUrl, setPubApplyUrl] = useState("");
  const [pubPinned, setPubPinned] = useState(false);
  const [pubCrossPost, setPubCrossPost] = useState(false);
  const [pubBusy, setPubBusy] = useState(false);
  const [pubMessage, setPubMessage] = useState<string | null>(null);
  const [pubError, setPubError] = useState<string | null>(null);

  const fetchOverview = useCallback(async () => {
    setLoading(true);
    setLoadError(null);
    try {
      const res = await fetch("/api/merchant/overview", { cache: "no-store" });
      if (res.status === 401) {
        setChannel(null);
        setOverview(null);
        return;
      }
      if (!res.ok) {
        const data = (await res.json().catch(() => ({}))) as { error?: string };
        throw new Error(data.error ?? `HTTP ${res.status}`);
      }
      const data = (await res.json()) as MerchantOverview;
      setOverview(data);
      setBrandName(data.shop.name);
      setBrandBio(data.shop.bio);
      setBrandPhone(data.shop.phone);
      setBrandLocation(data.shop.location);
      setBrandDelivery(data.shop.deliveryNote);
      setBrandAnnouncement(data.shop.announcement);
      setBrandHours(data.shop.businessHours);
      if (data.shop.location && !pubLocation) setPubLocation(data.shop.location);
      if (data.shop.phone && !pubPhone) setPubPhone(data.shop.phone);
    } catch (err) {
      setLoadError(err instanceof Error ? err.message : "Failed to load merchant portal");
    } finally {
      setLoading(false);
    }
  }, [pubLocation, pubPhone]);

  useEffect(() => {
    if (channel) {
      void fetchOverview();
    }
  }, [channel, fetchOverview]);

  const handleLogout = async () => {
    await fetch("/api/merchant/auth", { method: "DELETE" });
    setChannel(null);
    setOverview(null);
  };

  const patchProduct = async (
    messageId: number,
    payload: Record<string, unknown>,
    successMsg?: string
  ) => {
    setMutatingId(messageId);
    setInvToast(null);
    try {
      const res = await fetch(`/api/merchant/products/${messageId}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      if (!res.ok) {
        const data = (await res.json().catch(() => ({}))) as { error?: string };
        setInvToast(data.error ?? "Update failed.");
        return false;
      }
      if (successMsg) setInvToast(successMsg);
      await fetchOverview();
      return true;
    } finally {
      setMutatingId(null);
    }
  };

  const openInlineEditor = (item: MerchantProduct) => {
    setEditingId(item.messageId);
    setEditTitle(item.title);
    setEditPrice(item.priceETB !== null ? String(item.priceETB) : "");
    setEditSize(item.size ?? "");
    setEditLocation(item.location ?? "");
  };

  const saveInlineEditor = async (item: MerchantProduct) => {
    const ok = await patchProduct(
      item.messageId,
      {
        title: editTitle.trim(),
        priceETB: editPrice.trim() === "" ? null : Number(editPrice),
        size: editSize.trim() || null,
        location: editLocation.trim() || null,
      },
      `Updated "${editTitle.trim()}". Storefront refreshed.`
    );
    if (ok) {
      setEditingId(null);
    }
  };

  const handleSaveBranding = async (e: React.FormEvent) => {
    e.preventDefault();
    setBrandBusy(true);
    setBrandMessage(null);
    try {
      const res = await fetch("/api/merchant/storefront", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name: brandName,
          bio: brandBio,
          phone: brandPhone,
          location: brandLocation,
          deliveryNote: brandDelivery,
          announcement: brandAnnouncement,
          businessHours: brandHours,
        }),
      });
      const data = (await res.json().catch(() => ({}))) as { error?: string };
      if (!res.ok) {
        setBrandMessage(data.error ?? "Could not save storefront branding.");
        return;
      }
      setBrandMessage("Storefront branding saved and live on your public page.");
      await fetchOverview();
    } finally {
      setBrandBusy(false);
    }
  };

  const handlePublish = async (e: React.FormEvent) => {
    e.preventDefault();
    setPubBusy(true);
    setPubMessage(null);
    setPubError(null);
    try {
      const res = await fetch("/api/merchant/products", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          postType: pubSector,
          category: pubCategory,
          title: pubTitle,
          priceETB: pubPrice.trim() === "" ? null : Number(pubPrice),
          size: pubSize || null,
          brand: pubBrand || null,
          condition: pubCondition,
          location: pubLocation || null,
          phone: pubPhone || null,
          imageUrl: pubImageUrl || null,
          description: pubDescription || null,
          organization: pubOrg || null,
          deadline: pubDeadline || null,
          employmentType: pubMode || null,
          applyUrl: pubApplyUrl || null,
          pinned: pubPinned,
          crossPostToTelegram: pubCrossPost,
        }),
      });
      const data = (await res.json().catch(() => ({}))) as {
        error?: string;
        messageId?: number;
        crossPosted?: boolean;
      };
      if (!res.ok) {
        setPubError(data.error ?? "Could not publish listing.");
        return;
      }
      setPubTitle("");
      setPubPrice("");
      setPubSize("");
      setPubBrand("");
      setPubImageUrl("");
      setPubDescription("");
      setPubOrg("");
      setPubDeadline("");
      setPubMode("");
      setPubApplyUrl("");
      setPubPinned(false);
      setPubMessage(
        data.crossPosted
          ? "Published live to your storefront and cross-posted to your Telegram channel!"
          : "Published live to your storefront and HuluTera search!"
      );
      await fetchOverview();
    } finally {
      setPubBusy(false);
    }
  };

  if (!channel) {
    return (
      <main id="main-content" className="mx-auto max-w-2xl px-4 py-12 sm:py-16">
        <div className="rounded-3xl border border-line bg-surface p-6 sm:p-8">
          <div className="inline-flex h-12 w-12 items-center justify-center rounded-2xl bg-accent-soft text-accent">
            <Store className="h-6 w-6" aria-hidden="true" />
          </div>

          <p className="mt-4 text-xs font-semibold uppercase tracking-wide text-accent">
            Merchant OS · የነጋዴ ፖርታል
          </p>
          <h1 className="mt-1 font-display text-2xl font-semibold tracking-tight text-ink sm:text-3xl">
            Manage your HuluTera storefront
          </h1>
          <p className="mt-2 text-sm leading-relaxed text-ink-2">
            Edit prices in seconds (triggering automatic Price Drop badges), mark sold
            items, pin hero products, publish directly to the web, and customize your
            storefront announcement &amp; delivery info.
          </p>

          {authError === "expired" && (
            <div
              role="alert"
              className="mt-5 rounded-2xl border border-danger/30 bg-danger-soft px-4 py-3 text-xs font-medium text-danger"
            >
              That magic login link has expired or is invalid. Request a fresh 15-minute
              login link below.
            </div>
          )}
          {authError === "config" && (
            <div
              role="alert"
              className="mt-5 rounded-2xl border border-danger/30 bg-danger-soft px-4 py-3 text-xs font-medium text-danger"
            >
              Merchant authentication secret is not configured on this server yet.
            </div>
          )}

          <div className="mt-6 space-y-4">
            <div className="rounded-2xl border border-line bg-surface-2/60 p-4">
              <div className="flex items-center gap-2 text-sm font-semibold text-ink">
                <Zap className="h-4 w-4 text-accent" aria-hidden="true" />
                Option 1 — Instant Telegram Bot Login (Recommended)
              </div>
              <p className="mt-1.5 text-xs leading-relaxed text-ink-2">
                Add our official bot as an admin to your public Telegram channel, then send:
              </p>
              <code className="mt-2 block rounded-xl border border-line bg-surface px-3 py-2 text-xs font-semibold text-ink">
                /login @yourchannel
              </code>
              <p className="mt-2 text-xs text-ink-2">
                The bot verifies your Telegram channel admin status and immediately sends
                you a private 1-tap login link.
              </p>
              {botUsername && (
                <a
                  href={`https://t.me/${botUsername}`}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="mt-3 inline-flex min-h-11 items-center gap-1.5 rounded-xl bg-accent px-4 text-xs font-semibold text-accent-ink transition-colors hover:bg-accent-hover"
                >
                  <Send className="h-3.5 w-3.5" aria-hidden="true" />
                  Open @{botUsername} on Telegram
                </a>
              )}
            </div>

            <div className="rounded-2xl border border-line bg-surface-2/60 p-4">
              <div className="flex items-center gap-2 text-sm font-semibold text-ink">
                <ShieldCheck className="h-4 w-4 text-gold" aria-hidden="true" />
                Option 2 — Claim your auto-synced storefront
              </div>
              <p className="mt-1.5 text-xs leading-relaxed text-ink-2">
                Find your channel on HuluTera, click{" "}
                <strong className="text-ink">Claim Store</strong>, and our Addis onboarding
                team will send you a verified 1-tap Merchant OS login link.
              </p>
              <Link
                href="/"
                className="mt-3 inline-flex min-h-11 items-center gap-1.5 rounded-xl border border-line bg-surface px-4 text-xs font-semibold text-ink transition-colors hover:border-line-strong"
              >
                Browse storefronts
                <ExternalLink className="h-3.5 w-3.5" aria-hidden="true" />
              </Link>
            </div>
          </div>
        </div>
      </main>
    );
  }

  const products = overview?.products ?? [];
  const availableCount = products.filter(
    (p) => !p.archived && p.status === "available"
  ).length;
  const soldCount = products.filter(
    (p) => !p.archived && p.status === "sold"
  ).length;
  const hiddenCount = products.filter((p) => p.archived).length;

  const filteredProducts = products.filter((item) => {
    if (invFilter === "available" && (item.archived || item.status !== "available")) {
      return false;
    }
    if (invFilter === "sold" && (item.archived || item.status !== "sold")) {
      return false;
    }
    if (invFilter === "hidden" && !item.archived) {
      return false;
    }
    if (invSearch.trim()) {
      const q = invSearch.trim().toLowerCase();
      return (
        item.title.toLowerCase().includes(q) ||
        (item.location ?? "").toLowerCase().includes(q) ||
        (item.size ?? "").toLowerCase().includes(q) ||
        String(item.messageId).includes(q)
      );
    }
    return true;
  });

  const shop = overview?.shop;
  const kpi7 = overview?.insights.last7Days;
  const offers = overview?.offers ?? [];
  const pendingOffersCount = offers.filter((o) => o.status === "pending").length;
  const closedOffersCount = offers.filter((o) => o.status === "closed_sold").length;
  const boostRequests = overview?.boostRequests ?? [];

  return (
    <main id="main-content" className="mx-auto max-w-7xl px-4 py-6 sm:px-6 sm:py-10">
      {/* Header Row */}
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <div className="flex flex-wrap items-center gap-2">
            <span className="text-xs font-semibold uppercase tracking-wide text-accent">
              Merchant OS
            </span>
            {shop?.claimed && (
              <span className="rounded-full bg-gold-soft px-2.5 py-0.5 text-[11px] font-semibold text-gold">
                Verified Merchant
              </span>
            )}
            {shop?.botConnected && (
              <span className="inline-flex items-center gap-1 rounded-full bg-accent-soft px-2.5 py-0.5 text-[11px] font-semibold text-accent">
                <Zap className="h-3 w-3" aria-hidden="true" />
                Instant Bot Sync
              </span>
            )}
          </div>
          <h1
            className="mt-1 font-display text-2xl font-semibold tracking-tight text-ink sm:text-3xl"
            translate="no"
          >
            @{channel}
          </h1>
          <p className="mt-0.5 text-xs text-ink-2">
            {shop?.name && shop.name !== `@${channel}` ? `${shop.name} · ` : ""}
            Changes publish immediately to your public storefront.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <Link
            href={`/s/${encodeURIComponent(channel)}`}
            className="inline-flex min-h-11 items-center gap-1.5 rounded-xl bg-accent px-3.5 text-xs font-semibold text-accent-ink transition-colors hover:bg-accent-hover"
          >
            <ExternalLink className="h-3.5 w-3.5" aria-hidden="true" />
            View storefront
          </Link>
          <Link
            href={`/s/${encodeURIComponent(channel)}/insights`}
            className="inline-flex min-h-11 items-center gap-1.5 rounded-xl border border-line bg-surface px-3.5 text-xs font-semibold text-ink transition-colors hover:border-line-strong"
          >
            <BarChart3 className="h-3.5 w-3.5 text-accent" aria-hidden="true" />
            Insights
          </Link>
          <button
            type="button"
            disabled={loading}
            onClick={() => void fetchOverview()}
            className="inline-flex min-h-11 items-center gap-1.5 rounded-xl border border-line bg-surface px-3.5 text-xs font-semibold text-ink transition-colors hover:border-line-strong"
          >
            <RefreshCw
              className={`h-3.5 w-3.5 ${loading ? "animate-spin" : ""}`}
              aria-hidden="true"
            />
            Refresh
          </button>
          <button
            type="button"
            onClick={() => void handleLogout()}
            className="inline-flex min-h-11 items-center gap-1.5 rounded-xl border border-line bg-surface px-3.5 text-xs font-semibold text-ink-2 transition-colors hover:border-danger hover:text-danger"
          >
            <LogOut className="h-3.5 w-3.5" aria-hidden="true" />
            Sign out
          </button>
        </div>
      </div>

      {loadError && (
        <div
          role="alert"
          className="mt-5 rounded-2xl border border-danger/30 bg-danger-soft p-4 text-xs font-medium text-danger"
        >
          {loadError}
        </div>
      )}

      {/* Actionable Tips to Sell More */}
      {overview && (
        <section
          aria-label="Tips to sell more on HuluTera"
          className="mt-5 rounded-2xl border border-line bg-surface p-4"
        >
          <p className="text-xs font-bold text-ink">Simple Tips to Get More Buyers</p>
          <ul className="mt-2 grid grid-cols-1 gap-2 text-xs text-ink-2 sm:grid-cols-3">
            {(() => {
              const noPriceCount = (overview.products ?? []).filter(
                (p) => p.status === "available" && p.priceETB === null
              ).length;
              return (
                <>
                  <li className="rounded-xl border border-line bg-surface-2 p-2.5">
                    <strong className="block text-ink">
                      {noPriceCount > 0
                        ? `Add ETB prices to ${noPriceCount} item${noPriceCount > 1 ? "s" : ""}`
                        : "Great job — all live items have ETB prices"}
                    </strong>
                    <span className="mt-0.5 block text-[11px] text-ink-3">
                      Priced listings rank higher on Google and get more direct buyer DMs.
                    </span>
                  </li>
                  <li className="rounded-xl border border-line bg-surface-2 p-2.5">
                    <strong className="block text-ink">
                      {shop?.botConnected
                        ? "Instant Bot Sync is active"
                        : "Connect @HuluTeraBot as admin"}
                    </strong>
                    <span className="mt-0.5 block text-[11px] text-ink-3">
                      {shop?.botConnected
                        ? "New Telegram posts publish to your storefront in under 2 seconds."
                        : "Add our bot to your channel so new posts & sold updates sync live."}
                    </span>
                  </li>
                  <li className="rounded-xl border border-line bg-surface-2 p-2.5">
                    <strong className="block text-ink">
                      Put hulutera.com/s/{channel} in your TikTok bio
                    </strong>
                    <span className="mt-0.5 block text-[11px] text-ink-3">
                      Let TikTok viewers filter your stock by price instead of asking &ldquo;how much?&rdquo; in comments.
                    </span>
                  </li>
                </>
              );
            })()}
          </ul>
        </section>
      )}

      {/* KPI Cards */}
      <div className="mt-6 grid grid-cols-2 gap-3 sm:grid-cols-4">
        <div className="rounded-2xl border border-line bg-surface p-4">
          <p className="text-xs text-ink-2">Available listings</p>
          <p className="mt-1 font-display text-2xl font-bold text-ink tabular-nums">
            {availableCount}
          </p>
          <p className="mt-0.5 text-[11px] text-ink-3 tabular-nums">
            {soldCount} sold · {hiddenCount} hidden
          </p>
        </div>
        <div className="rounded-2xl border border-line bg-surface p-4">
          <p className="text-xs text-ink-2">7d storefront views</p>
          <p className="mt-1 font-display text-2xl font-bold text-ink tabular-nums">
            {(kpi7?.shopViews ?? 0) + (kpi7?.productViews ?? 0)}
          </p>
          <p className="mt-0.5 text-[11px] text-ink-3 tabular-nums">
            {kpi7?.productViews ?? 0} product opens
          </p>
        </div>
        <div className="rounded-2xl border border-accent/30 bg-accent-soft/60 p-4">
          <p className="text-xs font-semibold text-accent">7d Telegram leads</p>
          <p className="mt-1 font-display text-2xl font-bold text-accent tabular-nums">
            {kpi7?.telegramClicks ?? 0}
          </p>
          <p className="mt-0.5 text-[11px] text-ink-2 tabular-nums">
            30d total: {overview?.insights.last30Days.telegramClicks ?? 0}
          </p>
        </div>
        <div className="rounded-2xl border border-line bg-surface p-4">
          <p className="text-xs text-ink-2">7d click-through</p>
          <p className="mt-1 font-display text-2xl font-bold text-ink tabular-nums">
            {kpi7?.ctrPercent ?? 0}%
          </p>
          <p className="mt-0.5 text-[11px] text-ink-3">
            Buyers opening your Telegram
          </p>
        </div>
      </div>

      {/* 1-Tap Storefront Bio & Telegram Channel Share Kit */}
      <MerchantBioShareKit channel={channel} />

      {/* Navigation Tabs */}
      <div
        role="tablist"
        aria-label="Merchant OS sections"
        className="mt-6 flex flex-wrap items-center gap-2 border-b border-line pb-3"
      >
        <button
          type="button"
          role="tab"
          aria-selected={activeTab === "inventory"}
          onClick={() => setActiveTab("inventory")}
          className={`inline-flex min-h-11 items-center gap-2 rounded-xl px-4 text-xs font-semibold transition-colors ${
            activeTab === "inventory"
              ? "bg-accent text-accent-ink"
              : "border border-line bg-surface text-ink-2 hover:text-ink"
          }`}
        >
          <Package className="h-4 w-4" aria-hidden="true" />
          Inventory Studio ({products.length})
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={activeTab === "inbox"}
          onClick={() => setActiveTab("inbox")}
          className={`inline-flex min-h-11 items-center gap-2 rounded-xl px-4 text-xs font-semibold transition-colors ${
            activeTab === "inbox"
              ? "bg-accent text-accent-ink"
              : "border border-line bg-surface text-ink-2 hover:text-ink"
          }`}
        >
          <Handshake className="h-4 w-4" aria-hidden="true" />
          Offers Inbox ({offers.length})
          {pendingOffersCount > 0 && (
            <span className="rounded-full bg-gold px-1.5 py-0.5 text-[10px] font-bold text-surface tabular-nums">
              {pendingOffersCount}
            </span>
          )}
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={activeTab === "publish"}
          onClick={() => setActiveTab("publish")}
          className={`inline-flex min-h-11 items-center gap-2 rounded-xl px-4 text-xs font-semibold transition-colors ${
            activeTab === "publish"
              ? "bg-accent text-accent-ink"
              : "border border-line bg-surface text-ink-2 hover:text-ink"
          }`}
        >
          <Plus className="h-4 w-4" aria-hidden="true" />
          Publish Listing
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={activeTab === "analytics"}
          onClick={() => setActiveTab("analytics")}
          className={`inline-flex min-h-11 items-center gap-2 rounded-xl px-4 text-xs font-semibold transition-colors ${
            activeTab === "analytics"
              ? "bg-accent text-accent-ink"
              : "border border-line bg-surface text-ink-2 hover:text-ink"
          }`}
        >
          <TrendingUp className="h-4 w-4" aria-hidden="true" />
          Pro Analytics
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={activeTab === "boost"}
          onClick={() => setActiveTab("boost")}
          className={`inline-flex min-h-11 items-center gap-2 rounded-xl px-4 text-xs font-semibold transition-colors ${
            activeTab === "boost"
              ? "bg-accent text-accent-ink"
              : "border border-line bg-surface text-ink-2 hover:text-ink"
          }`}
        >
          <Sparkles className="h-4 w-4" aria-hidden="true" />
          Boost Store
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={activeTab === "branding"}
          onClick={() => setActiveTab("branding")}
          className={`inline-flex min-h-11 items-center gap-2 rounded-xl px-4 text-xs font-semibold transition-colors ${
            activeTab === "branding"
              ? "bg-accent text-accent-ink"
              : "border border-line bg-surface text-ink-2 hover:text-ink"
          }`}
        >
          <Megaphone className="h-4 w-4" aria-hidden="true" />
          Storefront Branding
        </button>
      </div>

      {/* TAB 1: INVENTORY STUDIO (P47) */}
      {activeTab === "inventory" && (
        <section className="mt-6 rounded-3xl border border-line bg-surface p-5">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-1.5">
              {(
                [
                  ["all", `All (${products.length})`],
                  ["available", `Available (${availableCount})`],
                  ["sold", `Sold (${soldCount})`],
                  ["hidden", `Hidden (${hiddenCount})`],
                ] as const
              ).map(([key, label]) => (
                <button
                  key={key}
                  type="button"
                  aria-pressed={invFilter === key}
                  onClick={() => setInvFilter(key)}
                  className={`min-h-11 rounded-xl px-3 text-xs font-semibold transition-colors ${
                    invFilter === key
                      ? "bg-accent-soft text-accent"
                      : "bg-surface-2 text-ink-2 hover:text-ink"
                  }`}
                >
                  {label}
                </button>
              ))}
            </div>

            <input
              type="search"
              value={invSearch}
              onChange={(e) => setInvSearch(e.target.value)}
              placeholder="Search title, size, location…"
              aria-label="Search inventory"
              className="min-h-11 w-full rounded-xl border border-line bg-surface-2 px-3.5 text-xs text-ink placeholder:text-ink-3 focus:border-accent sm:w-64"
            />
          </div>

          {invToast && (
            <div
              role="status"
              className="mt-4 flex items-center justify-between gap-2 rounded-xl border border-accent/30 bg-accent-soft/60 px-3.5 py-2.5 text-xs font-medium text-accent"
            >
              <span>{invToast}</span>
              <button
                type="button"
                onClick={() => setInvToast(null)}
                aria-label="Dismiss notice"
                className="text-ink-2 hover:text-ink"
              >
                <X className="h-3.5 w-3.5" aria-hidden="true" />
              </button>
            </div>
          )}

          {loading && !overview ? (
            <div className="flex items-center justify-center py-12 text-xs text-ink-2">
              <Loader2 className="mr-2 h-4 w-4 animate-spin text-accent" aria-hidden="true" />
              Loading your inventory…
            </div>
          ) : filteredProducts.length === 0 ? (
            <div className="mt-5 rounded-2xl border border-dashed border-line-strong bg-surface-2/40 p-8 text-center">
              <p className="text-sm font-semibold text-ink">No listings match this filter</p>
              <p className="mt-1 text-xs text-ink-2">
                Post on your Telegram channel or click{" "}
                <button
                  type="button"
                  onClick={() => setActiveTab("publish")}
                  className="font-semibold text-accent underline"
                >
                  Publish Listing
                </button>{" "}
                to add one directly.
              </p>
            </div>
          ) : (
            <ul className="mt-5 divide-y divide-line">
              {filteredProducts.map((item) => {
                const isEditing = editingId === item.messageId;
                const isBusy = mutatingId === item.messageId;
                return (
                  <li key={item.messageId} className="py-4">
                    <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                      <div className="flex min-w-0 items-start gap-3">
                        <div className="h-14 w-14 shrink-0 overflow-hidden rounded-xl border border-line bg-surface-2">
                          {item.image ? (
                            <img
                              src={item.image}
                              alt={item.title}
                              width={56}
                              height={56}
                              referrerPolicy="no-referrer"
                              className="h-full w-full object-cover"
                            />
                          ) : (
                            <div className="flex h-full w-full items-center justify-center text-ink-3">
                              <Tag className="h-5 w-5" aria-hidden="true" />
                            </div>
                          )}
                        </div>

                        <div className="min-w-0">
                          <div className="flex flex-wrap items-center gap-1.5">
                            <Link
                              href={`/p/${encodeURIComponent(channel)}/${item.messageId}`}
                              className="truncate text-sm font-semibold text-ink hover:text-accent hover:underline"
                            >
                              {item.title}
                            </Link>
                            {item.pinned && (
                              <span className="inline-flex items-center gap-0.5 rounded-full bg-gold-soft px-2 py-0.5 text-[10px] font-semibold text-gold">
                                <Pin className="h-2.5 w-2.5" aria-hidden="true" />
                                Pinned
                              </span>
                            )}
                            {item.archived && (
                              <span className="rounded-full bg-surface-2 px-2 py-0.5 text-[10px] font-semibold text-ink-3">
                                Hidden
                              </span>
                            )}
                            {item.status === "sold" && (
                              <span className="rounded-full bg-danger-soft px-2 py-0.5 text-[10px] font-semibold text-danger">
                                SOLD
                              </span>
                            )}
                          </div>
                          <p className="mt-0.5 text-xs text-ink-2 tabular-nums">
                            <strong className="text-ink">{formatETB(item.priceETB)}</strong>
                            {item.size ? ` · Size ${item.size}` : ""}
                            {item.location ? ` · ${item.location}` : ""}
                            {item.viewsRaw ? ` · ${item.viewsRaw} views` : ""}
                          </p>
                        </div>
                      </div>

                      <div className="flex flex-wrap items-center gap-1.5">
                        <button
                          type="button"
                          disabled={isBusy}
                          onClick={() =>
                            isEditing ? setEditingId(null) : openInlineEditor(item)
                          }
                          className="inline-flex min-h-11 items-center gap-1 rounded-xl border border-line bg-surface-2 px-3 text-xs font-semibold text-ink hover:border-line-strong disabled:opacity-60"
                        >
                          <Edit3 className="h-3.5 w-3.5" aria-hidden="true" />
                          {isEditing ? "Close" : "Edit"}
                        </button>

                        <button
                          type="button"
                          disabled={isBusy}
                          onClick={() =>
                            void patchProduct(
                              item.messageId,
                              {
                                status: item.status === "sold" ? "available" : "sold",
                              },
                              item.status === "sold"
                                ? "Marked back in stock."
                                : "Marked as SOLD."
                            )
                          }
                          className={`inline-flex min-h-11 items-center gap-1 rounded-xl border px-3 text-xs font-semibold transition-colors disabled:opacity-60 ${
                            item.status === "sold"
                              ? "border-accent/30 bg-accent-soft text-accent"
                              : "border-danger/30 bg-danger-soft text-danger"
                          }`}
                        >
                          {item.status === "sold" ? "Restock" : "Mark SOLD"}
                        </button>

                        <button
                          type="button"
                          disabled={isBusy}
                          aria-pressed={item.pinned}
                          onClick={() =>
                            void patchProduct(
                              item.messageId,
                              { pinned: !item.pinned },
                              item.pinned
                                ? "Unpinned from top of storefront."
                                : "Pinned to top of your storefront!"
                            )
                          }
                          className={`inline-flex min-h-11 items-center gap-1 rounded-xl border px-3 text-xs font-semibold transition-colors disabled:opacity-60 ${
                            item.pinned
                              ? "border-gold/40 bg-gold-soft text-gold"
                              : "border-line bg-surface-2 text-ink-2 hover:text-ink"
                          }`}
                        >
                          <Pin className="h-3.5 w-3.5" aria-hidden="true" />
                          {item.pinned ? "Pinned" : "Pin"}
                        </button>

                        <button
                          type="button"
                          disabled={isBusy}
                          onClick={() =>
                            void patchProduct(
                              item.messageId,
                              { archived: !item.archived },
                              item.archived
                                ? "Listing restored to public storefront."
                                : "Listing hidden from public storefront."
                            )
                          }
                          title={item.archived ? "Restore listing" : "Hide listing"}
                          className="inline-flex min-h-11 items-center gap-1 rounded-xl border border-line bg-surface-2 px-3 text-xs font-semibold text-ink-2 hover:text-ink disabled:opacity-60"
                        >
                          {item.archived ? (
                            <>
                              <Eye className="h-3.5 w-3.5" aria-hidden="true" />
                              Restore
                            </>
                          ) : (
                            <>
                              <EyeOff className="h-3.5 w-3.5" aria-hidden="true" />
                              Hide
                            </>
                          )}
                        </button>
                      </div>
                    </div>

                    {isEditing && (
                      <div className="mt-3 rounded-2xl border border-line bg-surface-2/60 p-4">
                        <div className="grid grid-cols-1 gap-3 sm:grid-cols-4">
                          <div className="sm:col-span-2">
                            <label
                              htmlFor={`edit-title-${item.messageId}`}
                              className="block text-[11px] font-semibold text-ink-2"
                            >
                              Title
                            </label>
                            <input
                              id={`edit-title-${item.messageId}`}
                              type="text"
                              value={editTitle}
                              onChange={(e) => setEditTitle(e.target.value)}
                              className="mt-1 min-h-11 w-full rounded-xl border border-line bg-surface px-3 text-xs text-ink focus:border-accent"
                            />
                          </div>
                          <div>
                            <label
                              htmlFor={`edit-price-${item.messageId}`}
                              className="block text-[11px] font-semibold text-ink-2"
                            >
                              Price (ETB) — lowering adds Price Drop badge
                            </label>
                            <input
                              id={`edit-price-${item.messageId}`}
                              type="number"
                              min={0}
                              value={editPrice}
                              onChange={(e) => setEditPrice(e.target.value)}
                              className="mt-1 min-h-11 w-full rounded-xl border border-line bg-surface px-3 text-xs text-ink tabular-nums focus:border-accent"
                            />
                          </div>
                          <div className="grid grid-cols-2 gap-2">
                            <div>
                              <label
                                htmlFor={`edit-size-${item.messageId}`}
                                className="block text-[11px] font-semibold text-ink-2"
                              >
                                Size
                              </label>
                              <input
                                id={`edit-size-${item.messageId}`}
                                type="text"
                                value={editSize}
                                onChange={(e) => setEditSize(e.target.value)}
                                className="mt-1 min-h-11 w-full rounded-xl border border-line bg-surface px-3 text-xs text-ink focus:border-accent"
                              />
                            </div>
                            <div>
                              <label
                                htmlFor={`edit-loc-${item.messageId}`}
                                className="block text-[11px] font-semibold text-ink-2"
                              >
                                Location
                              </label>
                              <input
                                id={`edit-loc-${item.messageId}`}
                                type="text"
                                value={editLocation}
                                onChange={(e) => setEditLocation(e.target.value)}
                                className="mt-1 min-h-11 w-full rounded-xl border border-line bg-surface px-3 text-xs text-ink focus:border-accent"
                              />
                            </div>
                          </div>
                        </div>
                        <div className="mt-3 flex items-center justify-end gap-2">
                          <button
                            type="button"
                            onClick={() => setEditingId(null)}
                            className="min-h-11 rounded-xl border border-line bg-surface px-4 text-xs font-semibold text-ink-2 hover:text-ink"
                          >
                            Cancel
                          </button>
                          <button
                            type="button"
                            disabled={isBusy}
                            onClick={() => void saveInlineEditor(item)}
                            className="inline-flex min-h-11 items-center gap-1.5 rounded-xl bg-accent px-4 text-xs font-semibold text-accent-ink hover:bg-accent-hover disabled:opacity-60"
                          >
                            <Check className="h-3.5 w-3.5" aria-hidden="true" />
                            Save changes
                          </button>
                        </div>
                      </div>
                    )}
                  </li>
                );
              })}
            </ul>
          )}
        </section>
      )}

      {/* TAB 2: PUBLISH LISTING (P48) */}
      {activeTab === "publish" && (
        <section className="mt-6 rounded-3xl border border-line bg-surface p-5 sm:p-6">
          <h2 className="font-display text-lg font-semibold text-ink">
            Publish a new listing directly
          </h2>
          <p className="mt-1 text-xs text-ink-2">
            Appears immediately on{" "}
            <strong className="text-ink">/s/{channel}</strong> and in HuluTera
            search — no waiting for the next scrape cycle.
          </p>

          <form onSubmit={(e) => void handlePublish(e)} className="mt-5 space-y-4">
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
              <div>
                <label
                  htmlFor="pub-sector"
                  className="block text-xs font-semibold text-ink"
                >
                  Sector
                </label>
                <select
                  id="pub-sector"
                  value={pubSector}
                  onChange={(e) => setPubSector(e.target.value as PostType)}
                  className="mt-1 min-h-11 w-full rounded-xl border border-line bg-surface-2 px-3 text-sm text-ink focus:border-accent"
                >
                  {SECTOR_ORDER.map((sec) => (
                    <option key={sec} value={sec}>
                      {SECTOR_META[sec].label} ({SECTOR_META[sec].am})
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label
                  htmlFor="pub-category"
                  className="block text-xs font-semibold text-ink"
                >
                  Category
                </label>
                <select
                  id="pub-category"
                  value={pubCategory}
                  onChange={(e) => setPubCategory(e.target.value as Category)}
                  className="mt-1 min-h-11 w-full rounded-xl border border-line bg-surface-2 px-3 text-sm text-ink focus:border-accent"
                >
                  {CATEGORY_LIST.map((cat) => (
                    <option key={cat} value={cat}>
                      {CATEGORY_META[cat].label} ({CATEGORY_META[cat].am})
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label
                  htmlFor="pub-condition"
                  className="block text-xs font-semibold text-ink"
                >
                  Condition
                </label>
                <select
                  id="pub-condition"
                  value={pubCondition}
                  onChange={(e) => setPubCondition(e.target.value as Condition)}
                  className="mt-1 min-h-11 w-full rounded-xl border border-line bg-surface-2 px-3 text-sm text-ink focus:border-accent"
                >
                  <option value="new">New</option>
                  <option value="thrift">Thrift / Bonda</option>
                  <option value="used">Used</option>
                  <option value="unknown">Not applicable</option>
                </select>
              </div>
            </div>

            <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
              <div className="sm:col-span-2">
                <label
                  htmlFor="pub-title"
                  className="block text-xs font-semibold text-ink"
                >
                  Title *
                </label>
                <input
                  id="pub-title"
                  type="text"
                  required
                  minLength={3}
                  maxLength={120}
                  value={pubTitle}
                  onChange={(e) => setPubTitle(e.target.value)}
                  placeholder="e.g., iPhone 14 Pro 256GB Space Black or Nike Air Force 1"
                  className="mt-1 min-h-11 w-full rounded-xl border border-line bg-surface-2 px-3.5 text-sm text-ink placeholder:text-ink-3 focus:border-accent focus:bg-surface"
                />
              </div>

              <div>
                <label
                  htmlFor="pub-price"
                  className="block text-xs font-semibold text-ink"
                >
                  Price / Salary (ETB)
                </label>
                <input
                  id="pub-price"
                  type="number"
                  min={0}
                  value={pubPrice}
                  onChange={(e) => setPubPrice(e.target.value)}
                  placeholder="e.g. 4500"
                  className="mt-1 min-h-11 w-full rounded-xl border border-line bg-surface-2 px-3.5 text-sm text-ink tabular-nums placeholder:text-ink-3 focus:border-accent focus:bg-surface"
                />
              </div>
            </div>

            <div className="grid grid-cols-1 gap-4 sm:grid-cols-4">
              <div>
                <label htmlFor="pub-size" className="block text-xs font-semibold text-ink">
                  Size / Spec
                </label>
                <input
                  id="pub-size"
                  type="text"
                  value={pubSize}
                  onChange={(e) => setPubSize(e.target.value)}
                  placeholder="42, XL, 256GB"
                  className="mt-1 min-h-11 w-full rounded-xl border border-line bg-surface-2 px-3.5 text-sm text-ink placeholder:text-ink-3 focus:border-accent focus:bg-surface"
                />
              </div>
              <div>
                <label htmlFor="pub-brand" className="block text-xs font-semibold text-ink">
                  Brand
                </label>
                <input
                  id="pub-brand"
                  type="text"
                  value={pubBrand}
                  onChange={(e) => setPubBrand(e.target.value)}
                  placeholder="Apple, Nike, Zara"
                  className="mt-1 min-h-11 w-full rounded-xl border border-line bg-surface-2 px-3.5 text-sm text-ink placeholder:text-ink-3 focus:border-accent focus:bg-surface"
                />
              </div>
              <div>
                <label htmlFor="pub-loc" className="block text-xs font-semibold text-ink">
                  Location
                </label>
                <input
                  id="pub-loc"
                  type="text"
                  value={pubLocation}
                  onChange={(e) => setPubLocation(e.target.value)}
                  placeholder="Bole, Megenagna, Piassa"
                  className="mt-1 min-h-11 w-full rounded-xl border border-line bg-surface-2 px-3.5 text-sm text-ink placeholder:text-ink-3 focus:border-accent focus:bg-surface"
                />
              </div>
              <div>
                <label htmlFor="pub-phone" className="block text-xs font-semibold text-ink">
                  Contact phone
                </label>
                <input
                  id="pub-phone"
                  type="tel"
                  value={pubPhone}
                  onChange={(e) => setPubPhone(e.target.value)}
                  placeholder="09..."
                  className="mt-1 min-h-11 w-full rounded-xl border border-line bg-surface-2 px-3.5 text-sm text-ink tabular-nums placeholder:text-ink-3 focus:border-accent focus:bg-surface"
                />
              </div>
            </div>

            {(pubSector === "job" ||
              pubSector === "opportunity" ||
              pubSector === "education") && (
              <div className="grid grid-cols-1 gap-4 rounded-2xl border border-line bg-surface-2/40 p-4 sm:grid-cols-4">
                <div>
                  <label htmlFor="pub-org" className="block text-xs font-semibold text-ink">
                    Organization
                  </label>
                  <input
                    id="pub-org"
                    type="text"
                    value={pubOrg}
                    onChange={(e) => setPubOrg(e.target.value)}
                    placeholder="Company / NGO"
                    className="mt-1 min-h-11 w-full rounded-xl border border-line bg-surface px-3 text-sm text-ink focus:border-accent"
                  />
                </div>
                <div>
                  <label htmlFor="pub-mode" className="block text-xs font-semibold text-ink">
                    Work / Mode
                  </label>
                  <input
                    id="pub-mode"
                    type="text"
                    value={pubMode}
                    onChange={(e) => setPubMode(e.target.value)}
                    placeholder="Full-time, Remote, Hybrid"
                    className="mt-1 min-h-11 w-full rounded-xl border border-line bg-surface px-3 text-sm text-ink focus:border-accent"
                  />
                </div>
                <div>
                  <label
                    htmlFor="pub-deadline"
                    className="block text-xs font-semibold text-ink"
                  >
                    Deadline
                  </label>
                  <input
                    id="pub-deadline"
                    type="text"
                    value={pubDeadline}
                    onChange={(e) => setPubDeadline(e.target.value)}
                    placeholder="Jan 15, 2027"
                    className="mt-1 min-h-11 w-full rounded-xl border border-line bg-surface px-3 text-sm text-ink focus:border-accent"
                  />
                </div>
                <div>
                  <label htmlFor="pub-apply" className="block text-xs font-semibold text-ink">
                    Apply URL
                  </label>
                  <input
                    id="pub-apply"
                    type="url"
                    value={pubApplyUrl}
                    onChange={(e) => setPubApplyUrl(e.target.value)}
                    placeholder="https://..."
                    className="mt-1 min-h-11 w-full rounded-xl border border-line bg-surface px-3 text-sm text-ink focus:border-accent"
                  />
                </div>
              </div>
            )}

            <div>
              <label htmlFor="pub-img" className="block text-xs font-semibold text-ink">
                Photo URL (optional HTTPS image link)
              </label>
              <input
                id="pub-img"
                type="url"
                value={pubImageUrl}
                onChange={(e) => setPubImageUrl(e.target.value)}
                placeholder="https://..."
                className="mt-1 min-h-11 w-full rounded-xl border border-line bg-surface-2 px-3.5 text-sm text-ink placeholder:text-ink-3 focus:border-accent focus:bg-surface"
              />
            </div>

            <div>
              <label htmlFor="pub-desc" className="block text-xs font-semibold text-ink">
                Description / Caption
              </label>
              <textarea
                id="pub-desc"
                rows={4}
                value={pubDescription}
                onChange={(e) => setPubDescription(e.target.value)}
                placeholder="Add specs, delivery details, or Amharic/English notes…"
                className="mt-1 w-full rounded-xl border border-line bg-surface-2 p-3.5 text-sm text-ink placeholder:text-ink-3 focus:border-accent focus:bg-surface"
              />
            </div>

            <div className="flex flex-wrap items-center gap-5">
              <label className="flex min-h-11 cursor-pointer items-center gap-2 text-xs font-medium text-ink">
                <input
                  type="checkbox"
                  checked={pubPinned}
                  onChange={(e) => setPubPinned(e.target.checked)}
                  className="h-4 w-4 accent-[var(--accent)]"
                />
                Pin to top of my storefront
              </label>

              {shop?.botConnected && (
                <label className="flex min-h-11 cursor-pointer items-center gap-2 text-xs font-medium text-ink">
                  <input
                    type="checkbox"
                    checked={pubCrossPost}
                    onChange={(e) => setPubCrossPost(e.target.checked)}
                    className="h-4 w-4 accent-[var(--accent)]"
                  />
                  Also cross-post to @{channel} on Telegram
                </label>
              )}
            </div>

            {pubError && (
              <p role="alert" className="text-xs font-semibold text-danger">
                {pubError}
              </p>
            )}
            {pubMessage && (
              <p role="status" className="text-xs font-semibold text-accent">
                {pubMessage}
              </p>
            )}

            <button
              type="submit"
              disabled={pubBusy}
              className="inline-flex min-h-12 items-center gap-2 rounded-xl bg-accent px-6 text-sm font-semibold text-accent-ink transition-colors hover:bg-accent-hover disabled:opacity-60"
            >
              {pubBusy ? (
                <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
              ) : (
                <Plus className="h-4 w-4" aria-hidden="true" />
              )}
              Publish live listing
            </button>
          </form>
        </section>
      )}

      {/* TAB 3: STOREFRONT BRANDING (P46) */}
      {activeTab === "branding" && (
        <section className="mt-6 rounded-3xl border border-line bg-surface p-5 sm:p-6">
          <h2 className="font-display text-lg font-semibold text-ink">
            Storefront branding &amp; delivery info
          </h2>
          <p className="mt-1 text-xs text-ink-2">
            Customize what shoppers see when they open your TikTok/Instagram bio link at{" "}
            <strong className="text-ink">/s/{channel}</strong>.
          </p>

          <form onSubmit={(e) => void handleSaveBranding(e)} className="mt-5 space-y-4">
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <div>
                <label htmlFor="brand-name" className="block text-xs font-semibold text-ink">
                  Store display name
                </label>
                <input
                  id="brand-name"
                  type="text"
                  maxLength={80}
                  value={brandName}
                  onChange={(e) => setBrandName(e.target.value)}
                  className="mt-1 min-h-11 w-full rounded-xl border border-line bg-surface-2 px-3.5 text-sm text-ink focus:border-accent focus:bg-surface"
                />
              </div>
              <div>
                <label htmlFor="brand-phone" className="block text-xs font-semibold text-ink">
                  Direct phone / WhatsApp number
                </label>
                <input
                  id="brand-phone"
                  type="tel"
                  maxLength={32}
                  value={brandPhone}
                  onChange={(e) => setBrandPhone(e.target.value)}
                  placeholder="0911..."
                  className="mt-1 min-h-11 w-full rounded-xl border border-line bg-surface-2 px-3.5 text-sm text-ink tabular-nums placeholder:text-ink-3 focus:border-accent focus:bg-surface"
                />
              </div>
            </div>

            <div>
              <label
                htmlFor="brand-announcement"
                className="block text-xs font-semibold text-ink"
              >
                Top announcement banner (optional promo or holiday notice)
              </label>
              <input
                id="brand-announcement"
                type="text"
                maxLength={180}
                value={brandAnnouncement}
                onChange={(e) => setBrandAnnouncement(e.target.value)}
                placeholder="e.g., Free Bole delivery on orders over 3,000 ETB!"
                className="mt-1 min-h-11 w-full rounded-xl border border-line bg-surface-2 px-3.5 text-sm text-ink placeholder:text-ink-3 focus:border-accent focus:bg-surface"
              />
            </div>

            <div>
              <label htmlFor="brand-bio" className="block text-xs font-semibold text-ink">
                Store bio / description
              </label>
              <textarea
                id="brand-bio"
                rows={3}
                maxLength={300}
                value={brandBio}
                onChange={(e) => setBrandBio(e.target.value)}
                placeholder="Tell buyers what you specialize in…"
                className="mt-1 w-full rounded-xl border border-line bg-surface-2 p-3.5 text-sm text-ink placeholder:text-ink-3 focus:border-accent focus:bg-surface"
              />
            </div>

            <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
              <div>
                <label htmlFor="brand-loc" className="block text-xs font-semibold text-ink">
                  Shop location / neighborhood
                </label>
                <input
                  id="brand-loc"
                  type="text"
                  maxLength={80}
                  value={brandLocation}
                  onChange={(e) => setBrandLocation(e.target.value)}
                  placeholder="Bole Medhanialem, Addis Ababa"
                  className="mt-1 min-h-11 w-full rounded-xl border border-line bg-surface-2 px-3.5 text-sm text-ink placeholder:text-ink-3 focus:border-accent focus:bg-surface"
                />
              </div>
              <div>
                <label htmlFor="brand-hours" className="block text-xs font-semibold text-ink">
                  Business hours
                </label>
                <input
                  id="brand-hours"
                  type="text"
                  maxLength={100}
                  value={brandHours}
                  onChange={(e) => setBrandHours(e.target.value)}
                  placeholder="Mon–Sat 9:00 AM – 8:00 PM"
                  className="mt-1 min-h-11 w-full rounded-xl border border-line bg-surface-2 px-3.5 text-sm text-ink placeholder:text-ink-3 focus:border-accent focus:bg-surface"
                />
              </div>
              <div>
                <label
                  htmlFor="brand-delivery"
                  className="block text-xs font-semibold text-ink"
                >
                  Delivery policy
                </label>
                <input
                  id="brand-delivery"
                  type="text"
                  maxLength={200}
                  value={brandDelivery}
                  onChange={(e) => setBrandDelivery(e.target.value)}
                  placeholder="Same-day Addis delivery · Telebirr accepted"
                  className="mt-1 min-h-11 w-full rounded-xl border border-line bg-surface-2 px-3.5 text-sm text-ink placeholder:text-ink-3 focus:border-accent focus:bg-surface"
                />
              </div>
            </div>

            {brandMessage && (
              <p role="status" className="text-xs font-semibold text-accent">
                {brandMessage}
              </p>
            )}

            <button
              type="submit"
              disabled={brandBusy}
              className="inline-flex min-h-12 items-center gap-2 rounded-xl bg-accent px-6 text-sm font-semibold text-accent-ink transition-colors hover:bg-accent-hover disabled:opacity-60"
            >
              {brandBusy ? (
                <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
              ) : (
                <Check className="h-4 w-4" aria-hidden="true" />
              )}
              Save storefront branding
            </button>
          </form>
        </section>
      )}

      {/* TAB: OFFERS INBOX (P50) */}
      {activeTab === "inbox" && (
        <MerchantInboxTab
          channel={channel}
          offers={offers}
          onUpdated={fetchOverview}
        />
      )}

      {/* TAB: PRO ANALYTICS (P51) */}
      {activeTab === "analytics" && (
        <MerchantAnalyticsTab
          channel={channel}
          last30Days={
            overview?.insights.last30Days ?? {
              shopViews: 0,
              productViews: 0,
              telegramClicks: 0,
              ctrPercent: 0,
            }
          }
          dailySeries={overview?.insights.dailySeries ?? []}
          topProducts={overview?.insights.topProducts ?? []}
          totalOffers={offers.length}
          closedOffers={closedOffersCount}
        />
      )}

      {/* TAB: SELF-SERVE BOOSTS (P52) */}
      {activeTab === "boost" && (
        <MerchantBoostTab
          featured={shop?.featured === true}
          featuredUntil={shop?.featuredUntil ?? null}
          boostRequests={boostRequests}
          onSubmitted={fetchOverview}
        />
      )}
    </main>
  );
}
