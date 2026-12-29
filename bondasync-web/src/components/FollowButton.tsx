"use client";

import { useEffect, useState } from "react";
import { Heart } from "lucide-react";
import { haptic } from "@/lib/telegram";
import {
  isChannelFollowed,
  subscribeTasteProfile,
  toggleFollowChannel,
} from "@/lib/taste";
import { useLanguage } from "./LanguageProvider";

interface FollowButtonProps {
  channel: string;
  compact?: boolean;
}

export function FollowButton({ channel, compact = false }: FollowButtonProps) {
  const { locale } = useLanguage();
  const [followed, setFollowed] = useState(false);

  useEffect(() => {
    const sync = () => setFollowed(isChannelFollowed(channel));
    sync();
    return subscribeTasteProfile(sync);
  }, [channel]);

  const handleToggle = (e: React.MouseEvent<HTMLButtonElement>) => {
    e.preventDefault();
    e.stopPropagation();
    haptic("light");
    const next = toggleFollowChannel(channel);
    setFollowed(next);
  };

  const label = followed
    ? locale === "am"
      ? "በመከታተል ላይ"
      : "Following"
    : locale === "am"
      ? "ተከተል"
      : "Follow";

  return (
    <button
      type="button"
      aria-pressed={followed}
      aria-label={followed ? `Unfollow @${channel}` : `Follow @${channel}`}
      onClick={handleToggle}
      className={`inline-flex items-center justify-center gap-1.5 rounded-full border font-semibold transition-colors ${
        compact ? "min-h-10 px-3 text-xs" : "min-h-11 px-4 text-sm"
      } ${
        followed
          ? "border-accent/40 bg-accent-soft text-accent"
          : "border-line bg-surface text-ink hover:border-line-strong hover:text-accent"
      }`}
    >
      <Heart
        className={`h-3.5 w-3.5 ${followed ? "fill-accent text-accent" : ""}`}
        aria-hidden="true"
      />
      <span>{label}</span>
    </button>
  );
}
