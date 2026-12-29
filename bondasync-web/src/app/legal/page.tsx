import Link from "next/link";
import { ArrowLeft, ShieldCheck } from "lucide-react";

export const metadata = {
  title: "Privacy & Storefront Removal Policy — Telegram Gebeya",
};

export default function LegalPage() {
  return (
    <div className="min-h-screen bg-[#fafaf8]">
      <main className="mx-auto max-w-3xl px-4 py-10 sm:px-6">
        <Link
          href="/"
          className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#64635e] transition hover:text-[#111110]"
        >
          <ArrowLeft className="h-3.5 w-3.5" />
          Back to Telegram Gebeya
        </Link>

        <div className="mt-6 rounded-2xl border border-[#e7e5df] bg-white p-6 sm:p-8">
          <div className="inline-flex items-center gap-2 rounded-full bg-teal-50 px-3 py-1 text-xs font-bold text-teal-800">
            <ShieldCheck className="h-3.5 w-3.5" />
            Trust, Privacy &amp; Merchant Control
          </div>

          <h1 className="mt-4 text-2xl font-extrabold tracking-tight text-[#111110]">
            Privacy &amp; Storefront Policy
          </h1>

          <div className="mt-6 space-y-5 text-sm leading-relaxed text-[#4a4945]">
            <section>
              <h2 className="text-base font-bold text-[#111110]">
                1. Public Business Channels Only
              </h2>
              <p className="mt-1">
                Telegram Gebeya indexes publicly accessible Ethiopian business
                channels across all categories (electronics, phones, fashion,
                shoes, furniture, cosmetics, cars, and more) to help local shoppers
                filter items by price, category, and availability. We never access
                private channels, private groups, or personal buyer profiles.
              </p>
            </section>

            <section>
              <h2 className="text-base font-bold text-[#111110]">
                2. Zero AI Model Training
              </h2>
              <p className="mt-1">
                Public post captions and photos are processed strictly to structure
                listing metadata (title, category, size, price, availability) for
                search. We never use merchant posts to train AI/ML models.
              </p>
            </section>

            <section>
              <h2 className="text-base font-bold text-[#111110]">
                3. One-Click Store Removal &amp; Claiming
              </h2>
              <p className="mt-1">
                Every auto-generated storefront includes a prominent{" "}
                <strong>Claim / Remove Store</strong> button. Shop owners can
                immediately remove their store from Telegram Gebeya or claim it for
                free to connect the official Telegram Bot API for real-time updates
                and one-tap sold controls.
              </p>
            </section>

            <section>
              <h2 className="text-base font-bold text-[#111110]">
                4. Direct Merchant Transactions
              </h2>
              <p className="mt-1">
                Telegram Gebeya links shoppers directly back to the merchant&apos;s
                original Telegram post. Always confirm item availability and
                delivery details directly with the seller before sending payment.
              </p>
            </section>
          </div>
        </div>
      </main>
    </div>
  );
}
