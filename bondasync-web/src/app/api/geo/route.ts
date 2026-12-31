import { NextResponse } from "next/server";
import { detectEthiopianCity } from "@/lib/cities";

export const dynamic = "force-dynamic";

const DIASPORA_COUNTRIES = new Set([
  "US",
  "CA",
  "GB",
  "DE",
  "FR",
  "NL",
  "SE",
  "NO",
  "IT",
  "CH",
  "AU",
  "AE",
  "SA",
]);

function decodeHeaderValue(raw: string | null): string | null {
  if (!raw) return null;
  const trimmed = raw.trim();
  if (!trimmed) return null;
  try {
    return decodeURIComponent(trimmed);
  } catch {
    return trimmed;
  }
}

/**
 * Zero-DB Edge Geolocation (Cloudflare cf-ipcountry first, Vercel x-vercel-ip-country fallback).
 * Strictly defaults to Ethiopia (ET) when headers are absent in local dev.
 */
export async function GET(request: Request) {
  const cfCountry = (request.headers.get("cf-ipcountry") || "")
    .trim()
    .toUpperCase();
  const vercelCountry = (request.headers.get("x-vercel-ip-country") || "")
    .trim()
    .toUpperCase();
  const country =
    (cfCountry && cfCountry !== "XX" && cfCountry !== "T1" ? cfCountry : "") ||
    vercelCountry ||
    "ET";

  const city =
    decodeHeaderValue(request.headers.get("cf-ipcity")) ||
    decodeHeaderValue(request.headers.get("x-vercel-ip-city")) ||
    null;

  const ethiopianCity = city ? detectEthiopianCity(city) : null;
  const isEthiopia = country === "ET";
  const isDiaspora = DIASPORA_COUNTRIES.has(country);

  return NextResponse.json(
    {
      ok: true,
      country,
      city,
      ethiopianCity,
      isEthiopia,
      isDiaspora,
      regionMode: isDiaspora ? "DIASPORA" : "ET_LOCAL",
    },
    {
      headers: {
        "Cache-Control": "private, no-cache, no-store, must-revalidate",
        "CDN-Cache-Control": "no-store",
        "Vercel-CDN-Cache-Control": "no-store",
      },
    }
  );
}
