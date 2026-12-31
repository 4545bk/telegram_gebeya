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
          <div
            style={{
              width: "64px",
              height: "64px",
              borderRadius: "16px",
              background: "linear-gradient(135deg, #1E293B 0%, #0B111A 100%)",
              color: "#FFFFFF",
              display: "flex",
              alignItems: "center",
              justifyContent: "center",
              fontSize: "28px",
              fontWeight: 800,
              letterSpacing: "-1px",
            }}
          >
            HT
          </div>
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
