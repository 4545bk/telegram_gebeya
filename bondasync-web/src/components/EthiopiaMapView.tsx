"use client";

import Link from "next/link";
import { useMemo, useState } from "react";
import { ExternalLink, MapPin, Navigation } from "lucide-react";
import {
  buildOsmEmbedUrl,
  ETHIOPIA_MAP_SPOTS,
  type EthiopiaMapSpot,
} from "@/lib/neighborhood-coords";
import { useLanguage } from "./LanguageProvider";

export interface MapSpotSummary {
  slug: string;
  total: number;
  realEstateCount: number;
  carsCount: number;
  phonesCount: number;
  sampleItems: Array<{
    channel: string;
    messageId: number;
    title: string;
    priceETB: number | null;
    category: string;
    postType: string;
    image: string | null;
  }>;
}

interface EthiopiaMapViewProps {
  summaries: Record<string, MapSpotSummary>;
}

type SectorTab = "all" | "real_estate" | "cars" | "phones";

export function EthiopiaMapView({ summaries }: EthiopiaMapViewProps) {
  const { locale } = useLanguage();
  const isAm = locale === "am";

  const [selectedSlug, setSelectedSlug] = useState<string>("bole");
  const [sector, setSector] = useState<SectorTab>("all");

  const selectedSpot: EthiopiaMapSpot = useMemo(
    () =>
      ETHIOPIA_MAP_SPOTS.find((s) => s.slug === selectedSlug) ??
      ETHIOPIA_MAP_SPOTS[0]!,
    [selectedSlug]
  );

  const activeSummary = summaries[selectedSpot.slug];
  const filteredItems = useMemo(() => {
    const list = activeSummary?.sampleItems ?? [];
    if (sector === "all") return list;
    if (sector === "real_estate") {
      return list.filter((i) => i.postType === "real_estate");
    }
    return list.filter((i) => i.category === sector);
  }, [activeSummary, sector]);

  const spotCount = (slug: string) => {
    const s = summaries[slug];
    if (!s) return 0;
    if (sector === "real_estate") return s.realEstateCount;
    if (sector === "cars") return s.carsCount;
    if (sector === "phones") return s.phonesCount;
    return s.total;
  };

  const addisSpots = ETHIOPIA_MAP_SPOTS.filter((s) => s.region === "Addis Ababa");
  const regionalSpots = ETHIOPIA_MAP_SPOTS.filter((s) => s.region === "Regional");

  return (
    <div className="space-y-6">
      {/* Sector Filter Pills */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2">
          {[
            { id: "all" as const, en: "All Listings", am: "ሁሉም እቃዎች" },
            { id: "real_estate" as const, en: "Real Estate", am: "ቤትና ኪራይ" },
            { id: "cars" as const, en: "Cars", am: "መኪኖች" },
            { id: "phones" as const, en: "Phones", am: "ስልኮች" },
          ].map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => setSector(tab.id)}
              className={`min-h-10 rounded-full border px-4 text-xs font-semibold transition-colors ${
                sector === tab.id
                  ? "border-accent bg-accent text-accent-ink"
                  : "border-line bg-surface text-ink-2 hover:text-ink"
              }`}
            >
              {isAm ? tab.am : tab.en}
            </button>
          ))}
        </div>

        <p className="text-xs text-ink-3">
          {isAm
            ? "በነጻ OpenStreetMap ካርታ የተደገፈ"
            : "Powered by open-source OpenStreetMap ($0 map fees)"}
        </p>
      </div>

      {/* Main Split: Interactive OSM Map + Neighborhood Pins */}
      <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
        {/* Left Pin Selector */}
        <aside className="space-y-4 lg:col-span-4">
          <div className="rounded-2xl border border-line bg-surface p-4">
            <h2 className="text-xs font-bold uppercase tracking-wider text-ink-3">
              {isAm ? "የአዲስ አበባ አካባቢዎች" : "Addis Ababa Neighborhoods"}
            </h2>
            <div className="mt-2.5 grid grid-cols-2 gap-2">
              {addisSpots.map((spot) => {
                const active = spot.slug === selectedSpot.slug;
                const count = spotCount(spot.slug);
                return (
                  <button
                    key={spot.slug}
                    type="button"
                    onClick={() => setSelectedSlug(spot.slug)}
                    className={`flex items-center justify-between gap-1.5 rounded-xl border px-3 py-2 text-left text-xs font-semibold transition-colors ${
                      active
                        ? "border-accent bg-accent-soft text-accent"
                        : "border-line bg-surface-2 text-ink hover:border-line-strong"
                    }`}
                  >
                    <span className="truncate">{isAm ? spot.am : spot.name}</span>
                    <span className="shrink-0 rounded-full bg-surface px-1.5 py-0.5 text-[10px] tabular-nums text-ink-2">
                      {count}
                    </span>
                  </button>
                );
              })}
            </div>
          </div>

          <div className="rounded-2xl border border-line bg-surface p-4">
            <h2 className="text-xs font-bold uppercase tracking-wider text-ink-3">
              {isAm ? "የክልል ከተሞች" : "Ethiopian Regional Cities"}
            </h2>
            <div className="mt-2.5 grid grid-cols-2 gap-2">
              {regionalSpots.map((spot) => {
                const active = spot.slug === selectedSpot.slug;
                const count = spotCount(spot.slug);
                return (
                  <button
                    key={spot.slug}
                    type="button"
                    onClick={() => setSelectedSlug(spot.slug)}
                    className={`flex items-center justify-between gap-1.5 rounded-xl border px-3 py-2 text-left text-xs font-semibold transition-colors ${
                      active
                        ? "border-accent bg-accent-soft text-accent"
                        : "border-line bg-surface-2 text-ink hover:border-line-strong"
                    }`}
                  >
                    <span className="truncate">{isAm ? spot.am : spot.name}</span>
                    <span className="shrink-0 rounded-full bg-surface px-1.5 py-0.5 text-[10px] tabular-nums text-ink-2">
                      {count}
                    </span>
                  </button>
                );
              })}
            </div>
          </div>
        </aside>

        {/* Right Live OpenStreetMap Canvas + Listings Strip */}
        <section className="space-y-4 lg:col-span-8">
          <div className="overflow-hidden rounded-2xl border border-line bg-surface">
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-line px-4 py-3">
              <div className="flex items-center gap-2">
                <MapPin className="h-4 w-4 text-accent" aria-hidden="true" />
                <span className="font-display text-sm font-bold text-ink">
                  {isAm ? selectedSpot.am : selectedSpot.name}
                </span>
                <span className="rounded-full bg-accent-soft px-2 py-0.5 text-[11px] font-semibold tabular-nums text-accent">
                  {spotCount(selectedSpot.slug)}{" "}
                  {isAm ? "ንቁ እቃዎች" : "live listings"}
                </span>
              </div>

              <Link
                href={
                  selectedSpot.region === "Regional"
                    ? `/city/${selectedSpot.slug}`
                    : `/?location=${encodeURIComponent(selectedSpot.name.split(" ")[0]!)}`
                }
                className="inline-flex items-center gap-1 text-xs font-semibold text-accent hover:underline"
              >
                <Navigation className="h-3.5 w-3.5" aria-hidden="true" />
                {isAm ? "ሁሉንም ይፈልጉ" : "Browse all in area"}
                <ExternalLink className="h-3 w-3" aria-hidden="true" />
              </Link>
            </div>

            <div className="h-[340px] w-full bg-surface-2 sm:h-[400px]">
              <iframe
                key={selectedSpot.slug}
                title={`OpenStreetMap of ${selectedSpot.name}, Ethiopia`}
                src={buildOsmEmbedUrl(selectedSpot)}
                loading="lazy"
                className="h-full w-full border-0"
              />
            </div>
          </div>

          {/* Live Listings in Selected Neighborhood */}
          <div className="rounded-2xl border border-line bg-surface p-4">
            <h3 className="font-display text-sm font-semibold text-ink">
              {isAm
                ? `በ${selectedSpot.am} አካባቢ ያሉ እቃዎች`
                : `Live Listings around ${selectedSpot.name}`}
            </h3>

            {filteredItems.length === 0 ? (
              <p className="mt-3 text-xs text-ink-3">
                {isAm
                  ? "በዚህ አካባቢ ገና እቃ የለም — ሌላ አካባቢ ወይም ምድብ ይምረጡ።"
                  : "No listings tagged in this exact filter yet — try switching category or nearby neighborhood."}
              </p>
            ) : (
              <div className="mt-3 grid grid-cols-1 gap-3 sm:grid-cols-2 md:grid-cols-3">
                {filteredItems.slice(0, 6).map((item) => (
                  <Link
                    key={`${item.channel}-${item.messageId}`}
                    href={`/p/${encodeURIComponent(item.channel)}/${item.messageId}`}
                    className="flex items-center gap-3 rounded-xl border border-line bg-canvas p-2.5 transition-colors hover:border-line-strong"
                  >
                    <div className="h-14 w-14 shrink-0 overflow-hidden rounded-lg bg-surface-2">
                      {item.image ? (
                        <img
                          src={item.image}
                          alt={item.title}
                          width={56}
                          height={56}
                          loading="lazy"
                          referrerPolicy="no-referrer"
                          className="h-full w-full object-cover"
                        />
                      ) : null}
                    </div>
                    <div className="min-w-0">
                      <p className="truncate text-xs font-bold tabular-nums text-ink">
                        {item.priceETB !== null
                          ? `${item.priceETB.toLocaleString("en-US")} ETB`
                          : isAm
                            ? "ዋጋ በቴሌግራም"
                            : "Price on request"}
                      </p>
                      <p className="truncate text-xs text-ink-2">{item.title}</p>
                      <p className="truncate text-[10px] text-ink-3">
                        @{item.channel}
                      </p>
                    </div>
                  </Link>
                ))}
              </div>
            )}
          </div>
        </section>
      </div>
    </div>
  );
}
