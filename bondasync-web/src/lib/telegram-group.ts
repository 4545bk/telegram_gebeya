import { detectEthiopianCity, type EthiopianCityName } from "./cities";

const GROUP_SPAM_REGEX =
  /\b(?:1xbet|betking|habeshabet|vamosbet|hulu\s*sport|aviator|betting|casino|forex|crypto\s*signal|airdrop|ponzi|earn\s+money|join\s+my\s+channel|dm\s+for\s+promo)\b/i;

const WTB_QUESTION_REGEX =
  /\b(?:wtb|want\s+to\s+buy|looking\s+for|anyone\s+selling|who\s+has|how\s+much\s+is|need\s+to\s+buy|buying)\b|ፈላጊ|የሚሸጥ\s*ካለ|ስንት\s*ነው|መግዛት\s*እፈልጋለሁ/i;

const FOR_SALE_SIGNAL_REGEX =
  /\b(?:for\s*sale|selling|price|etb|birr|br\b|negotiable|fixed|brand\s*new|used|gb|ram|ssd|km|model|size)\b|ዋጋ|ብር|ይሸጣል|ለሽያጭ|አዲስ|ያገለገለ/i;

export function parseGroupPriceETB(caption: string): number | null {
  const cleaned = caption
    .replace(/https?:\/\/\S+/gi, " ")
    .replace(/(?:\+?251|0)[79]\d{8}/g, " ");

  const explicit =
    cleaned.match(/(?:price|ዋጋ)\s*[:/\-=]?\s*(\d{1,3}(?:,\d{3})+|\d{3,7})\s*(k)?/i) ??
    cleaned.match(/(\d{1,3}(?:,\d{3})+|\d{3,7})\s*(?:birr|br\b|etb|ብር)/i) ??
    cleaned.match(/\b(\d{1,3})\s*k\s*(?:birr|br\b|etb|ብር)?\b/i);

  if (!explicit?.[1]) return null;
  const base = Number.parseInt(explicit[1].replace(/,/g, ""), 10);
  const isK = Boolean(explicit[2]) || /\d\s*k\b/i.test(explicit[0]);
  const val = isK && base < 10_000 ? base * 1000 : base;

  if (!Number.isFinite(val) || val < 50 || val > 50_000_000) return null;
  if (/^(?:251)?[79]\d{8}$/.test(String(val))) return null;
  return val;
}

export function extractGroupPhone(caption: string): string | null {
  const match = caption.match(/(?:\+?251|0)([79]\d{8})/);
  return match?.[1] ? `+251${match[1]}` : null;
}

export function extractGroupSellerHandle(
  caption: string,
  senderUsername?: string | null
): string | null {
  const mention = caption.match(/@([a-zA-Z0-9_]{4,32})\b/);
  if (mention?.[1] && !/bot$/i.test(mention[1])) {
    return mention[1].toLowerCase();
  }
  const cleanSender = senderUsername?.trim().replace(/^@+/, "").toLowerCase();
  if (cleanSender && /^[a-z0-9_]{3,32}$/.test(cleanSender)) {
    return cleanSender;
  }
  return null;
}

export interface GroupListingEvaluation {
  accepted: boolean;
  reason?: string;
  priceETB: number | null;
  phone: string | null;
  sellerHandle: string | null;
  city: EthiopianCityName | null;
}

/**
 * Evaluates a message inside an open Buy/Sell Telegram supergroup (e.g. t.me/usedphones1329).
 * Filters out casual chat, WTB ("looking for") questions, and betting/crypto spam, accepting
 * only real sell listings that carry an explicit ETB price plus either a photo or seller contact.
 */
export function evaluateGroupMessage(params: {
  text: string;
  hasPhoto: boolean;
  senderUsername?: string | null;
  senderIsBot?: boolean;
}): GroupListingEvaluation {
  const text = params.text.trim();
  const baseFail = (reason: string): GroupListingEvaluation => ({
    accepted: false,
    reason,
    priceETB: null,
    phone: null,
    sellerHandle: null,
    city: null,
  });

  if (params.senderIsBot) return baseFail("sender_is_bot");
  if (text.length < 18) return baseFail("too_short");
  if (GROUP_SPAM_REGEX.test(text)) return baseFail("spam_rejected");

  const priceETB = parseGroupPriceETB(text);
  if (priceETB === null) return baseFail("missing_price");

  // Reject buyer "Want to Buy" questions unless the post clearly says "for sale"
  if (WTB_QUESTION_REGEX.test(text) && !/\bfor\s*sale\b|ይሸጣል|ለሽያጭ/i.test(text)) {
    return baseFail("wtb_or_question");
  }

  if (!FOR_SALE_SIGNAL_REGEX.test(text)) {
    return baseFail("no_sell_signal");
  }

  const phone = extractGroupPhone(text);
  const sellerHandle = extractGroupSellerHandle(text, params.senderUsername);
  if (!params.hasPhoto && !phone && !sellerHandle) {
    return baseFail("missing_photo_and_contact");
  }

  return {
    accepted: true,
    priceETB,
    phone,
    sellerHandle,
    city: detectEthiopianCity(text),
  };
}
