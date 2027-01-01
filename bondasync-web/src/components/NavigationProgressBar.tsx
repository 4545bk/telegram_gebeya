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
    // Top progress line starts after 60ms (0ms instant cache hits stay clean)
    timerRef.current = setTimeout(() => {
      setVisible(true);
      setProgress(28);
      trickleRef.current = setInterval(() => {
        setProgress((prev) => (prev < 88 ? prev + (90 - prev) * 0.18 : prev));
      }, 160);
    }, 60);

    // Signature animated HuluTera logo appears smoothly if navigation takes >110ms
    overlayTimerRef.current = setTimeout(() => {
      setShowLogoOverlay(true);
    }, 110);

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
          className="pointer-events-none fixed inset-0 z-[65] flex items-center justify-center bg-canvas/35 backdrop-blur-[2px]"
        >
          <div className="ht-loader-enter flex flex-col items-center gap-2 rounded-3xl border border-line bg-surface/95 px-6 py-5 shadow-card">
            <HuluTeraLogo variant="badge" animated className="h-14 w-14" />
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
