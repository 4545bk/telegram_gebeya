const SPAM_CHANNEL_REGEX =
  /\b(?:1xbet|betking|habeshabet|vamosbet|aviator|casino|gambling|betting|fixed\s*match|forex\s*signal|crypto\s*signal|ponzi|porn|xxx|nsfw|onlyfans|escort|hacked\s*accounts)\b/i;

export function parseSubmittedHandle(raw: string): {
  handle: string | null;
  error?: string;
} {
  const trimmed = raw.trim();
  if (!trimmed) {
    return { handle: null, error: "Enter a public Telegram channel handle or link." };
  }
  if (/t\.me\/(?:\+|joinchat\/)/i.test(trimmed) || trimmed.startsWith("+")) {
    return {
      handle: null,
      error:
        "Private invite links (t.me/+...) cannot be auto-scraped. Enter a public @username channel or add @HuluTeraBot to your group.",
    };
  }

  const handle = trimmed
    .replace(/^https?:\/\/(?:www\.)?t\.me\/(?:s\/)?/i, "")
    .replace(/^t\.me\/(?:s\/)?/i, "")
    .replace(/^@+/, "")
    .split(/[/?#\s]/)[0]
    ?.trim()
    .toLowerCase();

  if (!handle || !/^[a-z0-9_]{4,64}$/.test(handle)) {
    return {
      handle: null,
      error: "Enter a valid Telegram username (4–64 letters, numbers, or underscores).",
    };
  }
  if (handle.endsWith("bot")) {
    return {
      handle: null,
      error: "Bot usernames cannot be submitted as shops. Enter your public channel @username.",
    };
  }
  return { handle };
}

export function isBlockedChannelContent(
  handle: string,
  title: string,
  bio: string
): boolean {
  const combined = `${handle} ${title} ${bio}`;
  return SPAM_CHANNEL_REGEX.test(combined);
}

function decodeHtmlEntities(input: string): string {
  return input
    .replace(/&amp;/g, "&")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&quot;/g, '"')
    .replace(/&#39;|&apos;/g, "'")
    .replace(/<[^>]+>/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

export interface VerifiedChannelPreview {
  ok: boolean;
  reason?: string;
  name?: string;
  bio?: string | null;
  postCount?: number;
}

/**
 * Verifies live via https://t.me/s/<handle> that a submitted handle is a real,
 * active public Telegram broadcast channel with visible posts and non-spam metadata.
 */
export async function verifyPublicTelegramChannel(
  handle: string
): Promise<VerifiedChannelPreview> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 7000);
  try {
    const res = await fetch(`https://t.me/s/${encodeURIComponent(handle)}`, {
      signal: controller.signal,
      redirect: "manual",
      headers: {
        "User-Agent":
          "Mozilla/5.0 (compatible; HuluTeraIndexer/1.0; +https://hulutera.com)",
        Accept: "text/html",
      },
    });

    if (res.status >= 300 && res.status < 400) {
      return {
        ok: false,
        reason:
          "This link looks like a private channel, personal profile, or supergroup (not a public broadcast channel). For Buy/Sell groups, add @HuluTeraBot directly.",
      };
    }

    if (!res.ok) {
      return {
        ok: false,
        reason: `Could not reach @${handle} on Telegram (HTTP ${res.status}). Check the spelling and try again.`,
      };
    }

    const html = await res.text();
    const titleMatch = html.match(
      /<div class="tgme_channel_info_header_title"[^>]*>([\s\S]*?)<\/div>/i
    );
    const bioMatch = html.match(
      /<div class="tgme_channel_info_description"[^>]*>([\s\S]*?)<\/div>/i
    );
    const postMatches = html.match(/class="tgme_widget_message_wrap/g) ?? [];

    if (!titleMatch?.[1]) {
      return {
        ok: false,
        reason:
          "No public Telegram channel was found at that handle. Make sure your channel is set to Public in Telegram.",
      };
    }

    const name = decodeHtmlEntities(titleMatch[1]).slice(0, 80) || `@${handle}`;
    const bio = bioMatch?.[1] ? decodeHtmlEntities(bioMatch[1]).slice(0, 240) : null;

    if (isBlockedChannelContent(handle, name, bio ?? "")) {
      return {
        ok: false,
        reason:
          "This channel violates HuluTera's marketplace safety policy (betting, scam, or prohibited content).",
      };
    }

    if (postMatches.length === 0) {
      return {
        ok: false,
        reason:
          "This channel doesn't have any public posts yet. Post at least 1 listing on Telegram first, then submit again.",
      };
    }

    return {
      ok: true,
      name,
      bio,
      postCount: postMatches.length,
    };
  } catch {
    return {
      ok: false,
      reason: "Timed out checking Telegram. Please try again in a few seconds.",
    };
  } finally {
    clearTimeout(timer);
  }
}
