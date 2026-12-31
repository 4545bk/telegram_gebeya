"use client";

import Link from "next/link";
import { useState } from "react";
import {
  ArrowRight,
  CheckCircle2,
  Loader2,
  MapPin,
  Send,
  ShieldCheck,
  Sparkles,
  Store,
} from "lucide-react";
import { ETHIOPIAN_CITIES } from "@/lib/cities";
import { useLanguage } from "./LanguageProvider";

interface SubmitResult {
  alreadyIndexed: boolean;
  channel: string;
  name: string;
  storefrontUrl: string;
  postCount?: number;
}

export function SubmitChannelForm() {
  const { locale } = useLanguage();
  const [channel, setChannel] = useState("");
  const [city, setCity] = useState("Addis Ababa");
  const [sector, setSector] = useState("product");
  const [contact, setContact] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState<SubmitResult | null>(null);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (busy || !channel.trim()) return;
    setBusy(true);
    setError(null);
    setResult(null);

    try {
      const res = await fetch("/api/shops/submit", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          channel: channel.trim(),
          city,
          sector,
          contact: contact.trim() || undefined,
        }),
      });
      const data = (await res.json()) as {
        ok?: boolean;
        error?: string;
        alreadyIndexed?: boolean;
        channel?: string;
        name?: string;
        storefrontUrl?: string;
        postCount?: number;
      };
      if (!res.ok || !data.ok || !data.channel) {
        setError(data.error ?? "Could not submit channel. Please check the handle.");
        return;
      }
      setResult({
        alreadyIndexed: Boolean(data.alreadyIndexed),
        channel: data.channel,
        name: data.name ?? `@${data.channel}`,
        storefrontUrl: data.storefrontUrl ?? `/s/${data.channel}`,
        postCount: data.postCount,
      });
      setChannel("");
      setContact("");
    } catch {
      setError("Network error while verifying your Telegram channel. Please try again.");
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
      {/* Main Form */}
      <section className="rounded-3xl border border-line bg-surface p-6 shadow-card sm:p-8 lg:col-span-7">
        <div className="inline-flex items-center gap-1.5 rounded-full bg-accent-soft px-3 py-1 text-xs font-semibold text-accent">
          <Sparkles className="h-3.5 w-3.5" aria-hidden="true" />
          <span>
            {locale === "am" ? "ነጻ የሱቅ ምዝገባ" : "100% Free Storefront Listing"}
          </span>
        </div>

        <h1 className="mt-3 text-balance font-display text-2xl font-bold tracking-tight text-ink sm:text-3xl">
          {locale === "am"
            ? "የቴሌግራም ቻናልዎን ወደ ሁሉ ተራ ያስገቡ"
            : "Add your Telegram channel to HuluTera"}
        </h1>
        <p className="mt-2 text-sm leading-relaxed text-ink-2">
          {locale === "am"
            ? "የሕዝብ የቴሌግራም ሱቅዎን በሰከንዶች ውስጥ ወደ ድረ-ገጽ ሱቅ ይቀይሩት። ገዢዎች በዋጋ፣ በከተማ እና በምድብ አግኝተው በቀጥታ በቴሌግራም ያናግሩዎታል።"
            : "Turn your public Ethiopian Telegram channel into a searchable web storefront in seconds. Buyers filter by price, city, and size — and message you directly on Telegram with zero commission."}
        </p>

        {result ? (
          <div className="ios-enter mt-6 rounded-2xl border border-accent/30 bg-accent-soft/60 p-5">
            <div className="flex items-start gap-3">
              <CheckCircle2
                className="mt-0.5 h-5 w-5 shrink-0 text-accent"
                aria-hidden="true"
              />
              <div className="min-w-0 flex-1">
                <h2 className="font-display text-base font-bold text-ink">
                  {result.alreadyIndexed
                    ? `@${result.channel} is already live on HuluTera!`
                    : `@${result.channel} verified & queued for auto-sync!`}
                </h2>
                <p className="mt-1 text-xs leading-relaxed text-ink-2">
                  {result.alreadyIndexed
                    ? "Your storefront is already live and synced. Share the link below in your TikTok, Instagram, or Telegram bio!"
                    : `We verified ${result.name} (${result.postCount ?? 0} recent public posts found) and added it to our priority sync queue. Your listings will appear automatically within ~30 minutes.`}
                </p>

                <div className="mt-4 flex flex-wrap items-center gap-2.5">
                  <Link
                    href={result.storefrontUrl}
                    className="inline-flex min-h-11 items-center gap-1.5 rounded-full bg-accent px-5 text-xs font-semibold text-accent-ink transition-colors hover:bg-accent-hover"
                  >
                    <Store className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>Open /s/{result.channel}</span>
                    <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
                  </Link>
                  <Link
                    href="/merchant"
                    className="inline-flex min-h-11 items-center gap-1.5 rounded-full border border-line bg-surface px-4 text-xs font-semibold text-ink transition-colors hover:border-line-strong"
                  >
                    Manage in Merchant OS
                  </Link>
                  <button
                    type="button"
                    onClick={() => setResult(null)}
                    className="inline-flex min-h-11 items-center px-3 text-xs font-semibold text-accent hover:underline"
                  >
                    Submit another channel
                  </button>
                </div>
              </div>
            </div>
          </div>
        ) : (
          <form onSubmit={(e) => void handleSubmit(e)} className="mt-6 space-y-4">
            <div>
              <label
                htmlFor="submit-channel"
                className="block text-xs font-semibold text-ink"
              >
                {locale === "am"
                  ? "የቴሌግራም ቻናል ስም ወይም ሊንክ"
                  : "Public Telegram channel username or link"}
              </label>
              <input
                id="submit-channel"
                name="channel"
                type="text"
                required
                placeholder="@yourshop or https://t.me/yourshop"
                value={channel}
                onChange={(e) => setChannel(e.target.value)}
                className="mt-1.5 min-h-12 w-full rounded-xl border border-line bg-surface-2 px-3.5 text-sm text-ink placeholder:text-ink-3 focus:border-accent focus:bg-surface focus:outline-none"
              />
            </div>

            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <div>
                <label
                  htmlFor="submit-city"
                  className="block text-xs font-semibold text-ink"
                >
                  {locale === "am" ? "ከተማ" : "Primary Ethiopian city"}
                </label>
                <div className="relative mt-1.5">
                  <MapPin
                    className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-accent"
                    aria-hidden="true"
                  />
                  <select
                    id="submit-city"
                    value={city}
                    onChange={(e) => setCity(e.target.value)}
                    className="min-h-12 w-full rounded-xl border border-line bg-surface-2 pl-10 pr-3.5 text-sm text-ink focus:border-accent focus:bg-surface focus:outline-none"
                  >
                    {ETHIOPIAN_CITIES.map((c) => (
                      <option key={c.slug} value={c.name}>
                        {locale === "am" ? `${c.am} (${c.name})` : `${c.name} · ${c.am}`}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div>
                <label
                  htmlFor="submit-sector"
                  className="block text-xs font-semibold text-ink"
                >
                  {locale === "am" ? "የንግድ ዘርፍ" : "Channel category / sector"}
                </label>
                <select
                  id="submit-sector"
                  value={sector}
                  onChange={(e) => setSector(e.target.value)}
                  className="mt-1.5 min-h-12 w-full rounded-xl border border-line bg-surface-2 px-3.5 text-sm text-ink focus:border-accent focus:bg-surface focus:outline-none"
                >
                  <option value="product">Shopping (Phones, Cars, Fashion, Bonda, Home)</option>
                  <option value="real_estate">Real Estate &amp; Rentals</option>
                  <option value="job">Jobs &amp; Vacancies</option>
                  <option value="opportunity">Scholarships &amp; Opportunities</option>
                  <option value="service">Services &amp; Freelance</option>
                  <option value="fitness">Fitness &amp; Gym</option>
                  <option value="education">Courses &amp; Education</option>
                  <option value="event">Events &amp; Tickets</option>
                </select>
              </div>
            </div>

            <div>
              <label
                htmlFor="submit-contact"
                className="block text-xs font-semibold text-ink"
              >
                {locale === "am"
                  ? "የባለቤት ቴሌግራም ወይም ስልክ (አማራጭ)"
                  : "Owner Telegram @username or phone (optional)"}
              </label>
              <input
                id="submit-contact"
                name="contact"
                type="text"
                placeholder="@ownerhandle or 09..."
                value={contact}
                onChange={(e) => setContact(e.target.value)}
                className="mt-1.5 min-h-12 w-full rounded-xl border border-line bg-surface-2 px-3.5 text-sm text-ink placeholder:text-ink-3 focus:border-accent focus:bg-surface focus:outline-none"
              />
            </div>

            {error && (
              <div
                role="alert"
                className="rounded-xl border border-danger/30 bg-danger-soft px-4 py-3 text-xs font-medium text-danger"
              >
                {error}
              </div>
            )}

            <button
              type="submit"
              disabled={busy || !channel.trim()}
              className="ios-press inline-flex min-h-12 w-full items-center justify-center gap-2 rounded-full bg-accent px-6 text-sm font-semibold text-accent-ink transition-colors hover:bg-accent-hover disabled:opacity-60"
            >
              {busy ? (
                <>
                  <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
                  <span>Verifying public channel on Telegram…</span>
                </>
              ) : (
                <>
                  <Send className="h-4 w-4" aria-hidden="true" />
                  <span>
                    {locale === "am"
                      ? "ቻናሉን አረጋግጥ እና አስገባ"
                      : "Verify & Add Channel Free"}
                  </span>
                </>
              )}
            </button>
          </form>
        )}
      </section>

      {/* Side Value Props */}
      <aside className="space-y-4 lg:col-span-5">
        <div className="rounded-3xl border border-line bg-surface p-6">
          <h2 className="font-display text-base font-bold text-ink">
            Why Ethiopian sellers list on HuluTera
          </h2>
          <ul className="mt-4 space-y-3.5 text-xs leading-relaxed text-ink-2">
            <li className="flex items-start gap-2.5">
              <Store className="mt-0.5 h-4 w-4 shrink-0 text-accent" aria-hidden="true" />
              <span>
                <strong className="text-ink">Instant TikTok-bio web storefront:</strong>{" "}
                Get your own searchable <code className="rounded bg-surface-2 px-1 py-0.5 text-ink">hulutera.com/s/yourshop</code> link where customers filter by price, size, and availability.
              </span>
            </li>
            <li className="flex items-start gap-2.5">
              <MapPin className="mt-0.5 h-4 w-4 shrink-0 text-accent" aria-hidden="true" />
              <span>
                <strong className="text-ink">Local-first discovery across 12 cities:</strong>{" "}
                Buyers in Addis Ababa, Hawassa, Harar, Adama, Bahir Dar, and Dire Dawa see shops in their own city first.
              </span>
            </li>
            <li className="flex items-start gap-2.5">
              <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0 text-accent" aria-hidden="true" />
              <span>
                <strong className="text-ink">Zero commission &amp; full control:</strong>{" "}
                Every product links directly back to your Telegram channel. Claim your store for instant Merchant OS editing or remove it anytime.
              </span>
            </li>
          </ul>
        </div>

        <div className="rounded-3xl border border-line bg-surface-2/70 p-5 text-xs text-ink-2">
          <p className="font-semibold text-ink">Running an open Buy/Sell Telegram Group?</p>
          <p className="mt-1.5 leading-relaxed">
            Add <strong className="text-accent">@HuluTeraBot</strong> to your public Buy/Sell supergroup and we will automatically index real sell posts with prices while filtering out casual chat and spam.
          </p>
        </div>
      </aside>
    </div>
  );
}
