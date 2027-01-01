import type { CurrencyCode } from "./currency";

export interface CountryMarketConfig {
  code: "ET" | "KE" | "UG" | "RW";
  name: string;
  nativeName: string;
  currency: CurrencyCode | "UGX" | "RWF";
  dialCode: string;
  defaultLocale: string;
  supportedLocales: string[];
  timezone: string;
  majorCities: string[];
  active: boolean;
}

/**
 * Mission 45: Pan-African multi-country marketplace configuration foundation.
 * Ethiopia (`ET`) is live and default; Kenya, Uganda & Rwanda can be enabled
 * cleanly without altering any existing Ethiopia URLs or MongoDB collections.
 */
export const EAST_AFRICA_MARKETS: Record<
  CountryMarketConfig["code"],
  CountryMarketConfig
> = {
  ET: {
    code: "ET",
    name: "Ethiopia",
    nativeName: "ኢትዮጵያ",
    currency: "ETB",
    dialCode: "+251",
    defaultLocale: "en-ET",
    supportedLocales: ["en", "am", "om", "ti"],
    timezone: "Africa/Addis_Ababa",
    majorCities: [
      "Addis Ababa",
      "Hawassa",
      "Adama",
      "Bahir Dar",
      "Dire Dawa",
      "Mekelle",
      "Gondar",
      "Jimma",
      "Harar",
    ],
    active: true,
  },
  KE: {
    code: "KE",
    name: "Kenya",
    nativeName: "Kenya",
    currency: "KES",
    dialCode: "+254",
    defaultLocale: "en-KE",
    supportedLocales: ["en", "sw"],
    timezone: "Africa/Nairobi",
    majorCities: ["Nairobi", "Mombasa", "Kisumu", "Nakuru", "Eldoret"],
    active: false,
  },
  UG: {
    code: "UG",
    name: "Uganda",
    nativeName: "Uganda",
    currency: "UGX",
    dialCode: "+256",
    defaultLocale: "en-UG",
    supportedLocales: ["en", "lg"],
    timezone: "Africa/Kampala",
    majorCities: ["Kampala", "Entebbe", "Jinja", "Mbarara", "Gulu"],
    active: false,
  },
  RW: {
    code: "RW",
    name: "Rwanda",
    nativeName: "U Rwanda",
    currency: "RWF",
    dialCode: "+250",
    defaultLocale: "en-RW",
    supportedLocales: ["en", "rw", "fr"],
    timezone: "Africa/Kigali",
    majorCities: ["Kigali", "Huye", "Musanze", "Rubavu"],
    active: false,
  },
};

export function getActiveMarkets(): CountryMarketConfig[] {
  return Object.values(EAST_AFRICA_MARKETS).filter((m) => m.active);
}
