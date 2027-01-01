import { NextResponse } from "next/server";
import { getAuthenticatedMerchantChannel } from "@/lib/merchant-auth";
import { checkRateLimit } from "@/lib/rate-limit";
import { cleanPaymentReference } from "@/lib/telebirr-verifier";

export const dynamic = "force-dynamic";

const ALLOWED_MIMES = new Set(["image/jpeg", "image/jpg", "image/png", "image/webp"]);
const MAX_BASE64_LENGTH = 4_500_000; // ~3.3 MB raw image

const RECEIPT_OCR_PROMPT = `
You are an expert OCR AI scanner specializing in Ethiopian payment receipts (Telebirr, CBE Birr, Commercial Bank of Ethiopia / CBE, Dashen Bank, Awash Bank, Bank of Abyssinia).
Examine the uploaded screenshot carefully and return ONLY valid JSON (no markdown fences):
{
  "isReceipt": true or false,
  "transactionCode": "string or null" (Unique transaction/reference code ONLY, uppercase, no labels or spaces. Telebirr starts with D e.g. DK..., DJ..., DI..., DH..., DG..., DA...; CBE starts with FT...),
  "amountETB": number or null (Principal transfer amount in ETB, excluding service fee/VAT),
  "receiverName": "string or null",
  "bankName": "Telebirr" | "CBE" | "CBE Birr" | "Bank of Abyssinia" | "Awash" | "Other",
  "confidenceScore": number (0.0 to 1.0),
  "reasonIfInvalid": "string or null"
}
`.trim();

const CANDIDATE_MODELS = [
  "gemini-2.5-flash-lite",
  "gemini-2.5-flash",
  "gemini-2.0-flash-lite",
  "gemini-2.0-flash",
];

interface ReceiptScanResult {
  isReceipt: boolean;
  transactionCode: string | null;
  amountETB: number | null;
  receiverName: string | null;
  bankName: string;
  confidenceScore: number;
  reasonIfInvalid: string | null;
}

export async function POST(request: Request) {
  const channel = await getAuthenticatedMerchantChannel();
  if (!channel) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const rl = checkRateLimit(request, {
    namespace: "merchant-receipt-scan",
    limit: 15,
    windowMs: 60 * 60_000,
  });
  if (!rl.allowed) {
    return NextResponse.json(
      { error: "Too many receipt scans. Please enter your reference code manually or try again later." },
      { status: 429, headers: { "Retry-After": String(rl.retryAfterSeconds) } }
    );
  }

  const apiKey = process.env.GEMINI_API_KEY?.trim();
  if (!apiKey) {
    return NextResponse.json(
      { error: "Receipt OCR is not configured on this server. Please type the transaction code manually." },
      { status: 503 }
    );
  }

  let body: Record<string, unknown>;
  try {
    body = (await request.json()) as Record<string, unknown>;
  } catch {
    return NextResponse.json({ error: "Invalid JSON body." }, { status: 400 });
  }

  const rawBase64 = typeof body.imageBase64 === "string" ? body.imageBase64.trim() : "";
  const cleanBase64 = rawBase64.replace(/^data:image\/[a-zA-Z0-9.+-]+;base64,/, "");
  if (cleanBase64.length < 100 || cleanBase64.length > MAX_BASE64_LENGTH) {
    return NextResponse.json(
      { error: "Receipt image must be under 3 MB." },
      { status: 400 }
    );
  }

  const rawMime = typeof body.mimeType === "string" ? body.mimeType.trim().toLowerCase() : "image/jpeg";
  const mimeType = ALLOWED_MIMES.has(rawMime)
    ? rawMime === "image/jpg"
      ? "image/jpeg"
      : rawMime
    : "image/jpeg";

  const modelsToTry = [
    process.env.GEMINI_MODEL?.trim(),
    ...CANDIDATE_MODELS,
  ].filter((m, idx, arr): m is string => Boolean(m) && arr.indexOf(m) === idx);

  for (const model of modelsToTry) {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 7500);
    try {
      const res = await fetch(
        `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent?key=${encodeURIComponent(apiKey)}`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          signal: controller.signal,
          body: JSON.stringify({
            contents: [
              {
                parts: [
                  { inlineData: { mimeType, data: cleanBase64 } },
                  { text: RECEIPT_OCR_PROMPT },
                ],
              },
            ],
            generationConfig: {
              temperature: 0.1,
              maxOutputTokens: 320,
              responseMimeType: "application/json",
            },
          }),
        }
      );
      clearTimeout(timer);
      if (!res.ok) continue;

      const data = (await res.json()) as {
        candidates?: Array<{ content?: { parts?: Array<{ text?: string; thought?: boolean }> } }>;
      };
      const parts = data.candidates?.[0]?.content?.parts ?? [];
      const text =
        parts.find((p) => typeof p.text === "string" && !p.thought)?.text ??
        parts[parts.length - 1]?.text;
      if (!text) continue;

      const jsonText = text.replace(/```json/gi, "").replace(/```/g, "").trim();
      const parsed = JSON.parse(jsonText) as Partial<ReceiptScanResult>;
      const cleanedCode =
        typeof parsed.transactionCode === "string" && parsed.transactionCode.trim()
          ? cleanPaymentReference(parsed.transactionCode)
          : null;

      return NextResponse.json({
        ok: true,
        isReceipt: Boolean(parsed.isReceipt),
        transactionCode: cleanedCode && cleanedCode.length >= 6 ? cleanedCode : null,
        amountETB:
          typeof parsed.amountETB === "number" && Number.isFinite(parsed.amountETB)
            ? parsed.amountETB
            : null,
        receiverName:
          typeof parsed.receiverName === "string" ? parsed.receiverName.trim().slice(0, 80) : null,
        bankName:
          typeof parsed.bankName === "string" ? parsed.bankName.trim().slice(0, 40) : "Other",
        confidenceScore:
          typeof parsed.confidenceScore === "number" && Number.isFinite(parsed.confidenceScore)
            ? Math.max(0, Math.min(1, parsed.confidenceScore))
            : 0,
        reasonIfInvalid:
          typeof parsed.reasonIfInvalid === "string"
            ? parsed.reasonIfInvalid.trim().slice(0, 160)
            : null,
      });
    } catch {
      clearTimeout(timer);
      continue;
    }
  }

  return NextResponse.json(
    {
      error: "Could not read the screenshot automatically right now. Please enter the transaction code manually.",
    },
    { status: 502 }
  );
}
