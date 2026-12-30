import type { CatalogItem, Category, PostType } from "./listings";

interface SemanticConceptCluster {
  trigger: RegExp;
  categories?: Category[];
  sectors?: PostType[];
  keywords: string[];
  boost: number;
}

const CONCEPT_CLUSTERS: SemanticConceptCluster[] = [
  {
    trigger: /\b(?:gift|present|birthday|mother|mom|wife|girlfriend|anniversary|ስጦታ)\b/i,
    categories: ["cosmetics", "fashion", "shoes", "home"],
    keywords: ["perfume", "bag", "watch", "dress", "jewelry", "serum", "scarf"],
    boost: 16,
  },
  {
    trigger: /\b(?:university|campus|student|college|school|coding|developer|programming|ተማሪ)\b/i,
    categories: ["electronics", "phones"],
    sectors: ["education", "opportunity"],
    keywords: ["laptop", "macbook", "hp", "dell", "lenovo", "backpack", "ipad", "tablet"],
    boost: 18,
  },
  {
    trigger: /\b(?:wedding|bridal|party|dinner|formal|prom|ሰርግ)\b/i,
    categories: ["fashion", "shoes", "cosmetics"],
    keywords: ["dress", "gown", "suit", "blazer", "heels", "perfume"],
    boost: 16,
  },
  {
    trigger: /\b(?:winter|cold|rain|rainy|kiremt|ክረምት|ብርድ)\b/i,
    categories: ["fashion", "shoes"],
    keywords: ["jacket", "coat", "hoodie", "puffer", "sweater", "boot", "fleece"],
    boost: 18,
  },
  {
    trigger: /\b(?:workout|gym|running|sport|football|fitness|exercise|ስፖርት)\b/i,
    categories: ["shoes", "fashion"],
    sectors: ["fitness"],
    keywords: ["sneaker", "nike", "adidas", "tracksuit", "gym", "dumbbell", "leggings"],
    boost: 18,
  },
  {
    trigger: /\b(?:living\s*room|bedroom|kitchen|apartment\s*setup|home\s*decor|የቤት)\b/i,
    categories: ["furniture", "home"],
    keywords: ["sofa", "bed", "table", "chair", "carpet", "lamp", "desk", "curtain"],
    boost: 16,
  },
  {
    trigger: /\b(?:gaming|gamer|stream|console)\b/i,
    categories: ["electronics"],
    keywords: ["ps5", "playstation", "xbox", "rtx", "monitor", "headset", "controller"],
    boost: 20,
  },
  {
    trigger: /\b(?:rent|housing|condo|studio|flat|roommate|ኪራይ)\b/i,
    sectors: ["real_estate"],
    keywords: ["apartment", "bedroom", "condominium", "villa", "rent", "real estate"],
    boost: 20,
  },
  {
    trigger: /\b(?:career|hiring|fresh\s*grad|remote\s*work|intern|freelance|ስራ)\b/i,
    sectors: ["job", "opportunity"],
    keywords: ["vacancy", "engineer", "developer", "manager", "remote", "salary", "internship"],
    boost: 20,
  },
];

export function scoreSemanticIntent(item: CatalogItem, rawQuery: string): number {
  const q = rawQuery.trim();
  if (q.length < 3) return 0;

  let totalBoost = 0;
  const hay = `${item.title} ${item.subCategory ?? ""} ${item.brand ?? ""} ${item.rawCaption}`.toLowerCase();
  const sector = item.postType ?? "product";

  for (const cluster of CONCEPT_CLUSTERS) {
    if (!cluster.trigger.test(q)) continue;

    let matched = false;
    if (cluster.categories?.includes(item.category)) {
      totalBoost += Math.round(cluster.boost * 0.65);
      matched = true;
    }
    if (cluster.sectors?.includes(sector)) {
      totalBoost += cluster.boost;
      matched = true;
    }
    for (const kw of cluster.keywords) {
      if (hay.includes(kw)) {
        totalBoost += Math.round(cluster.boost * 0.5);
        matched = true;
        break;
      }
    }
    if (matched && item.status === "available") {
      totalBoost += 4;
    }
  }

  return Math.min(45, totalBoost);
}

export function cosineSimilarity(a: number[], b: number[]): number {
  if (a.length === 0 || a.length !== b.length) return 0;
  let dot = 0;
  let magA = 0;
  let magB = 0;
  for (let i = 0; i < a.length; i++) {
    const va = a[i] ?? 0;
    const vb = b[i] ?? 0;
    dot += va * vb;
    magA += va * va;
    magB += vb * vb;
  }
  const denom = Math.sqrt(magA) * Math.sqrt(magB);
  if (denom === 0) return 0;
  return dot / denom;
}
