import type { MetadataRoute } from "next";

export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "Telegram Gebeya — Ethiopia Telegram Marketplace",
    short_name: "TG Gebeya",
    description:
      "Search phones, electronics, fashion, shoes, furniture, beauty, and cars synced live from public Ethiopian Telegram channels.",
    start_url: "/",
    display: "standalone",
    background_color: "#F6F4EF",
    theme_color: "#0E6B4E",
    orientation: "portrait-primary",
    categories: ["shopping", "lifestyle"],
    icons: [
      {
        src: "/icon.svg",
        sizes: "any",
        type: "image/svg+xml",
        purpose: "any",
      },
      {
        src: "/icon.svg",
        sizes: "any",
        type: "image/svg+xml",
        purpose: "maskable",
      },
    ],
  };
}
