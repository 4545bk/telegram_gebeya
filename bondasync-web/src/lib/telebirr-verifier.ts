/**
 * Official Ethio Telecom Telebirr Receipt Verifier + OCR Code Cleaner
 * Adapted cleanly from ethioxhub's proven 5-gate verification architecture.
 *
 * Security gates before auto-approving any merchant Boost:
 *  1. Non-synthetic Telebirr TXN code format (rejects DJ12345678 / DJAAAAAAAA)
 *  2. Official Ethio Telecom receipt status is Completed / Success / ተጠናቋል
 *  3. Credited party name strictly matches configured TELEBIRR_RECIPIENT_NAME
 *  4. Credited phone trailing 4 digits match configured TELEBIRR_RECIPIENT_PHONE
 *  5. Settled amount matches plan amountETB (within ±2 ETB tolerance)
 *
 * Whenever TELEBIRR_RECIPIENT_NAME is unset or Ethio Telecom is slow/unreachable,
 * returns `FALLBACK_MANUAL` so manual approval in /admin/revenue works with zero breakage.
 */

const BROWSER_UA =
  "Mozilla/5.0 (Linux; Android 14; Pixel 7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0.0.0 Mobile Safari/537.36";

export interface ParsedTelebirrReceipt {
  txnId: string;
  completed: boolean;
  recipientName: string | null;
  recipientAccount: string | null;
  amountETB: number | null;
}

export interface TelebirrVerificationResult {
  status: "VERIFIED" | "MISMATCH" | "NOT_FOUND" | "INVALID_FORMAT" | "FALLBACK_MANUAL";
  txnId: string;
  reason: string;
  receipt?: ParsedTelebirrReceipt;
}

/** Fixes common OCR misreads on Telebirr transaction IDs (0J->DJ, 0K->DK, D1->DI). */
export function normalizeTelebirrCode(raw: string): string {
  if (!raw || typeof raw !== "string") return "";
  let clean = raw.toUpperCase().replace(/[^A-Z0-9]/g, "");
  if (clean.length >= 8 && clean.length <= 16) {
    if (clean.startsWith("0J") || clean.startsWith("OJ")) clean = "DJ" + clean.slice(2);
    if (clean.startsWith("0K") || clean.startsWith("OK")) clean = "DK" + clean.slice(2);
    if (clean.startsWith("0I") || clean.startsWith("OI")) clean = "DI" + clean.slice(2);
    if (clean.startsWith("0H") || clean.startsWith("OH")) clean = "DH" + clean.slice(2);
    if (clean.startsWith("D1")) clean = "DI" + clean.slice(2);
  }
  if (clean.length === 9 && /^D[H-Z]/.test(clean) && clean.includes("U")) {
    clean = clean.replace("U", "IJ");
  }
  return clean;
}

export function isPlausibleTelebirrCode(raw: string): boolean {
  const clean = normalizeTelebirrCode(raw);
  if (clean.length < 8 || clean.length > 14) return false;
  if (/^FT\d{2}/i.test(clean)) return false; // CBE reference, not Telebirr
  if (/(.)\1{4,}/.test(clean)) return false;
  if (clean.includes("12345") || clean.includes("00000")) return false;
  if (clean.endsWith("TEST")) return false;
  return /^[A-Z0-9]{8,14}$/.test(clean);
}

export function cleanPaymentReference(raw: string): string {
  const str = (raw || "")
    .trim()
    .toUpperCase()
    .replace(
      /^(?:TRANSACTION\s*(?:NO|NUMBER|ID)?|TXN|REF\s*(?:NO|NUMBER)?|TX|ID|#)[:\s.\-፡]*/i,
      ""
    )
    .replace(/(?:\s*(?:QR\s*CODE|QR|BARCODE|CODE|RECEIPT|SCAN|FINISHED))$/i, "")
    .trim();
  const cbe = str.match(/\b(FT[A-Z0-9]{6,16})\b/);
  if (cbe?.[1]) return cbe[1];
  const tb = str.match(/\b([D0O][A-Z0-9]{7,13})\b/);
  if (tb?.[1]) return normalizeTelebirrCode(tb[1]);
  return str.replace(/[^A-Z0-9-]/g, "").slice(0, 32);
}

function stripHtmlToText(html: string): string {
  return String(html || "")
    .replace(/<script[\s\S]*?<\/script>/gi, " ")
    .replace(/<style[\s\S]*?<\/style>/gi, " ")
    .replace(/<\/(?:tr|div|p|li|td|th)>/gi, " | ")
    .replace(/<br\s*\/?>/gi, " ")
    .replace(/<[^>]+>/g, " ")
    .replace(/&nbsp;/g, " ")
    .replace(/&amp;/g, "&")
    .replace(/\s+/g, " ")
    .trim();
}

export function parseTelebirrReceiptHtml(
  html: string,
  txnId: string
): ParsedTelebirrReceipt | null {
  const text = stripHtmlToText(html);
  if (!text || text.length < 40) return null;
  if (/not\s*found|invalid\s*receipt|no\s*record|404/i.test(text)) return null;

  const completed = /\b(?:completed|success(?:ful)?)\b|ተጠናቋል/i.test(text);

  const nameMatch = text.match(
    /(?:Credited\s+Party\s+name|የተቀባይ\s+ስም)\s*[:|]\s*([^|]{3,70})/i
  );
  const accountMatch = text.match(
    /(?:Credited\s+party\s+account\s+no|የተቀባይ\s+ቁጥር)\s*[:|]\s*([0-9*+\s-]{6,20})/i
  );
  const amountMatch =
    text.match(/(?:Settled\s+Amount|የተከፈለው\s+መጠን)\s*[:|]\s*([\d,]+(?:\.\d{1,2})?)/i) ??
    text.match(/([\d,]+(?:\.\d{1,2})?)\s*(?:Birr|ETB|ብር)/i);

  const parsedAmount = amountMatch?.[1]
    ? Number(amountMatch[1].replace(/,/g, ""))
    : Number.NaN;

  return {
    txnId,
    completed,
    recipientName: nameMatch?.[1]?.trim() || null,
    recipientAccount: accountMatch?.[1]?.replace(/\s+/g, "").trim() || null,
    amountETB: Number.isFinite(parsedAmount) ? parsedAmount : null,
  };
}

export async function verifyTelebirrBoostReceipt(params: {
  receiptRef: string;
  expectedAmountETB: number;
  timeoutMs?: number;
}): Promise<TelebirrVerificationResult> {
  const cleanId = normalizeTelebirrCode(params.receiptRef);
  if (!isPlausibleTelebirrCode(cleanId)) {
    return {
      status: "INVALID_FORMAT",
      txnId: cleanId,
      reason: "Reference does not match Telebirr transaction ID format.",
    };
  }

  const expectedName = process.env.TELEBIRR_RECIPIENT_NAME?.trim() || "";
  const expectedPhone = (process.env.TELEBIRR_RECIPIENT_PHONE || "").replace(/\D/g, "");
  if (!expectedName || expectedPhone.length < 4) {
    return {
      status: "FALLBACK_MANUAL",
      txnId: cleanId,
      reason:
        "TELEBIRR_RECIPIENT_NAME / TELEBIRR_RECIPIENT_PHONE not configured — queued for manual admin review.",
    };
  }

  const relayBase = process.env.TELEBIRR_RECEIPT_RELAY_URL?.trim().replace(/\/+$/, "");
  const targetUrl = relayBase
    ? `${relayBase}/receipt/${encodeURIComponent(cleanId)}`
    : `https://transactioninfo.ethiotelecom.et/receipt/${encodeURIComponent(cleanId)}`;

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), params.timeoutMs ?? 8000);

  try {
    const res = await fetch(targetUrl, {
      headers: {
        "User-Agent": BROWSER_UA,
        Accept: "text/html,application/xhtml+xml",
      },
      signal: controller.signal,
    });
    clearTimeout(timer);

    if (res.status === 404) {
      return {
        status: "NOT_FOUND",
        txnId: cleanId,
        reason: "Ethio Telecom returned 404 — receipt not found.",
      };
    }
    if (!res.ok) {
      return {
        status: "FALLBACK_MANUAL",
        txnId: cleanId,
        reason: `Ethio Telecom receipt server returned HTTP ${res.status} — queued for manual review.`,
      };
    }

    const html = await res.text();
    const parsed = parseTelebirrReceiptHtml(html, cleanId);
    if (!parsed) {
      return {
        status: "FALLBACK_MANUAL",
        txnId: cleanId,
        reason: "Could not parse receipt HTML cleanly — queued for manual review.",
      };
    }

    if (!parsed.completed) {
      return {
        status: "MISMATCH",
        txnId: cleanId,
        reason: "Receipt status is not Completed.",
        receipt: parsed,
      };
    }

    // Gate 3: Recipient name match (all words >= 3 chars)
    const expectedWords = expectedName
      .toLowerCase()
      .split(/\s+/)
      .filter((w) => w.length >= 3);
    const actualNameLower = (parsed.recipientName || "").toLowerCase();
    const nameMatched =
      expectedWords.length > 0 &&
      expectedWords.every((w) => actualNameLower.includes(w));
    if (!nameMatched) {
      return {
        status: "MISMATCH",
        txnId: cleanId,
        reason: "Recipient name on official receipt does not match configured Telebirr account.",
        receipt: parsed,
      };
    }

    // Gate 4: Trailing 4 phone digits match
    const expectedTail = expectedPhone.slice(-4);
    const actualDigits = (parsed.recipientAccount || "").replace(/\D/g, "");
    if (!actualDigits.endsWith(expectedTail)) {
      return {
        status: "MISMATCH",
        txnId: cleanId,
        reason: "Recipient account digits do not match configured Telebirr phone.",
        receipt: parsed,
      };
    }

    // Gate 5: Settled amount check (±2 ETB tolerance)
    if (
      parsed.amountETB === null ||
      parsed.amountETB < params.expectedAmountETB - 2
    ) {
      return {
        status: "MISMATCH",
        txnId: cleanId,
        reason: `Settled amount (${parsed.amountETB ?? "?"} ETB) is below required plan price (${params.expectedAmountETB} ETB).`,
        receipt: parsed,
      };
    }

    return {
      status: "VERIFIED",
      txnId: cleanId,
      reason: "Verified against Ethio Telecom official Telebirr receipt server.",
      receipt: parsed,
    };
  } catch {
    clearTimeout(timer);
    return {
      status: "FALLBACK_MANUAL",
      txnId: cleanId,
      reason: "Ethio Telecom receipt lookup timed out — queued for manual review.",
    };
  }
}
