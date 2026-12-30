export interface ExtractedKeyValue {
  label: string;
  value: string;
}

const KNOWN_MULTI_WORD_KEYS = [
  "Battery Capacity",
  "Battery health",
  "Battery Health",
  "Body Type",
  "Drive Type",
  "Top Speed",
  "Total price",
  "Total Price",
  "Fuel Type",
  "Engine Size",
  "Interior Color",
  "Exterior Color",
  "Screen Size",
  "Operating System",
  "Graphics Card",
  "Storage Capacity",
  "Phone Number",
  "Work Mode",
  "Job Type",
  "Employment Type",
  "Application Deadline",
  "Floor Area",
  "Bedrooms",
  "Bathrooms",
  "Generation",
  "Transmission",
  "Condition",
  "Mileage",
  "Location",
  "Contact",
  "CONTACT",
  "Engine",
  "Range",
  "Seats",
  "Plate",
  "Model",
  "Make",
  "Trim",
  "Year",
  "Fuel",
  "Bank",
  "Cash",
  "Price",
  "Color",
  "Brand",
  "Size",
  "RAM",
  "ROM",
  "CPU",
  "GPU",
  "SSD",
  "HDD",
  "Camera",
  "Battery",
  "Display",
  "Processor",
  "Warranty",
  "Salary",
  "Deadline",
  "Company",
];

// Sort longest first so "Battery Capacity" matches before "Battery"
const SORTED_KNOWN_KEYS = [...KNOWN_MULTI_WORD_KEYS].sort(
  (a, b) => b.length - a.length
);

const ESCAPED_KNOWN = SORTED_KNOWN_KEYS.map((k) =>
  k.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")
).join("|");

// Matches known Ethiopian listing keys inline anywhere (after space/emoji/newline), OR generic 1-2 word keys at line start
const INLINE_KV_REGEX = new RegExp(
  `(?:(?:^|[\\n\\r|•·👉👈🔋⚡✅📌📍]|\\s)(${ESCAPED_KNOWN})|(?:^|[\\n\\r|•·👉👈🔋⚡✅📌📍]\\s*)([A-Za-z][A-Za-z/]{1,18}(?:\\s+[A-Za-z]{2,14})?))\\s*:\\s*`,
  "g"
);

// Also catches space-separated financial/car markers like "Bank 2,500,000" or "Cash 2,400,000 BiRR" or "Battery health 98%"
const SPECIAL_INLINE_PATTERNS: Array<{ label: string; regex: RegExp }> = [
  { label: "Battery health", regex: /battery\s+health\s*[:\-]?\s*(\d{1,3}%)/i },
  {
    label: "Bank loan",
    regex: /\bbank\s*[:\-]?\s*([\d,]{5,12}(?:\s*(?:birr|etb|ብር|ይመቻቻል))?)/i,
  },
  {
    label: "Cash price",
    regex: /\bcash\s*[:\-]?\s*([\d,]{5,12}(?:\s*(?:birr|etb|ብር))?)/i,
  },
  {
    label: "Contact",
    regex: /\b(?:contact|call|phone|tel)\s*[:\-]?\s*((?:\+?251|0)[79]\d{8})\b/i,
  },
];

function cleanLabel(raw: string): string {
  const trimmed = raw.trim().replace(/\s+/g, " ");
  if (trimmed.toUpperCase() === "RAM" || trimmed.toUpperCase() === "CPU" || trimmed.toUpperCase() === "GPU" || trimmed.toUpperCase() === "SSD") {
    return trimmed.toUpperCase();
  }
  return trimmed
    .split(" ")
    .map((w) => (w ? w.charAt(0).toUpperCase() + w.slice(1).toLowerCase() : ""))
    .join(" ");
}

function cleanValue(raw: string): string {
  return raw
    .replace(/https?:\/\/\S+/gi, "")
    .replace(/[👉👈🔋⚡✅📌📍✨🔥💥]+/g, " ")
    .replace(/\s+/g, " ")
    .replace(/^[:\-–•|,.\s]+|[:\-–•|,\s]+$/g, "")
    .trim();
}

/**
 * Extracts structured Key: Value specifications from raw Ethiopian Telegram captions
 * (both multi-line and dense single-line car/electronics/real-estate specs).
 */
export function parseCaptionKeyValues(
  rawCaption: string | null | undefined,
  maxItems = 24
): ExtractedKeyValue[] {
  if (!rawCaption || rawCaption.trim().length < 4) return [];

  // Strip URLs first so "https://..." colons are never misparsed as a key
  const sanitized = rawCaption.replace(/https?:\/\/\S+/gi, " ").trim();
  const results: ExtractedKeyValue[] = [];
  const seenKeys = new Set<string>();

  const pushPair = (rawKey: string, rawVal: string) => {
    if (results.length >= maxItems) return;
    const label = cleanLabel(rawKey);
    const value = cleanValue(rawVal);
    if (!label || label.length < 2 || label.length > 28) return;
    if (!value || value.length < 1 || value.length > 90) return;
    if (/^(?:http|https|www|t\.me)$/i.test(label)) return;
    const keyNorm = label.toLowerCase();
    if (seenKeys.has(keyNorm)) return;
    seenKeys.add(keyNorm);
    results.push({ label, value });
  };

  // Pass 1: Scan all inline / multiline "Key: Value" tokens in order
  const matches: Array<{ key: string; matchStart: number; valueStart: number }> = [];
  INLINE_KV_REGEX.lastIndex = 0;
  let m: RegExpExecArray | null;
  while ((m = INLINE_KV_REGEX.exec(sanitized)) !== null) {
    const keyText = (m[1] ?? m[2] ?? "").trim();
    if (!keyText) continue;
    matches.push({
      key: keyText,
      matchStart: m.index,
      valueStart: m.index + m[0].length,
    });
  }

  for (let i = 0; i < matches.length; i++) {
    const cur = matches[i]!;
    const next = matches[i + 1];
    let rawVal = sanitized.slice(cur.valueStart, next ? next.matchStart : sanitized.length);
    // Stop value at newline if caption is multi-line, or at trailing special inline markers
    const newlineIdx = rawVal.search(/[\r\n]/);
    if (newlineIdx !== -1) {
      rawVal = rawVal.slice(0, newlineIdx);
    }
    // Trim off trailing known un-coloned markers like "👉Battery health 98%", "Bank 2,500,000", or "CONTACT 09..."
    rawVal = rawVal
      .replace(/[👉👈🔋⚡✅📌📍✨🔥💥]+/g, " ")
      .replace(/\s+\b(?:bank|cash|contact)\s+[\d,+].*$/i, "")
      .replace(/\s+battery\s+health\s+\d{1,3}%.*$/i, "")
      .replace(/\s+condition\s+almost\s+new.*$/i, "");

    pushPair(cur.key, rawVal);
  }

  // Pass 2: Extract common Ethiopian un-coloned inline pairs (Bank, Cash, Battery health, Contact)
  for (const spec of SPECIAL_INLINE_PATTERNS) {
    const hit = sanitized.match(spec.regex);
    if (hit?.[1]) {
      pushPair(spec.label, hit[1]);
    }
  }

  return results;
}
