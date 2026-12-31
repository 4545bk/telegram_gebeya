"use client";

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useState,
  type ReactNode,
} from "react";
import { normalizeCityParam, type EthiopianCityName } from "@/lib/cities";

const STORAGE_KEY = "hulutera_city_v1";

interface CityContextValue {
  city: EthiopianCityName | null;
  strictCity: boolean;
  setCity: (city: EthiopianCityName | null) => void;
  setStrictCity: (strict: boolean) => void;
}

const CityContext = createContext<CityContextValue>({
  city: null,
  strictCity: false,
  setCity: () => undefined,
  setStrictCity: () => undefined,
});

export function CityProvider({ children }: { children: ReactNode }) {
  const [city, setCityState] = useState<EthiopianCityName | null>(null);
  const [strictCity, setStrictCityState] = useState(false);

  useEffect(() => {
    try {
      const urlParams = new URLSearchParams(window.location.search);
      const fromUrl = normalizeCityParam(urlParams.get("city"));
      const strictFromUrl =
        urlParams.get("strictCity") === "1" || urlParams.get("strictCity") === "true";

      if (fromUrl) {
        setCityState(fromUrl);
        setStrictCityState(strictFromUrl);
        return;
      }

      const raw = window.localStorage.getItem(STORAGE_KEY);
      if (!raw) return;
      const parsed = JSON.parse(raw) as {
        city?: string | null;
        strictCity?: boolean;
      };
      const normalized = normalizeCityParam(parsed.city);
      if (normalized) {
        setCityState(normalized);
        setStrictCityState(Boolean(parsed.strictCity));
      }
    } catch {
      // Ignore storage errors in restricted webviews
    }
  }, []);

  const persist = useCallback(
    (nextCity: EthiopianCityName | null, nextStrict: boolean) => {
      try {
        if (!nextCity) {
          window.localStorage.removeItem(STORAGE_KEY);
        } else {
          window.localStorage.setItem(
            STORAGE_KEY,
            JSON.stringify({ city: nextCity, strictCity: nextStrict })
          );
        }
      } catch {
        // Ignore storage errors
      }
    },
    []
  );

  const setCity = useCallback(
    (nextCity: EthiopianCityName | null) => {
      setCityState(nextCity);
      const nextStrict = nextCity ? strictCity : false;
      if (!nextCity) setStrictCityState(false);
      persist(nextCity, nextStrict);
    },
    [persist, strictCity]
  );

  const setStrictCity = useCallback(
    (nextStrict: boolean) => {
      const safeStrict = city ? nextStrict : false;
      setStrictCityState(safeStrict);
      persist(city, safeStrict);
    },
    [city, persist]
  );

  return (
    <CityContext.Provider value={{ city, strictCity, setCity, setStrictCity }}>
      {children}
    </CityContext.Provider>
  );
}

export function useCity() {
  return useContext(CityContext);
}
