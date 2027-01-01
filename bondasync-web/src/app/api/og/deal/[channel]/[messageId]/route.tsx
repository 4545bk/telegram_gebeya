import { ImageResponse } from "next/og";
import { loadProductWithSimilar } from "@/lib/listings";

export const dynamic = "force-dynamic";

interface DealPosterProps {
  params: Promise<{ channel: string; messageId: string }>;
}

/**
 * Mission 25 & 30: $0 Viral Deal Card Generator using Next.js built-in Satori (`next/og`).
 * Generates downloadable 1080x1920 vertical Stories (?format=story) or 1080x1080 square
 * Telegram/Instagram cards (?format=square) for any HuluTera listing.
 */
export async function GET(request: Request, { params }: DealPosterProps) {
  const { channel, messageId } = await params;
  const normalizedChannel = decodeURIComponent(channel).trim().toLowerCase();
  const parsedMsgId = Number.parseInt(messageId, 10);

  if (!normalizedChannel || !Number.isInteger(parsedMsgId) || parsedMsgId <= 0) {
    return new Response("Invalid listing", { status: 400 });
  }

  const { item } = await loadProductWithSimilar(normalizedChannel, parsedMsgId);
  if (!item) {
    return new Response("Listing not found", { status: 404 });
  }

  const url = new URL(request.url);
  const isStory = url.searchParams.get("format") !== "square";
  const width = 1080;
  const height = isStory ? 1920 : 1080;

  const priceText =
    typeof item.priceETB === "number"
      ? `${item.priceETB.toLocaleString("en-US")} ETB`
      : "Price on Request";
  const badgeText = item.priceDropPercent
    ? `PRICE DROP -${item.priceDropPercent}%`
    : item.dealPercentBelowMedian
      ? `${item.dealPercentBelowMedian}% BELOW MARKET`
      : "VERIFIED ETHIOPIAN DEAL";
  const photo = item.images[0] ?? null;

  return new ImageResponse(
    (
      <div
        style={{
          width: "100%",
          height: "100%",
          display: "flex",
          flexDirection: "column",
          justifyContent: "space-between",
          padding: isStory ? "72px 64px" : "48px 52px",
          background:
            "linear-gradient(160deg, #1C2430 0%, #111827 55%, #0B1018 100%)",
          color: "#FFFFFF",
          fontFamily: "system-ui, -apple-system, sans-serif",
        }}
      >
        {/* Top Brand + Deal Pill */}
        <div
          style={{
            display: "flex",
            alignItems: "center",
            justifyContent: "space-between",
          }}
        >
          <div style={{ display: "flex", alignItems: "center", gap: "18px" }}>
            <div
              style={{
                width: "60px",
                height: "60px",
                borderRadius: "16px",
                background: "#FFFFFF",
                color: "#1C2430",
                display: "flex",
                alignItems: "center",
                justifyContent: "center",
                fontSize: "34px",
                fontWeight: 900,
              }}
            >
              H
            </div>
            <div style={{ display: "flex", flexDirection: "column" }}>
              <span style={{ fontSize: "30px", fontWeight: 800 }}>HuluTera</span>
              <span style={{ fontSize: "18px", color: "#94A3B8" }}>
                Ethiopia&apos;s Telegram Marketplace
              </span>
            </div>
          </div>

          <div
            style={{
              background: "#F59E0B",
              color: "#111827",
              padding: "12px 24px",
              borderRadius: "999px",
              fontSize: "20px",
              fontWeight: 800,
              letterSpacing: "0.5px",
            }}
          >
            {badgeText}
          </div>
        </div>

        {/* Center Product Photo Card */}
        <div
          style={{
            display: "flex",
            flexDirection: "column",
            background: "#FFFFFF",
            borderRadius: "36px",
            overflow: "hidden",
            color: "#0F172A",
            boxShadow: "0 24px 64px rgba(0,0,0,0.45)",
          }}
        >
          {photo ? (
            <div
              style={{
                width: "100%",
                height: isStory ? "960px" : "520px",
                display: "flex",
                background: "#F1F5F9",
                overflow: "hidden",
              }}
            >
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src={photo}
                alt={item.title}
                style={{
                  width: "100%",
                  height: "100%",
                  objectFit: "cover",
                }}
              />
            </div>
          ) : (
            <div
              style={{
                width: "100%",
                height: isStory ? "640px" : "360px",
                display: "flex",
                alignItems: "center",
                justifyContent: "center",
                background: "#E2E8F0",
                fontSize: "40px",
                fontWeight: 800,
                color: "#334155",
              }}
            >
              @{item.channel}
            </div>
          )}

          <div
            style={{
              padding: isStory ? "44px 48px" : "28px 36px",
              display: "flex",
              flexDirection: "column",
              gap: "14px",
            }}
          >
            <div
              style={{
                fontSize: isStory ? "56px" : "44px",
                fontWeight: 900,
                color: "#1C2430",
                letterSpacing: "-1px",
              }}
            >
              {priceText}
            </div>
            <div
              style={{
                fontSize: isStory ? "36px" : "28px",
                fontWeight: 700,
                color: "#1E293B",
                lineHeight: 1.25,
              }}
            >
              {item.title.slice(0, 74)}
            </div>
            <div
              style={{
                display: "flex",
                alignItems: "center",
                justifyContent: "space-between",
                marginTop: "6px",
                fontSize: "24px",
                color: "#475569",
                fontWeight: 600,
              }}
            >
              <span>@{item.channel}</span>
              <span>{item.location || "Ethiopia"}</span>
            </div>
          </div>
        </div>

        {/* Bottom CTA Footer */}
        <div
          style={{
            display: "flex",
            alignItems: "center",
            justifyContent: "space-between",
            padding: "24px 32px",
            borderRadius: "24px",
            background: "rgba(255,255,255,0.08)",
            border: "1px solid rgba(255,255,255,0.16)",
          }}
        >
          <div style={{ display: "flex", flexDirection: "column" }}>
            <span style={{ fontSize: "24px", fontWeight: 700 }}>
              Compare prices across 139+ Ethiopian shops
            </span>
            <span style={{ fontSize: "20px", color: "#CBD5E1" }}>
              hulutera.com/p/{item.channel}/{item.messageId}
            </span>
          </div>
          <div
            style={{
              background: "#FFFFFF",
              color: "#1C2430",
              padding: "14px 28px",
              borderRadius: "999px",
              fontSize: "22px",
              fontWeight: 800,
            }}
          >
            hulutera.com
          </div>
        </div>
      </div>
    ),
    { width, height }
  );
}
