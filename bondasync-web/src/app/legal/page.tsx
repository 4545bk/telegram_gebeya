import Link from "next/link";
import { ArrowLeft, ShieldCheck } from "lucide-react";

export const metadata = {
  title: "Privacy & Storefront Removal Policy — Telegram Gebeya",
};

export default function LegalPage() {
  return (
    <div className="min-h-dvh bg-canvas pt-[var(--safe-top)] text-ink">
      <main id="main-content" className="mx-auto max-w-3xl px-4 py-8 sm:px-6 sm:py-12">
        <Link
          href="/"
          className="inline-flex min-h-11 items-center gap-1.5 text-xs font-semibold text-ink-2 transition-colors hover:text-ink"
        >
          <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
          Back to Telegram Gebeya
        </Link>

        <article className="mt-4 rounded-2xl border border-line bg-surface p-6 sm:p-8">
          <div className="inline-flex items-center gap-2 rounded-full bg-accent-soft px-3 py-1 text-xs font-semibold text-accent">
            <ShieldCheck className="h-3.5 w-3.5" aria-hidden="true" />
            Trust, privacy &amp; merchant control
          </div>

          <h1 className="mt-4 text-balance font-display text-2xl font-semibold tracking-tight text-ink sm:text-3xl">
            Privacy &amp; storefront policy
          </h1>

          <div className="mt-6 space-y-5 text-sm leading-relaxed text-ink-2">
            <section>
              <h2 className="font-display text-base font-semibold text-ink">
                1. Public business channels only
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
              <h2 className="font-display text-base font-semibold text-ink">
                2. Zero AI model training
              </h2>
              <p className="mt-1">
                Public post captions and photos are processed strictly to structure
                listing metadata (title, category, size, price, availability) for
                search. We never use merchant posts to train AI/ML models.
              </p>
            </section>

            <section>
              <h2 className="font-display text-base font-semibold text-ink">
                3. One-click store removal &amp; claiming
              </h2>
              <p className="mt-1">
                Every auto-generated storefront includes a prominent{" "}
                <strong className="font-semibold text-ink">
                  Claim / remove store
                </strong>{" "}
                button. Shop owners can immediately remove their store from Telegram
                Gebeya or claim it for free to connect the official Telegram Bot
                API for real-time updates and one-tap sold controls.
              </p>
            </section>

            <section>
              <h2 className="font-display text-base font-semibold text-ink">
                4. Direct merchant transactions
              </h2>
              <p className="mt-1">
                Telegram Gebeya links shoppers directly back to the merchant&apos;s
                original Telegram post. Always confirm item availability and
                delivery details directly with the seller before sending payment.
              </p>
            </section>
          </div>
        </article>
      </main>
    </div>
  );
}
