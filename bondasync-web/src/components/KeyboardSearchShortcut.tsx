"use client";

import { useEffect } from "react";

/**
 * Power-user desktop shortcut: pressing `/` outside any text field focuses
 * the primary search box smoothly.
 */
export function KeyboardSearchShortcut() {
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key !== "/" || e.ctrlKey || e.metaKey || e.altKey) return;
      const target = e.target as HTMLElement | null;
      if (
        target &&
        (target.tagName === "INPUT" ||
          target.tagName === "TEXTAREA" ||
          target.tagName === "SELECT" ||
          target.isContentEditable)
      ) {
        return;
      }

      const input =
        (document.getElementById("hero-global-search") as HTMLInputElement | null) ??
        (document.getElementById("catalog-search") as HTMLInputElement | null);
      if (!input) return;
      e.preventDefault();
      input.focus();
      input.select();
    };

    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, []);

  return null;
}
