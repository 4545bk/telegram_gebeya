import { ImageResponse } from "next/og";

export const runtime = "edge";
export const size = { width: 1200, height: 630 };
export const contentType = "image/png";

interface ShopOgProps {
  params: Promise<{ shop: string }>;
}

export default async function ShopOpenGraphImage({ params }: ShopOgProps) {
  const { shop } = await params;
  const cleanHandle = decodeURIComponent(shop)
    .trim()
    .replace(/^@+/, "")
    .slice(0, 48);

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
            "linear-gradient(135deg, #FFFFFF 0%, #F4F7FB 65%, #E2E8F0 100%)",
          color: "#0F172A",
          fontFamily: "system-ui, -apple-system, sans-serif",
        }}
      >
        <div style={{ display: "flex", alignItems: "center", gap: "16px" }}>
          <div
            style={{
              width: "56px",
              height: "56px",
              borderRadius: "14px",
              background: "linear-gradient(135deg, #1E293B 0%, #0B111A 100%)",
              color: "#FFFFFF",
              display: "flex",
              alignItems: "center",
              justifyContent: "center",
              fontSize: "24px",
              fontWeight: 800,
            }}
          >
            HT
          </div>
          <span style={{ fontSize: "28px", fontWeight: 800, color: "#1C2430" }}>
            HuluTera Storefront
          </span>
        </div>

        <div style={{ display: "flex", flexDirection: "column", gap: "18px" }}>
          <div
            style={{
              fontSize: "68px",
              fontWeight: 800,
              letterSpacing: "-1.5px",
              color: "#111827",
            }}
          >
            @{cleanHandle}
          </div>
          <div style={{ fontSize: "28px", color: "#3F3F46", lineHeight: 1.35 }}>
            Browse live catalog, filter by ETB price, size &amp; availability —
            order directly on Telegram with zero commission.
          </div>
        </div>

        <div
          style={{
            display: "flex",
            alignItems: "center",
            justifyContent: "space-between",
            borderTop: "2px solid rgba(17, 24, 39, 0.08)",
            paddingTop: "24px",
            fontSize: "22px",
            fontWeight: 700,
          }}
        >
          <span style={{ color: "#52525B" }}>
            hulutera.com/s/{cleanHandle}
          </span>
          <span
            style={{
              background: "#1C2430",
              color: "#FFFFFF",
              padding: "10px 24px",
              borderRadius: "999px",
            }}
          >
            Shop Now →
          </span>
        </div>
      </div>
    ),
    { ...size }
  );
}
