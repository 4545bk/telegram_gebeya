export type AiProviderId = "groq" | "gemini" | "cloudflare";

export interface AiGenerationRequest {
  systemPrompt: string;
  userPrompt: string;
  maxTokens?: number;
  temperature?: number;
  timeoutMs?: number;
}

export interface AiGenerationResult {
  text: string;
  provider: AiProviderId;
}

export function getConfiguredAiProviders(): AiProviderId[] {
  const active: AiProviderId[] = [];
  if (process.env.GROQ_API_KEY?.trim()) active.push("groq");
  const geminiKey = process.env.GEMINI_API_KEY?.trim();
  if (geminiKey && geminiKey !== "your_gemini_api_key_here") {
    active.push("gemini");
  }
  if (
    process.env.CLOUDFLARE_ACCOUNT_ID?.trim() &&
    process.env.CLOUDFLARE_AI_TOKEN?.trim()
  ) {
    active.push("cloudflare");
  }
  return active;
}

async function fetchWithTimeout(
  url: string,
  init: RequestInit,
  timeoutMs: number
): Promise<Response> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    return await fetch(url, { ...init, signal: controller.signal });
  } finally {
    clearTimeout(timer);
  }
}

async function callGroq(
  req: AiGenerationRequest,
  timeoutMs: number
): Promise<string | null> {
  const apiKey = process.env.GROQ_API_KEY?.trim();
  if (!apiKey) return null;
  const model = process.env.GROQ_MODEL?.trim() || "llama-3.1-8b-instant";

  const res = await fetchWithTimeout(
    "https://api.groq.com/openai/v1/chat/completions",
    {
      method: "POST",
      headers: {
        Authorization: `Bearer ${apiKey}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        model,
        temperature: req.temperature ?? 0.35,
        max_tokens: req.maxTokens ?? 220,
        messages: [
          { role: "system", content: req.systemPrompt },
          { role: "user", content: req.userPrompt },
        ],
      }),
    },
    timeoutMs
  );
  if (!res.ok) return null;
  const data = (await res.json()) as {
    choices?: Array<{ message?: { content?: string } }>;
  };
  return data.choices?.[0]?.message?.content?.trim() || null;
}

async function callGemini(
  req: AiGenerationRequest,
  timeoutMs: number
): Promise<string | null> {
  const apiKey = process.env.GEMINI_API_KEY?.trim();
  if (!apiKey || apiKey === "your_gemini_api_key_here") return null;
  const model = process.env.GEMINI_CONCIERGE_MODEL?.trim() || "gemini-2.5-flash-lite";

  const res = await fetchWithTimeout(
    `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent?key=${encodeURIComponent(apiKey)}`,
    {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        systemInstruction: { parts: [{ text: req.systemPrompt }] },
        contents: [{ role: "user", parts: [{ text: req.userPrompt }] }],
        generationConfig: {
          temperature: req.temperature ?? 0.35,
          maxOutputTokens: req.maxTokens ?? 220,
        },
      }),
    },
    timeoutMs
  );
  if (!res.ok) return null;
  const data = (await res.json()) as {
    candidates?: Array<{ content?: { parts?: Array<{ text?: string }> } }>;
  };
  return data.candidates?.[0]?.content?.parts?.[0]?.text?.trim() || null;
}

async function callCloudflareWorkersAi(
  req: AiGenerationRequest,
  timeoutMs: number
): Promise<string | null> {
  const accountId = process.env.CLOUDFLARE_ACCOUNT_ID?.trim();
  const token = process.env.CLOUDFLARE_AI_TOKEN?.trim();
  if (!accountId || !token) return null;
  const model =
    process.env.CLOUDFLARE_AI_MODEL?.trim() || "@cf/meta/llama-3.1-8b-instruct-fast";

  const res = await fetchWithTimeout(
    `https://api.cloudflare.com/client/v4/accounts/${encodeURIComponent(accountId)}/ai/run/${model}`,
    {
      method: "POST",
      headers: {
        Authorization: `Bearer ${token}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        max_tokens: req.maxTokens ?? 220,
        temperature: req.temperature ?? 0.35,
        messages: [
          { role: "system", content: req.systemPrompt },
          { role: "user", content: req.userPrompt },
        ],
      }),
    },
    timeoutMs
  );
  if (!res.ok) return null;
  const data = (await res.json()) as {
    result?: { response?: string };
  };
  return data.result?.response?.trim() || null;
}

/**
 * Legitimate Multi-Provider Waterfall: Groq -> Google Gemini -> Cloudflare Workers AI.
 * Each provider uses 1 official account with strict timeouts and graceful null fallback
 * so HuluTera never blocks or fails if an external AI provider is down or rate-limited.
 */
export async function generateGroundedText(
  req: AiGenerationRequest
): Promise<AiGenerationResult | null> {
  const timeoutMs = req.timeoutMs ?? 4500;
  const providers = getConfiguredAiProviders();

  for (const provider of providers) {
    try {
      let text: string | null = null;
      if (provider === "groq") text = await callGroq(req, timeoutMs);
      else if (provider === "gemini") text = await callGemini(req, timeoutMs);
      else if (provider === "cloudflare") text = await callCloudflareWorkersAi(req, timeoutMs);

      if (text && text.length >= 12) {
        return { text, provider };
      }
    } catch {
      // Fall through silently to the next configured provider
    }
  }

  return null;
}
