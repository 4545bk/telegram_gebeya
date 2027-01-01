"use client";

import { usePathname, useSearchParams } from "next/navigation";
import { Suspense, useCallback, useEffect, useRef, useState } from "react";
import { HuluTeraLogo } from "./HuluTeraLogo";

function ProgressBarInner() {
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const [progress, setProgress] = useState(0);
  const [visible, setVisible] = useState(false);
  const [showLogoOverlay, setShowLogoOverlay] = useState(false);
  const timerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const overlayTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const safetyTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const trickleRef = useRef<ReturnType<typeof setInterval> | null>(null);

  const stopTimers = useCallback(() => {
    if (timerRef.current) {
      clearTimeout(timerRef.current);
      timerRef.current = null;
    }
    if (overlayTimerRef.current) {
      clearTimeout(overlayTimerRef.current);
      overlayTimerRef.current = null;
    }
    if (safetyTimerRef.current) {
      clearTimeout(safetyTimerRef.current);
      safetyTimerRef.current = null;
    }
    if (trickleRef.current) {
      clearInterval(trickleRef.current);
      trickleRef.current = null;
    }
  }, []);

  const beginNavigation = useCallback(() => {
    stopTimers();
    // Top progress line starts after 40ms (0ms instant cache hits stay invisible)
    timerRef.current = setTimeout(() => {
      setVisible(true);
      setProgress(32);
      trickleRef.current = setInterval(() => {
        setProgress((prev) => (prev < 90 ? prev + (92 - prev) * 0.22 : prev));
      }, 140);
    }, 40);

    // Lightweight, non-dimming floating HuluTera pill appears ONLY if a slow network fetch takes >260ms
    overlayTimerRef.current = setTimeout(() => {
      setShowLogoOverlay(true);
    }, 260);

    // Safety cap: never stay stuck if a navigation is cancelled or returns 204
    safetyTimerRef.current = setTimeout(() => {
      stopTimers();
      setVisible(false);
      setShowLogoOverlay(false);
      setProgress(0);
    }, 8000);
  }, [stopTimers]);

  // Complete bar & dismiss animated logo whenever route finishes changing
  useEffect(() => {
    stopTimers();
    setShowLogoOverlay(false);
    if (visible) {
      setProgress(100);
      timerRef.current = setTimeout(() => {
        setVisible(false);
        setProgress(0);
      }, 200);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [pathname, searchParams]);

  // Listen to internal link taps and GET search form submits so feedback starts immediately
  useEffect(() => {
    const onClick = (event: MouseEvent) => {
      if (
        event.defaultPrevented ||
        event.metaKey ||
        event.ctrlKey ||
        event.shiftKey ||
        event.altKey ||
        event.button !== 0
      ) {
        return;
      }
      const target = event.target as HTMLElement | null;
      const anchor = target?.closest("a[href]") as HTMLAnchorElement | null;
      if (!anchor) return;
      if (anchor.target === "_blank" || anchor.hasAttribute("download")) return;

      const href = anchor.getAttribute("href");
      if (
        !href ||
        href.startsWith("#") ||
        href.startsWith("mailto:") ||
        href.startsWith("tel:")
      ) {
        return;
      }

      try {
        const dest = new URL(anchor.href, window.location.href);
        if (dest.origin !== window.location.origin) return;
        if (
          dest.pathname === window.location.pathname &&
          dest.search === window.location.search
        ) {
          return;
        }
      } catch {
        return;
      }

      beginNavigation();
    };

    const onSubmit = (event: SubmitEvent) => {
      if (event.defaultPrevented) return;
      const form = event.target as HTMLFormElement | null;
      if (!form) return;
      const method = (form.getAttribute("method") ?? "get").toLowerCase();
      if (method !== "get") return;
      const actionAttr = form.getAttribute("action");
      if (!actionAttr) return;
      try {
        const dest = new URL(actionAttr, window.location.href);
        if (dest.origin !== window.location.origin) return;
      } catch {
        return;
      }
      beginNavigation();
    };

    const onPageShow = () => {
      stopTimers();
      setVisible(false);
      setShowLogoOverlay(false);
      setProgress(0);
    };

    document.addEventListener("click", onClick, true);
    document.addEventListener("submit", onSubmit, true);
    window.addEventListener("pageshow", onPageShow);
    return () => {
      document.removeEventListener("click", onClick, true);
      document.removeEventListener("submit", onSubmit, true);
      window.removeEventListener("pageshow", onPageShow);
      stopTimers();
    };
  }, [beginNavigation, stopTimers]);

  if (!visible && !showLogoOverlay) return null;

  return (
    <>
      {visible && (
        <div
          aria-hidden="true"
          className="pointer-events-none fixed inset-x-0 top-0 z-[70] h-[2.5px] bg-transparent"
        >
          <div
            style={{ transform: `scaleX(${Math.max(0.05, progress / 100)})` }}
            className="h-full w-full origin-left bg-brand transition-transform duration-200 ease-out"
          />
        </div>
      )}

      {showLogoOverlay && (
        <div
          role="status"
          aria-live="polite"
          aria-label="Loading page"
          className="pointer-events-none fixed inset-x-0 top-[calc(4.5rem+var(--safe-top))] z-[65] flex justify-center sm:top-[calc(5.25rem+var(--safe-top))]"
        >
          <div className="ht-loader-enter inline-flex items-center gap-2 rounded-full border border-line bg-surface px-3.5 py-1.5 shadow-card">
            <HuluTeraLogo variant="badge" animated className="h-7 w-7 rounded-lg" />
            <span
              className="font-display text-xs font-bold tracking-tight text-brand"
              translate="no"
            >
              HuluTera
            </span>
          </div>
        </div>
      )}
    </>
  );
}

export function NavigationProgressBar() {
  return (
    <Suspense fallback={null}>
      <ProgressBarInner />
    </Suspense>
  );
}
