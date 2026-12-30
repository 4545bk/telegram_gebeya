export type OfferStatus = "pending" | "accepted" | "countered" | "declined" | "closed_sold";

export interface ValidatedOfferInput {
  channel: string;
  messageId: number;
  offeredPriceETB: number;
  buyerName: string | null;
  buyerContact: string;
  note: string | null;
}

export const BOOST_PLANS = {
  featured_7d: {
    id: "featured_7d",
    label: "Featured Storefront (7 days)",
    amLabel: "የ7 ቀን ተመራጭ ሱቅ",
    amountETB: 1500,
    durationDays: 7,
  },
  featured_30d: {
    id: "featured_30d",
    label: "Featured Storefront (30 days)",
    amLabel: "የ30 ቀን ተመራጭ ሱቅ",
    amountETB: 4500,
    durationDays: 30,
  },
  category_spotlight_7d: {
    id: "category_spotlight_7d",
    label: "Category Spotlight (7 days)",
    amLabel: "የ7 ቀን ምድብ ማስታወቂያ",
    amountETB: 900,
    durationDays: 7,
  },
} as const;

export type BoostPlanId = keyof typeof BOOST_PLANS;

export function validateOfferPayload(
  raw: Record<string, unknown>
): { ok: true; data: ValidatedOfferInput } | { ok: false; error: string } {
  const channel =
    typeof raw.channel === "string"
      ? raw.channel.trim().replace(/^@+/, "").toLowerCase()
      : "";
  if (!/^[a-z0-9_]{3,64}$/.test(channel)) {
    return { ok: false, error: "Invalid shop channel." };
  }

  const messageId = Number(raw.messageId);
  if (!Number.isInteger(messageId) || messageId <= 0) {
    return { ok: false, error: "Invalid listing ID." };
  }

  const parsedPrice = Number(raw.offeredPriceETB);
  if (!Number.isFinite(parsedPrice) || parsedPrice < 50 || parsedPrice > 50_000_000) {
    return { ok: false, error: "Please enter a valid offer amount in ETB." };
  }
  const offeredPriceETB = Math.round(parsedPrice);

  const buyerContact =
    typeof raw.buyerContact === "string" ? raw.buyerContact.trim().slice(0, 64) : "";
  if (buyerContact.length < 3) {
    return {
      ok: false,
      error: "Please enter your Telegram @username or phone number.",
    };
  }

  const buyerName =
    typeof raw.buyerName === "string" && raw.buyerName.trim()
      ? raw.buyerName.trim().slice(0, 60)
      : null;

  const note =
    typeof raw.note === "string" && raw.note.trim()
      ? raw.note.trim().slice(0, 240)
      : null;

  return {
    ok: true,
    data: {
      channel,
      messageId,
      offeredPriceETB,
      buyerName,
      buyerContact,
      note,
    },
  };
}

export function buildOfferTelegramDeepLink(params: {
  channel: string;
  messageId: number;
  title: string;
  offeredPriceETB: number;
  note?: string | null;
}): string {
  const cleanChannel = params.channel.trim().replace(/^@+/, "").toLowerCase();
  const textParts = [
    `Hi @${cleanChannel}, I'd like to offer ${params.offeredPriceETB.toLocaleString("en-US")} ETB for "${params.title}" (ref #${params.messageId}) on Telegram Gebeya.`,
    params.note ? `Note: ${params.note}` : null,
  ].filter(Boolean);

  return `https://t.me/${encodeURIComponent(cleanChannel)}?text=${encodeURIComponent(
    textParts.join(" ")
  )}`;
}

export function buildBuyerContactLink(contact: string): string | null {
  const trimmed = contact.trim();
  if (!trimmed) return null;
  if (trimmed.startsWith("@")) {
    const handle = trimmed.replace(/^@+/, "");
    if (/^[a-zA-Z0-9_]{3,64}$/.test(handle)) {
      return `https://t.me/${encodeURIComponent(handle)}`;
    }
  }
  const digits = trimmed.replace(/[^\d+]/g, "");
  if (digits.length >= 9) {
    return `tel:${digits}`;
  }
  return null;
}
