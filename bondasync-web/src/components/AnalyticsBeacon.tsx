"use client";

import { useEffect } from "react";
import type { AnalyticsEventType } from "@/lib/analytics";
import { trackEvent } from "@/lib/track-client";

interface AnalyticsBeaconProps {
  type: Extract<AnalyticsEventType, "shop_view" | "product_view">;
  channel: string;
  messageId?: number;
}

const DEDUPE_WINDOW_MS = 10 * 60 * 1000;

export function AnalyticsBeacon({
  type,
  channel,
  messageId,
}: AnalyticsBeaconProps) {
  useEffect(() => {
    const key = `tg_ev_${type}_${channel}_${messageId ?? "all"}`;
    try {
      const prev = window.sessionStorage.getItem(key);
      if (prev && Date.now() - Number(prev) < DEDUPE_WINDOW_MS) {
        return;
      }
      window.sessionStorage.setItem(key, String(Date.now()));
    } catch {
      // Proceed even if sessionStorage is unavailable
    }

    trackEvent({ type, channel, messageId });
  }, [type, channel, messageId]);

  return null;
}
