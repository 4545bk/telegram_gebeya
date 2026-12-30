"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { Flame, Home, LayoutGrid, Store } from "lucide-react";
import { useLanguage } from "./LanguageProvider";

export function MobileTabBar() {
  const path = usePathname();
  const { t } = useLanguage();

  if (path.startsWith("/p/") || path.startsWith("/admin")) return null;

  const tabs = [
    { href: "/", label: t("tabHome"), Icon: Home },
    { href: "/#catalog-section", label: t("tabCategories"), Icon: LayoutGrid },
    { href: "/trending", label: t("tabDeals"), Icon: Flame },
    { href: "/merchant", label: t("tabSell"), Icon: Store },
  ];

  return (
    <nav
      aria-label="Main"
      className="fixed inset-x-0 bottom-0 z-30 grid grid-cols-4 border-t border-line bg-surface pb-[var(--safe-bottom)] lg:hidden"
    >
      {tabs.map(({ href, label, Icon }) => (
        <Link
          key={href}
          href={href}
          aria-current={path === href ? "page" : undefined}
          className="ios-press flex min-h-14 flex-col items-center justify-center gap-0.5 text-[11px] font-medium text-ink-2 transition-colors aria-[current=page]:font-semibold aria-[current=page]:text-accent"
        >
          <Icon className="h-5 w-5" aria-hidden="true" />
          <span>{label}</span>
        </Link>
      ))}
    </nav>
  );
}
