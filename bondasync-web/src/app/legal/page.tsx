import Link from "next/link";
import { ArrowLeft, Mail, MessageSquare, ShieldAlert, ShieldCheck } from "lucide-react";

export const metadata = {
  title: "Terms, Shopper Privacy & Storefront Policy — HuluTera",
  description:
    "HuluTera Terms of Use, buyer safety guidance, shopper privacy notice, merchant storefront removal (24h SLA), and official contact channels.",
};

export default function LegalPage() {
  const supportEmail =
    process.env.NEXT_PUBLIC_SUPPORT_EMAIL?.trim() || "support@hulutera.com";
  const botHandle =
    process.env.NEXT_PUBLIC_TELEGRAM_BOT_USERNAME?.trim().replace(/^@+/, "") ||
    "HuluTeraBot";

  return (
    <div className="min-h-dvh bg-canvas pt-[var(--safe-top)] text-ink">
      <main id="main-content" className="mx-auto max-w-3xl px-4 py-8 sm:px-6 sm:py-12">
        <Link
          href="/"
          className="inline-flex min-h-11 items-center gap-1.5 text-xs font-semibold text-ink-2 transition-colors hover:text-ink"
        >
          <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
          Back to HuluTera
        </Link>

        <article className="mt-4 rounded-2xl border border-line bg-surface p-6 sm:p-8">
          <div className="inline-flex items-center gap-2 rounded-full bg-accent-soft px-3 py-1 text-xs font-semibold text-accent">
            <ShieldCheck className="h-3.5 w-3.5" aria-hidden="true" />
            Terms, Privacy &amp; Trust
          </div>

          <h1 className="mt-4 text-balance font-display text-2xl font-semibold tracking-tight text-ink sm:text-3xl">
            Terms of Use, Privacy &amp; Storefront Policy
          </h1>
          <p className="mt-2 text-xs text-ink-3">
            Last updated: January 2027 · Applies to www.hulutera.com and @HuluTeraBot
          </p>

          {/* Buyer Safety Notice */}
          <div className="mt-5 rounded-xl border border-danger/30 bg-danger-soft p-4 text-xs leading-relaxed text-ink">
            <div className="flex items-center gap-1.5 font-bold text-danger">
              <ShieldAlert className="h-4 w-4 shrink-0" aria-hidden="true" />
              <span>Important Buyer Safety Rule</span>
            </div>
            <p className="mt-1 text-ink-2">
              HuluTera is a <strong className="text-ink">search directory only</strong> —
              we do not sell items, hold inventory, guarantee product authenticity, or
              process buyer payments. Always meet in a safe public location and inspect the
              exact item in person before paying via Telebirr, bank transfer, or cash.
              Never send advance deposits to unverified strangers.
            </p>
          </div>

          <div className="mt-6 space-y-6 text-sm leading-relaxed text-ink-2">
            <section>
              <h2 className="font-display text-base font-semibold text-ink">
                1. Terms of Use &amp; Marketplace Role
              </h2>
              <p className="mt-1.5">
                HuluTera indexes publicly accessible Ethiopian Telegram business channels so
                shoppers can search and compare prices across active shops in one place.
                Buying and searching on HuluTera is 100% free with zero buyer commission.
                Every transaction happens directly between buyer and seller on Telegram or
                in person. HuluTera is not responsible for item condition, delivery,
                warranties, or disputes between buyers and sellers.
              </p>
            </section>

            <section>
              <h2 className="font-display text-base font-semibold text-ink">
                2. Meaning of &ldquo;Active Shop&rdquo; vs &ldquo;Claimed Shop&rdquo;
              </h2>
              <ul className="mt-1.5 list-disc space-y-1 pl-5">
                <li>
                  <strong className="text-ink">Active Shop:</strong> A publicly accessible
                  Telegram channel whose recent posts are indexed automatically. Listing on
                  HuluTera does not mean HuluTera physically inspected the seller&apos;s goods.
                </li>
                <li>
                  <strong className="text-ink">Claimed / Verified Merchant:</strong> A shop
                  whose owner explicitly proved channel ownership via{" "}
                  <code className="rounded bg-surface-2 px-1 text-xs">@{botHandle}</code>{" "}
                  and manages their storefront directly.
                </li>
                <li>
                  <strong className="text-ink">Sponsored / Featured:</strong> Paid promotional
                  placement clearly labeled for transparency.
                </li>
              </ul>
            </section>

            <section>
              <h2 className="font-display text-base font-semibold text-ink">
                3. Shopper Privacy Policy
              </h2>
              <p className="mt-1.5">
                We collect the minimum data needed to run a fast, safe marketplace:
              </p>
              <ul className="mt-1.5 list-disc space-y-1 pl-5">
                <li>
                  <strong className="text-ink">No invasive ad trackers or login walls:</strong>{" "}
                  You can browse, search, save items (stored locally in your browser), and
                  compare prices without creating an account.
                </li>
                <li>
                  <strong className="text-ink">Aggregate analytics:</strong> We record
                  anonymized daily view/click counts, search query demand (so we know what
                  shops to add), approximate country/city edge headers, and first-party
                  session UTM campaign tags.
                </li>
                <li>
                  <strong className="text-ink">Optional alerts &amp; reviews:</strong> If you
                  opt into Web Push notifications, Telegram{" "}
                  <code className="rounded bg-surface-2 px-1 text-xs">/alert</code>{" "}
                  messages, or submit a shop review/offer, we store only the fields you
                  explicitly submit. You can unsubscribe from Push or Telegram alerts at any
                  time.
                </li>
              </ul>
            </section>

            <section>
              <h2 className="font-display text-base font-semibold text-ink">
                4. Merchant Photo Rights, AI Policy &amp; 24-Hour Takedown SLA
              </h2>
              <p className="mt-1.5">
                We index only public Telegram channels and never access private groups or
                personal chats. Public listing captions and images are processed strictly to
                enable search and price comparison — never to train third-party AI models.
                We never use an unclaimed shop&apos;s photos in paid external advertisements
                without the owner&apos;s written permission.
              </p>
              <p className="mt-2">
                Every storefront includes a 1-click{" "}
                <strong className="text-ink">Claim / Remove Store</strong> control. Any shop
                owner can remove their storefront immediately or request permanent removal
                into our opt-out blocklist, honored within{" "}
                <strong className="text-ink">24 hours</strong>.
              </p>
            </section>

            <section className="rounded-xl border border-line bg-surface-2 p-4">
              <h2 className="font-display text-base font-semibold text-ink">
                5. Contact, Scam Reports &amp; Takedowns
              </h2>
              <p className="mt-1 text-xs text-ink-2">
                Report a suspected scam, counterfeit item, copyright concern, or privacy
                request anytime:
              </p>
              <div className="mt-3 flex flex-wrap items-center gap-3 text-xs font-semibold">
                <a
                  href={`https://t.me/${botHandle}`}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex min-h-10 items-center gap-1.5 rounded-full bg-accent px-4 text-accent-ink hover:bg-accent-hover"
                >
                  <MessageSquare className="h-3.5 w-3.5" aria-hidden="true" />
                  Telegram: @{botHandle}
                </a>
                <a
                  href={`mailto:${supportEmail}`}
                  className="inline-flex min-h-10 items-center gap-1.5 rounded-full border border-line bg-surface px-4 text-ink hover:border-line-strong"
                >
                  <Mail className="h-3.5 w-3.5 text-accent" aria-hidden="true" />
                  {supportEmail}
                </a>
              </div>
              <p className="mt-2.5 text-[11px] text-ink-3">
                Operating in Addis Ababa, Ethiopia · Scam &amp; takedown response target:
                under 24 hours.
              </p>
            </section>
          </div>
        </article>
      </main>
    </div>
  );
}
