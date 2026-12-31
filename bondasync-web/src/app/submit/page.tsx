import type { Metadata } from "next";
import Link from "next/link";
import { ArrowLeft } from "lucide-react";
import { SiteFooter } from "@/components/SiteFooter";
import { SiteHeader } from "@/components/SiteHeader";
import { SubmitChannelForm } from "@/components/SubmitChannelForm";

export const metadata: Metadata = {
  title: "Add Your Telegram Channel Free — HuluTera",
  description:
    "List your public Ethiopian Telegram shop on HuluTera for free. Get a searchable web storefront across Addis Ababa, Hawassa, Harar, Adama, Bahir Dar, and Dire Dawa.",
};

export default function SubmitChannelPage() {
  return (
    <div className="min-h-dvh bg-canvas text-ink">
      <SiteHeader compact />
      <main id="main-content" className="mx-auto max-w-6xl px-4 py-6 sm:px-6 sm:py-10">
        <Link
          href="/"
          className="inline-flex min-h-11 items-center gap-1.5 text-xs font-semibold text-ink-2 transition-colors hover:text-ink"
        >
          <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
          Back to HuluTera
        </Link>

        <div className="mt-3">
          <SubmitChannelForm />
        </div>
      </main>
      <SiteFooter />
    </div>
  );
}
