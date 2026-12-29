import {
  Car,
  Footprints,
  House,
  Laptop,
  Package,
  Shirt,
  Smartphone,
  Sofa,
  Sparkles,
  ToyBrick,
  type LucideIcon,
} from "lucide-react";
import type { Category } from "@/lib/listings";

export interface CategoryMeta {
  label: string;
  am: string;
  icon: LucideIcon;
}

export const CATEGORY_META: Record<Category, CategoryMeta> = {
  phones: { label: "Phones", am: "ስልክ", icon: Smartphone },
  electronics: { label: "Electronics", am: "ኤሌክትሮኒክስ", icon: Laptop },
  fashion: { label: "Fashion", am: "ፋሽን", icon: Shirt },
  shoes: { label: "Shoes", am: "ጫማ", icon: Footprints },
  furniture: { label: "Furniture", am: "የቤት እቃ", icon: Sofa },
  cosmetics: { label: "Beauty", am: "ውበት", icon: Sparkles },
  cars: { label: "Cars", am: "መኪና", icon: Car },
  toys: { label: "Toys", am: "መጫወቻ", icon: ToyBrick },
  home: { label: "Home", am: "ቤት", icon: House },
  other: { label: "Other", am: "ሌሎች", icon: Package },
};

export function formatETB(priceETB: number | null): string {
  if (priceETB === null) return "Price on request";
  return `${new Intl.NumberFormat("en-US").format(priceETB)} ETB`;
}

export function formatPostDate(iso: string | null): string {
  if (!iso) return "Recent";
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return "Recent";
  return new Intl.DateTimeFormat("en-US", {
    timeZone: "Africa/Addis_Ababa",
    month: "short",
    day: "numeric",
  }).format(date);
}

export function formatConditionLabel(
  condition: "new" | "used" | "thrift" | "unknown"
): string | null {
  switch (condition) {
    case "new":
      return "New";
    case "used":
      return "Used";
    case "thrift":
      return "Thrift";
    default:
      return null;
  }
}

export function formatRecencyLabel(iso: string | null): string | null {
  if (!iso) return null;
  const ts = Date.parse(iso);
  if (!Number.isFinite(ts)) return null;
  const diffMs = Math.max(0, Date.now() - ts);
  const diffHours = Math.floor(diffMs / (1000 * 60 * 60));
  if (diffHours < 1) return "Active just now";
  if (diffHours < 24) return `Active ${diffHours}h ago`;
  const diffDays = Math.floor(diffHours / 24);
  if (diffDays === 1) return "Active yesterday";
  if (diffDays < 14) return `Active ${diffDays}d ago`;
  if (diffDays < 45) return `Active ${Math.floor(diffDays / 7)}w ago`;
  return null;
}
