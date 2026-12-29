"use client";

import { useEffect, useState } from "react";
import { ChevronLeft, ChevronRight, X, ZoomIn, ZoomOut } from "lucide-react";
import { Dialog } from "./Dialog";

interface ImageLightboxProps {
  open: boolean;
  images: string[];
  title: string;
  initialIndex?: number;
  onClose: () => void;
}

export function ImageLightbox({
  open,
  images,
  title,
  initialIndex = 0,
  onClose,
}: ImageLightboxProps) {
  const [idx, setIdx] = useState(initialIndex);
  const [zoomed, setZoomed] = useState(false);

  useEffect(() => {
    if (open) {
      setIdx(Math.max(0, Math.min(initialIndex, Math.max(0, images.length - 1))));
      setZoomed(false);
    }
  }, [open, initialIndex, images.length]);

  useEffect(() => {
    if (!open || images.length <= 1) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "ArrowRight") {
        setIdx((prev) => (prev + 1) % images.length);
        setZoomed(false);
      } else if (e.key === "ArrowLeft") {
        setIdx((prev) => (prev - 1 + images.length) % images.length);
        setZoomed(false);
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open, images.length]);

  const activeSrc = images[idx];

  return (
    <Dialog open={open} onClose={onClose} labelledBy="lightbox-title" size="lg">
      <div className="flex shrink-0 items-center justify-between gap-3 border-b border-line px-4 py-3">
        <div className="min-w-0">
          <h2 id="lightbox-title" className="truncate text-sm font-semibold text-ink">
            {title}
          </h2>
          {images.length > 1 && (
            <p className="text-xs text-ink-3 tabular-nums">
              Photo {idx + 1} of {images.length}
            </p>
          )}
        </div>

        <div className="flex shrink-0 items-center gap-1">
          <button
            type="button"
            onClick={() => setZoomed((z) => !z)}
            aria-label={zoomed ? "Zoom out" : "Zoom in 2x"}
            aria-pressed={zoomed}
            className="inline-flex min-h-11 items-center gap-1.5 rounded-xl border border-line bg-surface-2 px-3 text-xs font-semibold text-ink hover:border-line-strong"
          >
            {zoomed ? (
              <>
                <ZoomOut className="h-4 w-4" aria-hidden="true" />
                <span>1×</span>
              </>
            ) : (
              <>
                <ZoomIn className="h-4 w-4" aria-hidden="true" />
                <span>2×</span>
              </>
            )}
          </button>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close image zoom"
            className="inline-flex min-h-11 min-w-11 items-center justify-center rounded-full text-ink-2 hover:bg-surface-2 hover:text-ink"
          >
            <X className="h-5 w-5" aria-hidden="true" />
          </button>
        </div>
      </div>

      <div className="relative flex flex-1 items-center justify-center overflow-auto bg-surface-2 p-4">
        {activeSrc && (
          <img
            src={activeSrc}
            alt={`${title} — enlarged view ${idx + 1}`}
            referrerPolicy="no-referrer"
            onClick={() => setZoomed((z) => !z)}
            className={`cursor-zoom-in rounded-xl object-contain transition-transform duration-200 ${
              zoomed
                ? "max-h-none max-w-none scale-150 cursor-zoom-out sm:scale-[1.8]"
                : "max-h-[70dvh] w-auto max-w-full"
            }`}
          />
        )}

        {images.length > 1 && (
          <>
            <button
              type="button"
              onClick={() => {
                setIdx((prev) => (prev - 1 + images.length) % images.length);
                setZoomed(false);
              }}
              aria-label="Previous photo"
              className="absolute left-3 top-1/2 inline-flex min-h-11 min-w-11 -translate-y-1/2 items-center justify-center rounded-full border border-line bg-surface/90 text-ink shadow-card hover:bg-surface"
            >
              <ChevronLeft className="h-5 w-5" aria-hidden="true" />
            </button>
            <button
              type="button"
              onClick={() => {
                setIdx((prev) => (prev + 1) % images.length);
                setZoomed(false);
              }}
              aria-label="Next photo"
              className="absolute right-3 top-1/2 inline-flex min-h-11 min-w-11 -translate-y-1/2 items-center justify-center rounded-full border border-line bg-surface/90 text-ink shadow-card hover:bg-surface"
            >
              <ChevronRight className="h-5 w-5" aria-hidden="true" />
            </button>
          </>
        )}
      </div>
    </Dialog>
  );
}
