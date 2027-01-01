import type { Metadata } from "next";
import { ShopDirectoryClient } from "@/components/ShopDirectoryClient";
import { ShopsDirectoryHeader } from "@/components/ShopsDirectoryHeader";
import { SiteFooter } from "@/components/SiteFooter";
import { SiteHeader } from "@/components/SiteHeader";
import {
  filterShoppingShops,
  loadCatalog,
  type Category,
} from "@/lib/listings";

export const revalidate = 60;

export const metadata: Metadata = {
  title: "Ethiopian Telegram Shops Directory — Active Storefronts | HuluTera",
  description:
    "Browse active Ethiopian Telegram shops across Addis Ababa, Hawassa, Adama, Harar, Bahir Dar, and Dire Dawa. Filter by city, category, and trust score on HuluTera.",
};

export default async function ShopsDirectoryPage() {
  const { shops: allShops, items } = await loadCatalog();
  const shops = filterShoppingShops(allShops, items);
  const allowedChannels = new Set(shops.map((s) => s.channel));

  // Compute top categories only for active shopping channels (excludes job/event channels cleanly)
  const catCounts = new Map<string, Map<Category, number>>();
  for (const item of items) {
    if (!allowedChannels.has(item.channel)) continue;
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

      <ShopsDirectoryHeader shopCount={shops.length} />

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
