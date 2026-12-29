import type { Metadata } from "next";
import { MerchantPortalClient } from "@/components/MerchantPortalClient";
import { SiteFooter } from "@/components/SiteFooter";
import { SiteHeader } from "@/components/SiteHeader";
import { getAuthenticatedMerchantChannel } from "@/lib/merchant-auth";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Merchant OS — Telegram Gebeya",
  description:
    "Manage your Telegram Gebeya storefront, edit prices, mark sold items, pin hero listings, and publish directly to the web.",
  robots: { index: false, follow: false },
};

interface MerchantPageProps {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}

export default async function MerchantPage({ searchParams }: MerchantPageProps) {
  const [channel, sp] = await Promise.all([
    getAuthenticatedMerchantChannel(),
    searchParams,
  ]);
  const rawErr = sp.error;
  const authError = Array.isArray(rawErr) ? (rawErr[0] ?? null) : (rawErr ?? null);
  const botUsername =
    process.env.NEXT_PUBLIC_TELEGRAM_BOT_USERNAME?.trim().replace(/^@/, "") || null;

  return (
    <div className="min-h-dvh bg-canvas text-ink">
      <SiteHeader compact />
      <MerchantPortalClient
        initialChannel={channel}
        authError={authError}
        botUsername={botUsername}
      />
      <SiteFooter />
    </div>
  );
}
