import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowLeft } from "lucide-react";
import { CatalogBrowser } from "@/components/CatalogBrowser";
import { ShopHeaderActions } from "@/components/ShopClaimModal";
import { loadCatalog } from "@/lib/listings";

export const dynamic = "force-dynamic";

interface ShopPageProps {
  params: Promise<{ shop: string }>;
}

export async function generateMetadata({
  params,
}: ShopPageProps): Promise<Metadata> {
  const { shop } = await params;
  const normalizedShop = decodeURIComponent(shop).toLowerCase();
  const { shops } = await loadCatalog(normalizedShop);
  const summary = shops[0];

  if (!summary) {
    return {
      title: `@${normalizedShop} — Telegram Gebeya Storefront`,
    };
  }

  const priceRange =
    summary.minPriceETB !== null && summary.maxPriceETB !== null
      ? ` · ${summary.minPriceETB.toLocaleString("en-US")}–${summary.maxPriceETB.toLocaleString("en-US")} ETB`
      : "";
  const title = `@${summary.channel} — Shop on Telegram Gebeya`;
  const description = `Browse ${summary.availableCount} available items from @${summary.channel}${priceRange}. Filter by price, category, and size on Telegram Gebeya.`;

  return {
    title,
    description,
    openGraph: {
      title,
      description,
      type: "website",
      ...(summary.previewImage ? { images: [{ url: summary.previewImage }] } : {}),
    },
    twitter: {
      card: "summary_large_image",
      title,
      description,
      ...(summary.previewImage ? { images: [summary.previewImage] } : {}),
    },
  };
}

export default async function ShopStorefrontPage({ params }: ShopPageProps) {
  const { shop } = await params;
  const normalizedShop = decodeURIComponent(shop).toLowerCase();

  const { items: shopItems, shops } = await loadCatalog(normalizedShop);
  const summary = shops[0];

  if (shopItems.length === 0 || !summary) {
    notFound();
  }

  return (
    <div className="min-h-screen bg-[#fafaf8]">
      {/* Storefront Header */}
      <header className="border-b border-[#e7e5df] bg-white">
        <div className="mx-auto max-w-7xl px-4 py-5 sm:px-6">
          <Link
            href="/"
            className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#64635e] transition hover:text-[#111110]"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            Back to Telegram Gebeya
          </Link>

          <div className="mt-4 flex flex-col justify-between gap-5 md:flex-row md:items-center">
            <div className="flex items-center gap-4">
              <div className="h-16 w-16 shrink-0 overflow-hidden rounded-2xl border border-[#e7e5df] bg-[#f0eee9]">
                {summary.previewImage ? (
                  <img
                    src={summary.previewImage}
                    alt={summary.name}
                    referrerPolicy="no-referrer"
                    className="h-full w-full object-cover"
                  />
                ) : (
                  <div className="flex h-full w-full items-center justify-center text-lg font-extrabold text-[#575651]">
                    {summary.channel.slice(0, 2).toUpperCase()}
                  </div>
                )}
              </div>

              <div>
                <div className="flex flex-wrap items-center gap-2">
                  <h1 className="text-2xl font-extrabold tracking-tight text-[#111110]">
                    @{summary.channel}
                  </h1>
                  <span className="rounded-full bg-teal-50 px-2.5 py-0.5 text-xs font-bold text-teal-800">
                    {summary.claimed ? "Verified Merchant" : "Auto-Synced Storefront"}
                  </span>
                </div>
                {summary.bio && (
                  <p className="mt-1 line-clamp-2 max-w-xl text-xs text-[#64635e]">
                    {summary.bio}
                  </p>
                )}
                <p className="mt-1 text-sm text-[#575651]">
                  <span className="font-semibold text-[#111110]">
                    {summary.availableCount}
                  </span>{" "}
                  available · {summary.soldCount} sold
                  {summary.minPriceETB !== null && summary.maxPriceETB !== null && (
                    <>
                      {" "}
                      ·{" "}
                      <span className="font-semibold text-[#111110]">
                        {summary.minPriceETB.toLocaleString("en-US")} –{" "}
                        {summary.maxPriceETB.toLocaleString("en-US")} ETB
                      </span>
                    </>
                  )}
                </p>
              </div>
            </div>

            <ShopHeaderActions channel={summary.channel} />
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-7xl px-4 py-7 sm:px-6">
        <CatalogBrowser items={shopItems} showShopFilter={false} />
      </main>

      <footer className="mt-14 border-t border-[#e7e5df] bg-white">
        <div className="mx-auto flex max-w-7xl flex-col items-center justify-between gap-3 px-4 py-6 text-xs text-[#64635e] sm:flex-row sm:px-6">
          <p>
            Storefront powered by Telegram Gebeya. Direct checkout happens with the
            merchant on Telegram.
          </p>
          <Link
            href="/legal"
            className="font-semibold text-[#111110] hover:text-teal-700 hover:underline"
          >
            Privacy &amp; Removal Policy
          </Link>
        </div>
      </footer>
    </div>
  );
}
