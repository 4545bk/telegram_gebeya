import type { Metadata } from "next";
import Link from "next/link";
import { ArrowLeft, MapPin } from "lucide-react";
import { EthiopiaMapView, type MapSpotSummary } from "@/components/EthiopiaMapView";
import { SiteFooter } from "@/components/SiteFooter";
import { SiteHeader } from "@/components/SiteHeader";
import { loadCatalog } from "@/lib/listings";
import { ETHIOPIA_MAP_SPOTS, matchItemMapSpot } from "@/lib/neighborhood-coords";

export const revalidate = 120;

export const metadata: Metadata = {
  title: "Ethiopia Marketplace Map — Bole, CMC, Hawassa, Adama | HuluTera",
  description:
    "Explore verified Ethiopian Telegram shops, apartments for rent, cars, and phones by Addis Ababa neighborhood and regional city on HuluTera's free OpenStreetMap view.",
};

export default async function EthiopiaMapPage() {
  const { items } = await loadCatalog();

  const summaries: Record<string, MapSpotSummary> = {};
  for (const spot of ETHIOPIA_MAP_SPOTS) {
    summaries[spot.slug] = {
      slug: spot.slug,
      total: 0,
      realEstateCount: 0,
      carsCount: 0,
      phonesCount: 0,
      sampleItems: [],
    };
  }

  for (const item of items) {
    if (item.status !== "available") continue;
    const spot = matchItemMapSpot(item);
    if (!spot) continue;
    const bucket = summaries[spot.slug];
    if (!bucket) continue;

    bucket.total += 1;
    if (item.postType === "real_estate") bucket.realEstateCount += 1;
    if (item.category === "cars") bucket.carsCount += 1;
    if (item.category === "phones") bucket.phonesCount += 1;

    if (bucket.sampleItems.length < 18) {
      bucket.sampleItems.push({
        channel: item.channel,
        messageId: item.messageId,
        title: item.title,
        priceETB: item.priceETB,
        category: item.category,
        postType: item.postType ?? "product",
        image: item.images[0] ?? null,
      });
    }
  }

  return (
    <div className="min-h-dvh bg-canvas text-ink">
      <SiteHeader compact />

      <section className="border-b border-line bg-surface">
        <div className="mx-auto max-w-[1680px] px-4 py-5 sm:px-6 sm:py-7">
          <Link
            href="/"
            className="inline-flex min-h-10 items-center gap-1.5 text-xs font-semibold text-ink-2 hover:text-ink"
          >
            <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
            Back to HuluTera
          </Link>
          <div className="mt-2 flex flex-wrap items-center gap-2">
            <span className="inline-flex items-center gap-1 rounded-full bg-accent-soft px-3 py-1 text-xs font-semibold text-accent">
              <MapPin className="h-3.5 w-3.5" aria-hidden="true" />
              All Ethiopia Map Discovery
            </span>
          </div>
          <h1 className="mt-2 font-display text-2xl font-bold tracking-tight text-ink sm:text-3xl">
            Browse Ethiopia by Neighborhood &amp; City
          </h1>
          <p className="mt-1 max-w-2xl text-sm text-ink-2">
            Tap any Addis Ababa neighborhood (Bole, CMC, Ayat, Megenagna, Piassa, Kazanchis, Sarbet, Gerji) or regional city to inspect live Telegram listings near you.
          </p>
        </div>
      </section>

      <main
        id="main-content"
        className="mx-auto max-w-[1680px] px-4 pb-24 pt-6 sm:px-6 md:pb-12"
      >
        <EthiopiaMapView summaries={summaries} />
      </main>

      <SiteFooter />
    </div>
  );
}
