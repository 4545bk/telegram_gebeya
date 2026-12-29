import {
  Briefcase,
  Building2,
  Calendar,
  Dumbbell,
  GraduationCap,
  ShoppingBag,
  Sparkles,
  Wrench,
  type LucideIcon,
} from "lucide-react";
import type { PostType } from "@/lib/listings";

export interface SectorMeta {
  label: string;
  am: string;
  icon: LucideIcon;
  emptyPriceLabel: string;
  ctaLabel: string;
}

export const SECTOR_ORDER: readonly PostType[] = [
  "product",
  "job",
  "opportunity",
  "real_estate",
  "fitness",
  "service",
  "event",
  "education",
] as const;

export const SECTOR_META: Record<PostType, SectorMeta> = {
  product: {
    label: "Shop",
    am: "ገበያ",
    icon: ShoppingBag,
    emptyPriceLabel: "Price on request",
    ctaLabel: "Open on Telegram",
  },
  job: {
    label: "Jobs",
    am: "ስራዎች",
    icon: Briefcase,
    emptyPriceLabel: "Competitive salary",
    ctaLabel: "Apply on Telegram",
  },
  opportunity: {
    label: "Opportunities",
    am: "እድሎች",
    icon: Sparkles,
    emptyPriceLabel: "Free / Funded",
    ctaLabel: "View opportunity",
  },
  real_estate: {
    label: "Real Estate",
    am: "ቤት እና ኪራይ",
    icon: Building2,
    emptyPriceLabel: "Price on request",
    ctaLabel: "Inquire on Telegram",
  },
  fitness: {
    label: "Fitness",
    am: "ፊትነስ",
    icon: Dumbbell,
    emptyPriceLabel: "Contact gym",
    ctaLabel: "Join on Telegram",
  },
  service: {
    label: "Services",
    am: "አገልግሎት",
    icon: Wrench,
    emptyPriceLabel: "Request quote",
    ctaLabel: "Book on Telegram",
  },
  event: {
    label: "Events",
    am: "ዝግጅቶች",
    icon: Calendar,
    emptyPriceLabel: "Free / TBA",
    ctaLabel: "Event details",
  },
  education: {
    label: "Education",
    am: "ትምህርት",
    icon: GraduationCap,
    emptyPriceLabel: "Check tuition",
    ctaLabel: "Enroll on Telegram",
  },
};

export function getSectorLabel(sector: PostType, locale: "en" | "am"): string {
  return locale === "am" ? SECTOR_META[sector].am : SECTOR_META[sector].label;
}
