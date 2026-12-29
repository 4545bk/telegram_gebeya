import Link from "next/link";
import { ArrowUpRight, Database, Radio, Sparkles, Store } from "lucide-react";
import { CatalogBrowser } from "@/components/CatalogBrowser";
import { loadCatalog } from "@/lib/listings";

export const dynamic = "force-dynamic";

export default async function HomePage() {
  const { items, shops, dataSource, dbError } = await loadCatalog();
  const aiCount = items.filter((i) => i.aiExtracted).length;
  const availableCount = items.filter((i) => i.status === "available").length;

  return (
    <div className="min-h-screen bg-[#fafaf8]">
      {/* Top Navigation */}
      <header className="sticky top-0 z-30 border-b border-[#e7e5df] bg-[#fafaf8]/90 backdrop-blur-md">
        <div className="mx-auto flex max-w-7xl items-center justify-between px-4 py-3.5 sm:px-6">
          <Link href="/" className="flex items-center gap-2.5">
            <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-[#111110] text-sm font-black tracking-tight text-white">
              TG
            </div>
            <div>
              <span className="text-base font-extrabold tracking-tight text-[#111110]">
                Telegram Gebeya
              </span>
              <span className="ml-2 hidden rounded-full bg-teal-50 px-2 py-0.5 text-[11px] font-bold text-teal-800 sm:inline-block">
                All Categories
              </span>
            </div>
          </Link>

          <div className="flex items-center gap-2 text-xs font-semibold">
            <span className="inline-flex items-center gap-1.5 rounded-full border border-[#e7e5df] bg-white px-3 py-1.5 text-[#3b3a36]">
              <Radio className="h-3.5 w-3.5 text-emerald-600" />
              {shops.length} Shops · {availableCount} Available
            </span>
            <span className="hidden items-center gap-1 rounded-full border border-[#e7e5df] bg-white px-3 py-1.5 text-[#575651] md:inline-flex">
              <Sparkles className="h-3.5 w-3.5 text-teal-700" />
              {aiCount > 0 ? `Gemini AI (${aiCount})` : "Scrape Mode"}
            </span>
            <span className="hidden items-center gap-1 rounded-full border border-[#e7e5df] bg-white px-3 py-1.5 text-[#575651] lg:inline-flex">
              <Database className="h-3.5 w-3.5 text-teal-700" />
              {dataSource === "mongodb" ? "MongoDB Atlas" : "Local JSON"}
            </span>
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-7xl px-4 py-7 sm:px-6 sm:py-10">
        {/* Compact Hero */}
        <section className="mb-8 flex flex-col justify-between gap-4 md:flex-row md:items-end">
          <div className="max-w-2xl">
            <p className="text-xs font-bold uppercase tracking-widest text-teal-700">
              Ethiopia&apos;s Unified Telegram-to-Web Marketplace
            </p>
            <h1 className="mt-2 text-3xl font-extrabold tracking-tight text-[#111110] sm:text-4xl">
              Search Ethiopia&apos;s Telegram shops in one place.
            </h1>
            <p className="mt-2 text-sm leading-relaxed text-[#575651] sm:text-base">
              Phones, electronics, fashion, shoes, furniture, cosmetics, and more —
              auto-synced from public Ethiopian Telegram channels with instant price,
              category, size, and availability filters.
            </p>
          </div>
        </section>

        {/* Synced Storefront Cards */}
        {shops.length > 0 && (
          <section className="mb-8">
            <div className="mb-3 flex items-center justify-between">
              <h2 className="inline-flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-[#64635e]">
                <Store className="h-3.5 w-3.5" />
                Auto-Synced Telegram Storefronts ({shops.length})
              </h2>
            </div>

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
              {shops.map((shop) => (
                <Link
                  key={shop.channel}
                  href={`/s/${shop.channel}`}
                  className="group flex items-center gap-3.5 rounded-2xl border border-[#e7e5df] bg-white p-3 transition hover:border-teal-600 hover:shadow-sm"
                >
                  <div className="h-14 w-14 shrink-0 overflow-hidden rounded-xl bg-[#f0eee9]">
                    {shop.previewImage ? (
                      <img
                        src={shop.previewImage}
                        alt={shop.name}
                        referrerPolicy="no-referrer"
                        className="h-full w-full object-cover transition group-hover:scale-105"
                      />
                    ) : (
                      <div className="flex h-full w-full items-center justify-center text-sm font-bold text-[#64635e]">
                        {shop.channel.slice(0, 2).toUpperCase()}
                      </div>
                    )}
                  </div>

                  <div className="min-w-0 flex-1">
                    <div className="flex items-center justify-between gap-1">
                      <p className="truncate text-sm font-bold text-[#111110] group-hover:text-teal-700">
                        @{shop.channel}
                      </p>
                      <ArrowUpRight className="h-4 w-4 shrink-0 text-[#8c8a84] transition group-hover:translate-x-0.5 group-hover:-translate-y-0.5 group-hover:text-teal-700" />
                    </div>
                    <p className="mt-0.5 text-xs text-[#64635e]">
                      {shop.availableCount} available · {shop.soldCount} sold
                    </p>
                    <p className="mt-0.5 text-[11px] font-semibold text-[#3b3a36]">
                      {shop.minPriceETB !== null && shop.maxPriceETB !== null
                        ? shop.minPriceETB === shop.maxPriceETB
                          ? `${shop.minPriceETB.toLocaleString("en-US")} ETB`
                          : `${shop.minPriceETB.toLocaleString("en-US")} – ${shop.maxPriceETB.toLocaleString("en-US")} ETB`
                        : "Check Telegram"}
                    </p>
                  </div>
                </Link>
              ))}
            </div>
          </section>
        )}

        {/* Global Searchable Catalog */}
        {dbError ? (
          <div className="rounded-2xl border border-rose-200 bg-rose-50 p-6 text-sm text-rose-900">
            <h2 className="text-base font-bold">Database connection issue</h2>
            <p className="mt-1">
              Check your <code className="font-semibold">MONGODB_URI</code> and{" "}
              <code className="font-semibold">MONGODB_DB</code> environment variables
              in Vercel and confirm Atlas Network Access allows{" "}
              <code className="font-semibold">0.0.0.0/0</code>.
            </p>
            <p className="mt-2 font-mono text-xs text-rose-700">{dbError}</p>
          </div>
        ) : items.length === 0 ? (
          <div className="rounded-2xl border border-dashed border-[#d9d7cf] bg-white p-10 text-center">
            <h2 className="text-lg font-bold text-[#111110]">
              No synced listings found yet
            </h2>
            <p className="mt-2 text-sm text-[#64635e]">
              Run{" "}
              <code className="rounded bg-[#f0eee9] px-2 py-0.5 font-semibold text-[#111110]">
                bun run index.ts
              </code>{" "}
              inside{" "}
              <code className="rounded bg-[#f0eee9] px-2 py-0.5 font-semibold text-[#111110]">
                bondasync-ingest/
              </code>{" "}
              and refresh this page.
            </p>
          </div>
        ) : (
          <CatalogBrowser items={items} showShopFilter />
        )}
      </main>

      <footer className="mt-14 border-t border-[#e7e5df] bg-white">
        <div className="mx-auto flex max-w-7xl flex-col items-center justify-between gap-3 px-4 py-6 text-xs text-[#64635e] sm:flex-row sm:px-6">
          <p>
            Telegram Gebeya indexes public Ethiopian business Telegram channels
            only. Sellers can claim or remove their storefront anytime.
          </p>
          <Link
            href="/legal"
            className="font-semibold text-[#111110] hover:text-teal-700 hover:underline"
          >
            Privacy &amp; Store Removal Policy
          </Link>
        </div>
      </footer>
    </div>
  );
}
