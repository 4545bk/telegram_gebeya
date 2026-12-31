export const ETHIOPIAN_CITY_NAMES = [
  "Addis Ababa",
  "Hawassa",
  "Adama",
  "Bahir Dar",
  "Dire Dawa",
  "Harar",
  "Mekelle",
  "Gondar",
  "Jimma",
  "Bishoftu",
  "Dessie",
  "Shashemene",
] as const;

export type EthiopianCityName = (typeof ETHIOPIAN_CITY_NAMES)[number];

export interface EthiopianCityMeta {
  name: EthiopianCityName;
  slug: string;
  am: string;
  region: string;
  pattern: RegExp;
}

export const ETHIOPIAN_CITIES: readonly EthiopianCityMeta[] = [
  {
    name: "Addis Ababa",
    slug: "addis-ababa",
    am: "አዲስ አበባ",
    region: "Addis Ababa",
    pattern:
      /\b(?:addis\s*ababa|addis|sheger|finfinne|bole|megenagna|piassa|piazza|merkato|mercato|hayahulet|cmc|kazanchis|kasanchis|sarbet|gerji|jemo|summit|ayat|lebu|mexico|goro|arat\s*kilo|4\s*kilo|stadium|yeka|kirkos|kolfe|nifas\s*silk|akaki|kality|kaliti|lideta|gulele)\b|አዲስ\s*አበባ|ሸገር|ቦሌ|መገናኛ|ፒያሳ|መርካቶ|ሀያ\s*ሁለት|ሲኤምሲ|ካዛንቺስ|ሳር\s*ቤት|ገርጂ|ጀሞ|ሰሚት|አያት|ለቡ|ሜክሲኮ|ጎሮ|አራት\s*ኪሎ|ስታዲየም/i,
  },
  {
    name: "Hawassa",
    slug: "hawassa",
    am: "ሀዋሳ",
    region: "Sidama",
    pattern: /\b(?:hawassa|awassa|hawasa)\b|ሀዋሳ|ሃዋሳ|አዋሳ/i,
  },
  {
    name: "Adama",
    slug: "adama",
    am: "አዳማ",
    region: "Oromia",
    pattern: /\b(?:adama|nazret|nazreth|nazareth)\b|አዳማ|ናዝሬት/i,
  },
  {
    name: "Bahir Dar",
    slug: "bahir-dar",
    am: "ባህር ዳር",
    region: "Amhara",
    pattern: /\b(?:bahir\s*dar|bahirdar)\b|ባህር\s*ዳር|ባሕር\s*ዳር/i,
  },
  {
    name: "Dire Dawa",
    slug: "dire-dawa",
    am: "ድሬዳዋ",
    region: "Dire Dawa",
    pattern: /\b(?:dire\s*dawa|diredawa)\b|ድሬ\s*ዳዋ|ድሬዳዋ/i,
  },
  {
    name: "Harar",
    slug: "harar",
    am: "ሀረር",
    region: "Harari",
    pattern: /\b(?:harar|harer|harari)\b|ሀረር|ሐረር|ሃረር/i,
  },
  {
    name: "Mekelle",
    slug: "mekelle",
    am: "መቀሌ",
    region: "Tigray",
    pattern: /\b(?:mekelle|mekele)\b|መቀሌ|መቐለ|መቀለ/i,
  },
  {
    name: "Gondar",
    slug: "gondar",
    am: "ጎንደር",
    region: "Amhara",
    pattern: /\b(?:gondar|gonder)\b|ጎንደር|ጐንደር/i,
  },
  {
    name: "Jimma",
    slug: "jimma",
    am: "ጅማ",
    region: "Oromia",
    pattern: /\b(?:jimma|jima)\b|ጅማ/i,
  },
  {
    name: "Bishoftu",
    slug: "bishoftu",
    am: "ቢሾፍቱ",
    region: "Oromia",
    pattern: /\b(?:bishoftu|debre\s*zeit|debrezeit)\b|ቢሾፍቱ|ደብረ\s*ዘይት/i,
  },
  {
    name: "Dessie",
    slug: "dessie",
    am: "ደሴ",
    region: "Amhara",
    pattern: /\b(?:dessie|desse|dese)\b|ደሴ/i,
  },
  {
    name: "Shashemene",
    slug: "shashemene",
    am: "ሻሸመኔ",
    region: "Oromia",
    pattern: /\b(?:shashemene|shashamane)\b|ሻሸመኔ/i,
  },
];

// Regional cities are checked BEFORE Addis Ababa so a post saying
// "Delivery to Hawassa from Addis" or a Hawassa shop matches Hawassa cleanly.
const REGIONAL_CITIES = ETHIOPIAN_CITIES.filter((c) => c.name !== "Addis Ababa");
const ADDIS_META = ETHIOPIAN_CITIES[0]!;

export function normalizeCityParam(
  raw: string | null | undefined
): EthiopianCityName | null {
  const cleaned = (raw ?? "").trim().toLowerCase();
  if (!cleaned || cleaned === "all" || cleaned === "ethiopia") return null;
  for (const city of ETHIOPIAN_CITIES) {
    if (
      city.name.toLowerCase() === cleaned ||
      city.slug === cleaned ||
      city.am === cleaned
    ) {
      return city.name;
    }
  }
  return detectEthiopianCity(cleaned);
}

export function detectEthiopianCity(
  text: string | null | undefined
): EthiopianCityName | null {
  if (!text) return null;
  for (const city of REGIONAL_CITIES) {
    if (city.pattern.test(text)) return city.name;
  }
  if (ADDIS_META.pattern.test(text)) return "Addis Ababa";
  return null;
}

export function inferItemCity(item: {
  location?: string | null;
  title?: string | null;
  rawCaption?: string | null;
  channel?: string | null;
}): EthiopianCityName | null {
  if (item.location) {
    const fromLoc = detectEthiopianCity(item.location);
    if (fromLoc) return fromLoc;
  }
  const channelText = item.channel ? item.channel.replace(/[_-]+/g, " ") : "";
  const fromChannel = detectEthiopianCity(channelText);
  if (fromChannel) return fromChannel;

  const combined = `${item.title ?? ""} ${item.rawCaption ?? ""}`;
  return detectEthiopianCity(combined);
}

export function getCityLabel(
  city: EthiopianCityName | null,
  locale: "en" | "am"
): string {
  if (!city) return locale === "am" ? "መላው ኢትዮጵያ" : "All Ethiopia";
  const meta = ETHIOPIAN_CITIES.find((c) => c.name === city);
  if (!meta) return city;
  return locale === "am" ? meta.am : meta.name;
}
