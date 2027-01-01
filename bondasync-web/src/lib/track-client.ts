"use client";

import type { AnalyticsEventType } from "./analytics";

interface TrackPayload {
  type: AnalyticsEventType;
  channel: string;
  messageId?: number | null;
}

export interface UtmSnapshot {
  utmSource: string | null;
  utmMedium: string | null;
  utmCampaign: string | null;
}

const UTM_STORAGE_KEY = "hulutera_utm_v1";

function cleanUtmToken(raw: string | null, maxLen = 48): string | null {
  if (!raw) return null;
  const cleaned = raw
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9_.-]+/g, "_")
    .slice(0, maxLen);
  return cleaned.length > 0 ? cleaned : null;
}

/**
 * Mission 29: Zero-cookie UTM campaign & referral attribution stored strictly in
 * first-party `sessionStorage` so TikTok, Telegram, and Google campaigns are measured cleanly.
 */
export function getSessionUtm(): UtmSnapshot {
  if (typeof window === "undefined") {
    return { utmSource: null, utmMedium: null, utmCampaign: null };
  }

  try {
    const params = new URLSearchParams(window.location.search);
    const src = cleanUtmToken(params.get("utm_source"), 48);
    const med = cleanUtmToken(params.get("utm_medium"), 48);
    const camp = cleanUtmToken(params.get("utm_campaign"), 64);

    if (src) {
      const fresh: UtmSnapshot = {
        utmSource: src,
        utmMedium: med ?? "referral",
        utmCampaign: camp ?? "none",
      };
      window.sessionStorage.setItem(UTM_STORAGE_KEY, JSON.stringify(fresh));
      return fresh;
    }

    const cached = window.sessionStorage.getItem(UTM_STORAGE_KEY);
    if (cached) {
      const parsed = JSON.parse(cached) as Partial<UtmSnapshot>;
      return {
        utmSource: cleanUtmToken(parsed.utmSource ?? null, 48),
        utmMedium: cleanUtmToken(parsed.utmMedium ?? null, 48),
        utmCampaign: cleanUtmToken(parsed.utmCampaign ?? null, 64),
      };
    }

    // Lightweight referrer fallback when no explicit UTM query is present
    const ref = document.referrer;
    if (ref) {
      const host = new URL(ref).hostname.toLowerCase();
      if (host && !host.includes("hulutera.com") && !host.includes("localhost")) {
        const inferredSource = host.includes("tiktok")
          ? "tiktok"
          : host.includes("t.me") || host.includes("telegram")
            ? "telegram"
            : host.includes("google")
              ? "google"
              : host.includes("facebook") || host.includes("fb.")
                ? "facebook"
                : host.replace(/^www\./, "").slice(0, 48);
        const inferred: UtmSnapshot = {
          utmSource: inferredSource,
          utmMedium: "organic_ref",
          utmCampaign: "none",
        };
        window.sessionStorage.setItem(UTM_STORAGE_KEY, JSON.stringify(inferred));
        return inferred;
      }
    }
  } catch {
    // Ignore storage/URL restrictions
  }

  return { utmSource: null, utmMedium: null, utmCampaign: null };
}

export function trackEvent(payload: TrackPayload): void {
  if (typeof window === "undefined") return;

  const utm = getSessionUtm();
  const body = JSON.stringify({
    type: payload.type,
    channel: payload.channel.trim().toLowerCase(),
    ...(payload.messageId ? { messageId: payload.messageId } : {}),
    ...(utm.utmSource ? { utmSource: utm.utmSource } : {}),
    ...(utm.utmMedium ? { utmMedium: utm.utmMedium } : {}),
    ...(utm.utmCampaign ? { utmCampaign: utm.utmCampaign } : {}),
  });

  try {
    if (
      typeof navigator !== "undefined" &&
      typeof navigator.sendBeacon === "function"
    ) {
      const blob = new Blob([body], { type: "application/json" });
      if (navigator.sendBeacon("/api/events", blob)) {
        return;
      }
    }
  } catch {
    // Fall back to keepalive fetch
  }

  void fetch("/api/events", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body,
    keepalive: true,
  }).catch(() => {});
}
