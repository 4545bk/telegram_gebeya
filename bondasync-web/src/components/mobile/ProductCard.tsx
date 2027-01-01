"use client";

import Image from "next/image";
import Link from "next/link";
import { useLanguage } from "../LanguageProvider";
import type { CardProduct } from "./types";

export function formatMobilePrice(
  price: number | null,
  priceOnRequestLabel: string
): string {
  return price == null
    ? priceOnRequestLabel
    : `${price.toLocaleString("en-US")} ETB`;
}

export function MobileProductCard({
  p,
  priority = false,
}: {
  p: CardProduct;
  priority?: boolean;
}) {
  const { locale, t } = useLanguage();

  return (
    <Link href={p.href} className="block min-w-0">
      <div className="relative h-[186px] overflow-hidden rounded-[14px] bg-surface-2">
        {p.image ? (
          <Image
            src={p.image}
            alt={p.title}
            fill
            sizes="50vw"
            priority={priority}
            className="object-cover"
          />
        ) : (
          <span className="flex h-full items-center justify-center text-xs text-ink-3">
            {locale === "am" ? "ምስል የለም" : "No photo"}
          </span>
        )}
      </div>
      {/* Never truncate a price */}
      <p className="mt-1.5 break-words text-base font-bold tabular-nums leading-tight text-ink">
        {formatMobilePrice(p.price, t("priceOnRequest"))}
      </p>
      <p className="line-clamp-2 text-[13px] leading-snug text-ink">{p.title}</p>
      <p className="mt-0.5 truncate text-[11px] text-ink-2" translate="no">
        {p.shop}
      </p>
    </Link>
  );
}
