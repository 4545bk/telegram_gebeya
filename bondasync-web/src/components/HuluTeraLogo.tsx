"use client";

import { useId } from "react";

interface HuluTeraLogoProps {
  /**
   * "on-dark": crisp pure-white shopping bag + paper plane directly on Midnight Slate header (transparent H cutout).
   * "badge": rounded Midnight Slate squircle badge with crisp white bag + plane (ideal for light surfaces & loaders).
   * "on-light": crisp Midnight Slate shopping bag + paper plane directly on light canvas.
   */
  variant?: "on-dark" | "badge" | "on-light";
  /** Animates the Telegram paper plane smoothly launching out from the right leg of the H. */
  animated?: boolean;
  className?: string;
}

/**
 * Pure-vector HuluTera brand mark (Shopping Bag + Curved-H + Telegram Paper Plane).
 * Uses an SVG mask for the H cutout and semantic CSS tokens only (zero hardcoded hex),
 * staying razor-sharp from 28px mobile headers up to 4K displays.
 */
export function HuluTeraLogo({
  variant = "on-dark",
  animated = false,
  className = "h-9 w-9",
}: HuluTeraLogoProps) {
  const uid = useId().replace(/:/g, "");
  const maskId = `ht-h-cutout-${uid}`;

  const markColor =
    variant === "on-light" ? "text-brand" : "text-accent-ink";

  const svgMark = (
    <svg
      viewBox="12 7 48 48"
      fill="none"
      aria-hidden="true"
      className={`overflow-visible ${markColor} ${
        variant === "badge" ? "h-[78%] w-[78%]" : className
      }`}
    >
      <defs>
        {/* Mask punches out the curved-H cleanly so any underlying background shows through */}
        <mask id={maskId}>
          <rect x="0" y="0" width="70" height="64" fill="white" />
          <path
            d="M23.5 31.2H27.9V38.2H34.7C36.4 31.4 40.9 26.6 47.4 22.7L48.7 25.1C42.9 29.8 39.9 35.8 39.6 45.6H35.1V41.7H27.9V45.6H23.5V31.2Z"
            fill="black"
          />
        </mask>
      </defs>

      {/* Bag handle + body (subtle recoil pulse when animated) */}
      <g className={animated ? "ht-bag-anim" : undefined}>
        <path
          d="M24.2 24V18.4C24.2 14.1 27.6 10.8 31.8 10.8C36 10.8 39.4 14.1 39.4 18.4V24"
          stroke="currentColor"
          strokeWidth="3.8"
          strokeLinecap="round"
        />
        <path
          d="M19.5 22.8H44.1C45.2 22.8 46.1 23.6 46.25 24.7L49 48.2C49.2 50 47.8 51.6 45.95 51.6H17.65C15.8 51.6 14.4 50 14.6 48.2L17.35 24.7C17.5 23.6 18.4 22.8 19.5 22.8Z"
          fill="currentColor"
          mask={`url(#${maskId})`}
        />
      </g>

      {/* Glowing launch trail sweeping up the curved right leg of the H (loader mode only) */}
      {animated && (
        <path
          d="M36.5 41.2C37.4 33.4 40.8 27.8 48.2 22.8"
          stroke="currentColor"
          strokeWidth="2.2"
          strokeLinecap="round"
          className="ht-trail-anim"
        />
      )}

      {/* Telegram paper plane wing emerging from the right leg of the H */}
      <path
        d="M41.5 20.6L57.2 14.2L51.5 29.4L47.7 23.6L53.8 17L45.9 22.3L41.5 20.6Z"
        fill="currentColor"
        className={animated ? "ht-plane-anim" : undefined}
      />
    </svg>
  );

  if (variant === "badge") {
    return (
      <span
        className={`relative inline-flex items-center justify-center overflow-visible rounded-2xl bg-brand shadow-card ${className}`}
      >
        {svgMark}
      </span>
    );
  }

  return svgMark;
}

/**
 * Box-free centered brand loader: bold floating Midnight Slate HuluTera squircle
 * (Telegram paper plane launching from the right leg of H) + 3 rhythmic loading dots underneath.
 */
export function HuluTeraLoadingCard() {
  return (
    <div className="ht-loader-enter flex flex-col items-center gap-3.5">
      <HuluTeraLogo
        variant="badge"
        animated
        className="h-20 w-20 rounded-[22px] ring-2 ring-surface/85 shadow-lg"
      />
      <div className="flex items-center gap-2" aria-hidden="true">
        <span
          className="ht-dot size-2 rounded-full bg-brand ring-2 ring-surface/80"
          style={{ animationDelay: "0ms" }}
        />
        <span
          className="ht-dot size-2 rounded-full bg-brand ring-2 ring-surface/80"
          style={{ animationDelay: "160ms" }}
        />
        <span
          className="ht-dot size-2 rounded-full bg-brand ring-2 ring-surface/80"
          style={{ animationDelay: "320ms" }}
        />
      </div>
    </div>
  );
}
