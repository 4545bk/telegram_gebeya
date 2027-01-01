"use client";

import Image from "next/image";
import { useState } from "react";
import { useLanguage } from "../LanguageProvider";

interface ProductGalleryProps {
  images: string[];
  title: string;
  isSold?: boolean;
  onImageTap?: (index: number) => void;
}

export function ProductGallery({
  images,
  title,
  isSold = false,
  onImageTap,
}: ProductGalleryProps) {
  const { locale } = useLanguage();
  const [index, setIndex] = useState(0);

  if (images.length === 0) {
    return (
      <div className="flex aspect-square max-h-[380px] w-full items-center justify-center bg-surface-2 text-xs text-ink-3">
        {locale === "am" ? "ምስል የለም" : "No photo"}
      </div>
    );
  }

  return (
    <div>
      <div
        className="flex snap-x snap-mandatory overflow-x-auto overscroll-x-contain [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
        onScroll={(e) => {
          const el = e.currentTarget;
          if (el.clientWidth > 0) {
            setIndex(Math.round(el.scrollLeft / el.clientWidth));
          }
        }}
      >
        {images.map((src, i) => (
          <button
            key={`${src}-${i}`}
            type="button"
            onClick={() => onImageTap?.(i)}
            aria-label={`${title}, photo ${i + 1} of ${images.length}`}
            className="relative aspect-square max-h-[380px] w-full shrink-0 snap-center snap-always bg-surface-2"
          >
            <Image
              src={src}
              alt={`${title}, photo ${i + 1} of ${images.length}`}
              fill
              sizes="(max-width: 768px) 100vw, 50vw"
              priority={i === 0}
              className="object-contain"
            />
            {isSold && i === 0 && (
              <span
                className="absolute left-3 top-3 rounded bg-ink px-2.5 py-1 text-xs font-semibold text-surface"
                lang="am"
              >
                ተሽጧል
              </span>
            )}
          </button>
        ))}
      </div>
      {images.length > 1 && (
        <div className="flex justify-center gap-2.5 py-2.5" aria-hidden="true">
          {images.map((src, i) => (
            <span
              key={`${src}-${i}`}
              className={`size-2 rounded-full transition-colors ${
                i === index ? "bg-brand" : "bg-line-strong"
              }`}
            />
          ))}
        </div>
      )}
    </div>
  );
}
