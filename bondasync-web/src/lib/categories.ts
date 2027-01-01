import type { CatalogItem, Category } from "./listings";

export type Sub = {
  slug: string;
  en: string;
  am: string;
  /** Route query term used when tapping this subcategory */
  query?: string;
};

export type Group = {
  slug: string;
  en: string;
  am: string;
  /** Maps back to canonical listing Category (used for /c/[category] or /?category=...) */
  listingCategory: Category;
  subs: Sub[];
};

export const CATEGORIES: Group[] = [
  {
    slug: "fashion",
    en: "Fashion",
    am: "ፋሽን",
    listingCategory: "fashion",
    subs: [
      { slug: "shirts", en: "Shirts", am: "ሸሚዞች", query: "shirt" },
      { slug: "polo-shirts", en: "Polo shirts", am: "ፖሎ ቲሸርት", query: "polo" },
      { slug: "pants", en: "Pants", am: "ሱሪዎች", query: "pants" },
      { slug: "jeans", en: "Jeans", am: "ጂንስ", query: "jeans" },
      { slug: "cargo", en: "Cargo", am: "ካርጎ", query: "cargo" },
      { slug: "dresses", en: "Dresses", am: "ቀሚሶች", query: "dress" },
      { slug: "jackets", en: "Jackets", am: "ጃኬቶች", query: "jacket" },
      { slug: "t-shirts", en: "T-shirts", am: "ቲሸርቶች", query: "t-shirt" },
      { slug: "bonda", en: "Bonda", am: "ቦንዳ", query: "bonda" },
    ],
  },
  {
    slug: "shoes",
    en: "Shoes",
    am: "ጫማ",
    listingCategory: "shoes",
    subs: [
      { slug: "sneakers", en: "Sneakers", am: "ስኒከርስ", query: "sneaker" },
      { slug: "formal", en: "Formal", am: "መደበኛ ጫማ", query: "formal" },
      { slug: "sandals", en: "Sandals", am: "ሳንዳል", query: "sandal" },
      { slug: "boots", en: "Boots", am: "ቦት ጫማ", query: "boot" },
    ],
  },
  {
    slug: "phones",
    en: "Phones",
    am: "ስልኮች",
    listingCategory: "phones",
    subs: [
      { slug: "smartphones", en: "Smartphones", am: "ስማርትፎኖች", query: "phone" },
      { slug: "tablets", en: "Tablets", am: "ታብሌቶች", query: "tablet" },
      { slug: "chargers", en: "Chargers", am: "ቻርጀሮች", query: "charger" },
      { slug: "earphones", en: "Earphones", am: "ኤርፎኖች", query: "airpods" },
    ],
  },
  {
    slug: "electronics",
    en: "Electronics",
    am: "ኤሌክትሮኒክስ",
    listingCategory: "electronics",
    subs: [
      { slug: "laptops", en: "Laptops", am: "ላፕቶፖች", query: "laptop" },
      { slug: "tvs", en: "TVs", am: "ቲቪዎች", query: "tv" },
      { slug: "speakers", en: "Speakers", am: "ስፒከሮች", query: "speaker" },
      { slug: "cameras", en: "Cameras", am: "ካሜራዎች", query: "camera" },
    ],
  },
  {
    slug: "cars",
    en: "Cars",
    am: "መኪኖች",
    listingCategory: "cars",
    subs: [
      { slug: "cars", en: "Cars", am: "መኪኖች", query: "car" },
      { slug: "motorbikes", en: "Motorbikes", am: "ሞተር ሳይክል", query: "motorbike" },
      { slug: "parts", en: "Parts", am: "መለዋወጫ", query: "parts" },
    ],
  },
  {
    slug: "home",
    en: "Home",
    am: "የቤት እቃዎች",
    listingCategory: "home",
    subs: [
      { slug: "furniture", en: "Furniture", am: "ፈርኒቸር", query: "sofa" },
      { slug: "kitchen", en: "Kitchen", am: "የወጥ ቤት", query: "kitchen" },
      { slug: "decor", en: "Decor", am: "ማስጌጫ", query: "decor" },
      { slug: "appliances", en: "Appliances", am: "የቤት መሳሪያ", query: "appliance" },
    ],
  },
  {
    slug: "beauty",
    en: "Beauty",
    am: "ውበት",
    listingCategory: "cosmetics",
    subs: [
      { slug: "hair-tools", en: "Hair tools", am: "የፀጉር መሳሪያ", query: "hair" },
      { slug: "perfume", en: "Perfume", am: "ሽቶ", query: "perfume" },
      { slug: "skin-care", en: "Skin care", am: "የቆዳ እንክብካቤ", query: "cream" },
      { slug: "makeup", en: "Makeup", am: "ሜካፕ", query: "makeup" },
    ],
  },
  {
    slug: "more",
    en: "More",
    am: "ተጨማሪ",
    listingCategory: "other",
    subs: [
      { slug: "events", en: "Events", am: "ዝግጅቶች", query: "event" },
      { slug: "services", en: "Services", am: "አገልግሎቶች", query: "service" },
      { slug: "other", en: "Other", am: "ሌሎች" },
    ],
  },
];

export type MobileCategoryStats = Record<string, { count: number; image?: string }>;

/**
 * Pure read-only mapper: maps existing CatalogItems into `group/sub` buckets from `CATEGORIES`
 * without altering the database or ingestion pipeline. Unknown items fall cleanly under `more/other`.
 */
export function mapItemToMobileCategoryKey(item: CatalogItem): string {
  const hay = `${item.title} ${item.subCategory ?? ""} ${item.brand ?? ""} ${item.channel}`.toLowerCase();
  const cat = item.category;
  const pt = item.postType ?? "product";

  if (pt === "event") return "more/events";
  if (pt === "service") return "more/services";

  if (cat === "fashion") {
    if (/\bpolo\b|ፖሎ/.test(hay)) return "fashion/polo-shirts";
    if (/\b(?:t-?shirt|tee|ቲሸርት)\b/.test(hay)) return "fashion/t-shirts";
    if (/\b(?:shirt|ሸሚዝ)\b/.test(hay)) return "fashion/shirts";
    if (/\b(?:cargo|ካርጎ)\b/.test(hay)) return "fashion/cargo";
    if (/\b(?:jean|denim|ጂንስ)\b/.test(hay)) return "fashion/jeans";
    if (/\b(?:pant|trouser|jogger|ሱሪ)\b/.test(hay)) return "fashion/pants";
    if (/\b(?:dress|gown|ቀሚስ)\b/.test(hay)) return "fashion/dresses";
    if (/\b(?:jacket|hoodie|coat|sweater|blazer|ጃኬት|ሁዲ)\b/.test(hay)) return "fashion/jackets";
    if (/\bbonda\b|thrift|ቦንዳ/.test(hay) || item.condition === "thrift") return "fashion/bonda";
    return "fashion/shirts";
  }

  if (cat === "shoes") {
    if (/\b(?:boot|chelsea|timberland|ቦት)\b/.test(hay)) return "shoes/boots";
    if (/\b(?:sandal|slide|slipper|flip|ሳንዳል)\b/.test(hay)) return "shoes/sandals";
    if (/\b(?:formal|oxford|loafer|derby|heel|leather)\b/.test(hay)) return "shoes/formal";
    return "shoes/sneakers";
  }

  if (cat === "phones") {
    if (/\b(?:ipad|tablet|tab\s?[as\d])\b/.test(hay)) return "phones/tablets";
    if (/\b(?:charger|cable|adapter|power\s?bank|magsafe)\b/.test(hay)) return "phones/chargers";
    if (/\b(?:airpod|earbud|earphone|headphone|buds|headset)\b/.test(hay)) return "phones/earphones";
    return "phones/smartphones";
  }

  if (cat === "electronics") {
    if (/\b(?:tv|television|oled|qled|smart\s?tv|monitor)\b/.test(hay)) return "electronics/tvs";
    if (/\b(?:speaker|jbl|soundbar|woofer|subwoofer)\b/.test(hay)) return "electronics/speakers";
    if (/\b(?:camera|canon|nikon|sony\s?a|lens|gopro|drone)\b/.test(hay)) return "electronics/cameras";
    return "electronics/laptops";
  }

  if (cat === "cars") {
    if (/\b(?:motor\s?bike|motorcycle|bajaj|scooter|tvs)\b/.test(hay)) return "cars/motorbikes";
    if (/\b(?:part|tire|tyre|battery|rim|bumper|oil|filter|spare)\b/.test(hay)) return "cars/parts";
    return "cars/cars";
  }

  if (cat === "furniture") {
    return "home/furniture";
  }

  if (cat === "home") {
    if (/\b(?:sofa|bed|chair|table|desk|wardrobe|cabinet|couch|mattress|furniture)\b/.test(hay)) {
      return "home/furniture";
    }
    if (/\b(?:kitchen|blender|kettle|cooker|pan|pot|microwave|air\s?fryer|stove|coffee|plate)\b/.test(hay)) {
      return "home/kitchen";
    }
    if (/\b(?:decor|lamp|curtain|carpet|rug|mirror|frame|vase|clock)\b/.test(hay)) {
      return "home/decor";
    }
    return "home/appliances";
  }

  if (cat === "cosmetics") {
    if (/\b(?:wig|hair|dryer|straightener|curler|clipper|braid|oil)\b/.test(hay)) {
      return "beauty/hair-tools";
    }
    if (/\b(?:perfume|fragrance|cologne|edp|edt|mist|parfum|scent|ሽቶ)\b/.test(hay)) {
      return "beauty/perfume";
    }
    if (/\b(?:serum|lotion|cream|cleanser|sunscreen|moisturizer|skin|toner|spf)\b/.test(hay)) {
      return "beauty/skin-care";
    }
    return "beauty/makeup";
  }

  return "more/other";
}

export function buildMobileCategoryStats(items: CatalogItem[]): MobileCategoryStats {
  const stats: MobileCategoryStats = {};
  for (const item of items) {
    if (item.postType === "job" || item.postType === "opportunity") continue;
    const key = mapItemToMobileCategoryKey(item);
    const entry = stats[key] ?? { count: 0 };
    entry.count += 1;
    if (!entry.image && item.images[0]) {
      entry.image = item.images[0];
    }
    stats[key] = entry;
  }
  return stats;
}

/** Builds a clean live route URL for a mobile category group or subcategory. */
export function buildMobileCategoryHref(group: Group, sub?: Sub): string {
  if (!sub) {
    if (group.slug === "more") return "/?category=other#catalog-section";
    if (group.slug === "home") return "/c/home";
    return `/c/${group.listingCategory}`;
  }
  if (group.slug === "home" && sub.slug === "furniture") {
    return "/c/furniture";
  }
  if (group.slug === "more" && sub.slug === "events") {
    return "/?sector=event#catalog-section";
  }
  if (group.slug === "more" && sub.slug === "services") {
    return "/?sector=service#catalog-section";
  }
  if (group.slug === "more" && sub.slug === "other") {
    return "/?category=other#catalog-section";
  }
  const params = new URLSearchParams();
  params.set("category", group.listingCategory);
  if (sub.query) params.set("q", sub.query);
  return `/?${params.toString()}#catalog-section`;
}
