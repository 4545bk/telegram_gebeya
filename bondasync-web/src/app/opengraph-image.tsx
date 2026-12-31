import { ImageResponse } from "next/og";

export const runtime = "edge";
export const alt = "HuluTera — Every Ethiopian Telegram Shop, One Search";
export const size = { width: 1200, height: 630 };
export const contentType = "image/png";

export default function OpenGraphImage() {
  return new ImageResponse(
    (
      <div
        style={{
          width: "100%",
          height: "100%",
          display: "flex",
          flexDirection: "column",
          justifyContent: "space-between",
          padding: "64px 72px",
          background:
            "linear-gradient(135deg, #FFFFFF 0%, #F4F7FB 60%, #E2E8F0 100%)",
          color: "#0F172A",
          fontFamily: "system-ui, -apple-system, sans-serif",
        }}
      >
        <div style={{ display: "flex", alignItems: "center", gap: "18px" }}>
          <svg width="64" height="64" viewBox="0 0 64 64" fill="none">
            <rect x="2" y="2" width="60" height="60" rx="15" fill="#1C2430" />
            <path
              d="M24.2 24V18.6C24.2 14.3 27.6 11 31.8 11C36 11 39.4 14.3 39.4 18.6V24"
              stroke="#FFFFFF"
              strokeWidth="3.4"
              strokeLinecap="round"
            />
            <path
              d="M19.5 22.8H44.1C45.2 22.8 46.1 23.6 46.25 24.7L49 48.2C49.2 50 47.8 51.6 45.95 51.6H17.65C15.8 51.6 14.4 50 14.6 48.2L17.35 24.7C17.5 23.6 18.4 22.8 19.5 22.8Z"
              fill="#FFFFFF"
            />
            <path
              d="M23.5 31.2H27.9V38.2H34.7C36.4 31.4 40.9 26.6 47.4 22.7L48.7 25.1C42.9 29.8 39.9 35.8 39.6 45.6H35.1V41.7H27.9V45.6H23.5V31.2Z"
              fill="#1C2430"
            />
            <path
              d="M41.5 20.6L57.2 14.2L51.5 29.4L47.7 23.6L53.8 17L45.9 22.3L41.5 20.6Z"
              fill="#FFFFFF"
            />
          </svg>
          <div style={{ display: "flex", flexDirection: "column" }}>
            <span
              style={{
                fontSize: "34px",
                fontWeight: 800,
                color: "#1C2430",
                letterSpacing: "-0.8px",
              }}
            >
              HuluTera
            </span>
            <span style={{ fontSize: "18px", color: "#52525B", fontWeight: 600 }}>
              hulutera.com · Ethiopia&apos;s Telegram Marketplace
            </span>
          </div>
        </div>

        <div style={{ display: "flex", flexDirection: "column", gap: "20px" }}>
          <div
            style={{
              fontSize: "62px",
              fontWeight: 800,
              lineHeight: 1.08,
              letterSpacing: "-1.5px",
              color: "#111827",
              maxWidth: "980px",
            }}
          >
            Every Ethiopian Telegram shop, one instant search.
          </div>
          <div
            style={{
              fontSize: "26px",
              color: "#3F3F46",
              maxWidth: "900px",
              lineHeight: 1.4,
            }}
          >
            Phones, cars, laptops, fashion, bonda, furniture &amp; jobs — filter by
            ETB price, city, and live availability. Zero commission.
          </div>
        </div>

        <div
          style={{
            display: "flex",
            alignItems: "center",
            justifyContent: "space-between",
            borderTop: "2px solid rgba(17, 24, 39, 0.08)",
            paddingTop: "24px",
          }}
        >
          <div style={{ display: "flex", gap: "14px", fontSize: "20px", fontWeight: 700 }}>
            <span
              style={{
                background: "#1C2430",
                color: "#FFFFFF",
                padding: "10px 22px",
                borderRadius: "999px",
              }}
            >
              Addis · Hawassa · Adama · Harar · Bahir Dar
            </span>
          </div>
          <span style={{ fontSize: "22px", fontWeight: 700, color: "#0284C7" }}>
            @HuluTeraBot
          </span>
        </div>
      </div>
    ),
    { ...size }
  );
}
