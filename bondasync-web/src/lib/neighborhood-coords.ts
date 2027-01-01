import { inferItemCity } from "./cities";
import type { CatalogItem } from "./listings";

export interface EthiopiaMapSpot {
  slug: string;
  name: string;
  am: string;
  region: "Addis Ababa" | "Regional";
  lat: number;
  lng: number;
  /** Bounding box [west, south, east, north] for free OpenStreetMap embed */
  bbox: [number, number, number, number];
  patterns: RegExp[];
}

export const ETHIOPIA_MAP_SPOTS: readonly EthiopiaMapSpot[] = [
  // Addis Ababa Neighborhoods
  {
    slug: "bole",
    name: "Bole",
    am: "ቦሌ",
    region: "Addis Ababa",
    lat: 8.9974,
    lng: 38.7892,
    bbox: [38.765, 8.978, 38.815, 9.015],
    patterns: [/\bbole\b/i, /ቦሌ/],
  },
  {
    slug: "cmc",
    name: "CMC / Ayat",
    am: "ሲኤምሲ / አያት",
    region: "Addis Ababa",
    lat: 9.0218,
    lng: 38.8548,
    bbox: [38.825, 9.002, 38.885, 9.042],
    patterns: [/\b(?:cmc|ayat|summit|ሰሚት)\b/i, /አያት/],
  },
  {
    slug: "megenagna",
    name: "Megenagna / 22",
    am: "መገናኛ / 22",
    region: "Addis Ababa",
    lat: 9.0205,
    lng: 38.8015,
    bbox: [38.782, 9.005, 38.822, 9.035],
    patterns: [/\b(?:megenagna|hayahulet|22\s*mazoria|22)\b/i, /መገናኛ|ሃያ\s*ሁለት/],
  },
  {
    slug: "piassa",
    name: "Piassa / Merkato",
    am: "ፒያሳ / መርካቶ",
    region: "Addis Ababa",
    lat: 9.0335,
    lng: 38.7498,
    bbox: [38.728, 9.018, 38.768, 9.048],
    patterns: [/\b(?:piassa|piazza|merkato|arada|4\s*kilo|6\s*kilo)\b/i, /ፒያሳ|መርካቶ/],
  },
  {
    slug: "kazanchis",
    name: "Kazanchis / Mexico",
    am: "ካዛንቺስ / ሜክሲኮ",
    region: "Addis Ababa",
    lat: 9.0135,
    lng: 38.7642,
    bbox: [38.742, 8.998, 38.784, 9.028],
    patterns: [/\b(?:kazanchis|kasanchis|mexico|meskel|stadium|churchill)\b/i, /ካዛንቺስ|ሜክሲኮ/],
  },
  {
    slug: "sarbet",
    name: "Sarbet / Old Airport",
    am: "ሳርቤት / ኦልድ ኤርፖርት",
    region: "Addis Ababa",
    lat: 8.9965,
    lng: 38.7382,
    bbox: [38.718, 8.98, 38.758, 9.012],
    patterns: [/\b(?:sarbet|old\s*airport|bisrate|tor\s*hailoch|jemmo|jemo|lebu)\b/i, /ሳርቤት|ጀሞ|ለቡ/],
  },
  {
    slug: "gerji",
    name: "Gerji / Figa",
    am: "ገርጂ / ፊጋ",
    region: "Addis Ababa",
    lat: 9.0022,
    lng: 38.8142,
    bbox: [38.795, 8.988, 38.835, 9.018],
    patterns: [/\b(?:gerji|figa|jackros|imperial)\b/i, /ገርጂ|ፊጋ/],
  },
  // Major Regional Cities
  {
    slug: "hawassa",
    name: "Hawassa",
    am: "ሀዋሳ",
    region: "Regional",
    lat: 7.0504,
    lng: 38.4955,
    bbox: [38.45, 7.01, 38.54, 7.09],
    patterns: [/\bhawassa\b|\bawassa\b/i, /ሀዋሳ/],
  },
  {
    slug: "adama",
    name: "Adama",
    am: "አዳማ",
    region: "Regional",
    lat: 8.54,
    lng: 39.27,
    bbox: [39.22, 8.5, 39.32, 8.58],
    patterns: [/\badama\b|\bnazret\b/i, /አዳማ|ናዝሬት/],
  },
  {
    slug: "bahir-dar",
    name: "Bahir Dar",
    am: "ባህር ዳር",
    region: "Regional",
    lat: 11.5742,
    lng: 37.3614,
    bbox: [37.32, 11.54, 37.42, 11.62],
    patterns: [/\bbahir\s*dar\b/i, /ባህር\s*ዳር/],
  },
  {
    slug: "dire-dawa",
    name: "Dire Dawa",
    am: "ድሬዳዋ",
    region: "Regional",
    lat: 9.5931,
    lng: 41.8661,
    bbox: [41.82, 9.56, 41.91, 9.63],
    patterns: [/\bdire\s*dawa\b/i, /ድሬ\s*ዳዋ|ድሬዳዋ/],
  },
  {
    slug: "mekelle",
    name: "Mekelle",
    am: "መቀሌ",
    region: "Regional",
    lat: 13.4967,
    lng: 39.4753,
    bbox: [39.43, 13.46, 39.52, 13.53],
    patterns: [/\bmekelle\b|\bmekele\b/i, /መቀሌ/],
  },
  {
    slug: "gondar",
    name: "Gondar",
    am: "ጎንደር",
    region: "Regional",
    lat: 12.603,
    lng: 37.4521,
    bbox: [37.41, 12.57, 37.5, 12.64],
    patterns: [/\bgondar\b|\bgonder\b/i, /ጎንደር/],
  },
  {
    slug: "jimma",
    name: "Jimma",
    am: "ጅማ",
    region: "Regional",
    lat: 7.6734,
    lng: 36.8344,
    bbox: [36.79, 7.64, 36.88, 7.71],
    patterns: [/\bjimma\b|\bjima\b/i, /ጅማ/],
  },
  {
    slug: "harar",
    name: "Harar",
    am: "ሀረር",
    region: "Regional",
    lat: 9.3139,
    lng: 42.1182,
    bbox: [42.08, 9.28, 42.16, 9.35],
    patterns: [/\bharar\b|\bharer\b/i, /ሀረር/],
  },
];

export function matchItemMapSpot(item: CatalogItem): EthiopiaMapSpot | null {
  const hay = `${item.location ?? ""} ${item.title} ${item.channel.replace(/[_-]+/g, " ")}`;
  for (const spot of ETHIOPIA_MAP_SPOTS) {
    if (spot.patterns.some((p) => p.test(hay))) {
      return spot;
    }
  }
  const city = inferItemCity(item);
  if (!city) return null;
  if (city === "Addis Ababa") return ETHIOPIA_MAP_SPOTS[0]!; // Default Addis anchor: Bole
  return (
    ETHIOPIA_MAP_SPOTS.find(
      (s) => s.name.toLowerCase() === city.toLowerCase()
    ) ?? null
  );
}

export function buildOsmEmbedUrl(spot: EthiopiaMapSpot): string {
  const [west, south, east, north] = spot.bbox;
  const params = new URLSearchParams({
    bbox: `${west},${south},${east},${north}`,
    layer: "mapnik",
    marker: `${spot.lat},${spot.lng}`,
  });
  return `https://www.openstreetmap.org/export/embed.html?${params.toString()}`;
}
