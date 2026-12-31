import type { Metadata } from "next";
import Link from "next/link";
import { ArrowLeft, PlusCircle, Store } from "lucide-react";
import { ShopDirectoryClient } from "@/components/ShopDirectoryClient";
import { SiteFooter } from "@/components/SiteFooter";
import { SiteHeader } from "@/components/SiteHeader";
import { loadCatalog, type Category } from "@/lib/listings";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Ethiopian Telegram Shops Directory — Verified Storefronts | HuluTera",
  description:
    "Browse every verified Ethiopian Telegram shop across Addis Ababa, Hawassa, Adama, Harar, Bahir Dar, and Dire Dawa. Filter by city, category, and trust score on HuluTera.",
};

export default async function ShopsDirectoryPage() {
  const { shops, items } = await loadCatalog();

  // Compute top categories per shop cleanly from warm in-memory catalog
  const catCounts = new Map<string, Map<Category, number>>();
  for (const item of items) {
    let map = catCounts.get(item.channel);
    if (!map) {
      map = new Map<Category, number>();
      catCounts.set(item.channel, map);
    }
    map.set(item.category, (map.get(item.category) ?? 0) + 1);
  }

  const shopCategories: Record<string, Category[]> = {};
  for (const [channel, map] of catCounts.entries()) {
    shopCategories[channel] = Array.from(map.entries())
      .sort((a, b) => b[1] - a[1])
      .map(([cat]) => cat);
  }

  return (
    <div className="min-h-dvh bg-canvas text-ink">
      <SiteHeader />

      <section className="border-b border-line bg-surface">
        <div className="mx-auto max-w-[1680px] px-4 py-5 sm:px-6 sm:py-7">
          <Link
            href="/"
            className="inline-flex min-h-11 items-center gap-1.5 text-xs font-semibold text-ink-2 transition-colors hover:text-ink"
          >
            <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
            Back to HuluTera
          </Link>

          <div className="mt-2 flex flex-col justify-between gap-4 md:flex-row md:items-end">
            <div>
              <div className="inline-flex items-center gap-1.5 rounded-full bg-accent-soft px-3 py-1 text-xs font-semibold text-accent">
                <Store className="h-3.5 w-3.5" aria-hidden="true" />
                <span>{shops.length} Live Ethiopian Storefronts</span>
              </div>
              <h1 className="mt-2.5 font-display text-2xl font-bold tracking-tight text-ink sm:text-3xl">
                Verified Ethiopian Telegram Shops
              </h1>
              <p className="mt-1.5 max-w-2xl text-sm text-ink-2">
                Discover trusted Telegram channels across Addis Ababa, Hawassa, Adama,
                Harar, Bahir Dar, and Dire Dawa — ranked by active inventory and trust score.
              </p>
            </div>

            <Link
              href="/submit"
              className="inline-flex min-h-11 shrink-0 items-center justify-center gap-1.5 rounded-full bg-accent px-5 text-xs font-semibold text-accent-ink transition-colors hover:bg-accent-hover"
            >
              <PlusCircle className="h-4 w-4" aria-hidden="true" />
              <span>Add Your Telegram Channel</span>
            </Link>
          </div>
        </div>
      </section>

      <main
        id="main-content"
        className="mx-auto max-w-[1680px] px-4 pb-24 pt-6 sm:px-6 md:pb-12"
      >
        <ShopDirectoryClient shops={shops} shopCategories={shopCategories} />
      </main>

      <SiteFooter />
    </div>
  );
}
