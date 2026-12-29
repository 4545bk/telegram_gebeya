"use client";

import type { AnalyticsEventType } from "./analytics";

interface TrackPayload {
  type: AnalyticsEventType;
  channel: string;
  messageId?: number | null;
}

export function trackEvent(payload: TrackPayload): void {
  if (typeof window === "undefined") return;

  const body = JSON.stringify({
    type: payload.type,
    channel: payload.channel.trim().toLowerCase(),
    ...(payload.messageId ? { messageId: payload.messageId } : {}),
  });

  try {
    if (typeof navigator !== "undefined" && typeof navigator.sendBeacon === "function") {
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
