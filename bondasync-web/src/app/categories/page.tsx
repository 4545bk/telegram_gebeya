import type { Metadata } from "next";
import { Suspense } from "react";
import { DesktopCategoriesGrid } from "@/components/DesktopCategoriesGrid";
import { SiteFooter } from "@/components/SiteFooter";
import { SiteHeader } from "@/components/SiteHeader";
import { MobileCategories } from "@/components/mobile/MobileCategories";
import { buildMobileCategoryStats } from "@/lib/categories";
import { loadCatalog } from "@/lib/listings";

export const revalidate = 60;

export const metadata: Metadata = {
  title: "Categories — HuluTera (ሁሉ ተራ)",
  description:
    "Browse phones, fashion, shoes, electronics, cars, home goods, and beauty listings synced live from verified Ethiopian Telegram shops.",
};

export default async function CategoriesPage() {
  const catalog = await loadCatalog();
  const stats = buildMobileCategoryStats(catalog.items);

  return (
    <div className="min-h-dvh bg-canvas text-ink">
      <SiteHeader compact />

      <main id="main-content">
        {/* Mobile 2-pane visual category directory (< 768px) */}
        <Suspense fallback={null}>
          <MobileCategories stats={stats} />
        </Suspense>

        {/* Desktop category directory (>= 768px) */}
        <DesktopCategoriesGrid stats={stats} />
      </main>

      <div className="hidden md:block">
        <SiteFooter />
      </div>
    </div>
  );
}
