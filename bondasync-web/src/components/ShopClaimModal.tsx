"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { Check, Copy, ExternalLink, Loader2, Send, ShieldCheck, X } from "lucide-react";
import { haptic, openExternal } from "@/lib/telegram";
import { trackEvent } from "@/lib/track-client";
import { Dialog } from "./Dialog";

interface ShopHeaderActionsProps {
  channel: string;
}

export function ShopHeaderActions({ channel }: ShopHeaderActionsProps) {
  const router = useRouter();
  const [copied, setCopied] = useState(false);
  const [modalOpen, setModalOpen] = useState(false);
  const [contact, setContact] = useState("");
  const [busy, setBusy] = useState<"claim" | "remove" | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [submittedAction, setSubmittedAction] = useState<"claim" | "remove" | null>(
    null
  );

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(window.location.href);
      haptic("light");
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      setCopied(false);
    }
  };

  const handleClaim = async () => {
    setErrorMsg(null);
    if (contact.trim().length < 3) {
      setErrorMsg("Enter your Telegram @username or Ethiopian phone number first.");
      return;
    }

    setBusy("claim");
    try {
      const res = await fetch(`/api/shops/${encodeURIComponent(channel)}/claim`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ contact: contact.trim() }),
      });
      const data = (await res.json()) as { error?: string };
      if (!res.ok) {
        setErrorMsg(data.error ?? "Failed to submit claim request.");
        return;
      }
      haptic("medium");
      setSubmittedAction("claim");
    } catch {
      setErrorMsg("Network error submitting claim request.");
    } finally {
      setBusy(null);
    }
  };

  const handleRemove = async () => {
    setErrorMsg(null);
    setBusy("remove");
    try {
      const res = await fetch(`/api/shops/${encodeURIComponent(channel)}/remove`, {
        method: "POST",
      });
      const data = (await res.json()) as { error?: string };
      if (!res.ok) {
        setErrorMsg(data.error ?? "Failed to remove storefront.");
        return;
      }
      haptic("medium");
      setSubmittedAction("remove");
      setTimeout(() => {
        setModalOpen(false);
        router.push("/");
        router.refresh();
      }, 1500);
    } catch {
      setErrorMsg("Network error removing storefront.");
    } finally {
      setBusy(null);
    }
  };

  return (
    <>
      <div className="flex flex-wrap items-center gap-2">
        <a
          href={`https://t.me/${channel}`}
          target="_blank"
          rel="noopener noreferrer"
          onClick={(e) => {
            e.preventDefault();
            trackEvent({ type: "telegram_click", channel });
            openExternal(`https://t.me/${channel}`);
          }}
          className="inline-flex min-h-11 items-center gap-1.5 rounded-full bg-accent px-4 text-sm font-semibold text-accent-ink transition-colors hover:bg-accent-hover"
        >
          Open Telegram
          <ExternalLink className="h-3.5 w-3.5" aria-hidden="true" />
        </a>

        <button
          type="button"
          onClick={handleCopy}
          className="inline-flex min-h-11 items-center gap-1.5 rounded-full border border-line bg-surface px-4 text-sm font-medium text-ink transition-colors hover:border-line-strong hover:bg-surface-2"
        >
          {copied ? (
            <>
              <Check className="h-3.5 w-3.5 text-accent" aria-hidden="true" />
              Link copied
            </>
          ) : (
            <>
              <Copy className="h-3.5 w-3.5" aria-hidden="true" />
              Copy bio link
            </>
          )}
        </button>

        <button
          type="button"
          onClick={() => {
            const url =
              typeof window !== "undefined"
                ? window.location.href
                : `https://hulutera.com/s/${encodeURIComponent(channel)}`;
            const text = `Shop @${channel} live on HuluTera — filter by ETB price, size & availability:`;
            openExternal(
              `https://t.me/share/url?url=${encodeURIComponent(url)}&text=${encodeURIComponent(text)}`
            );
          }}
          className="inline-flex min-h-11 items-center gap-1.5 rounded-full border border-line bg-surface px-4 text-sm font-medium text-ink transition-colors hover:border-line-strong hover:bg-surface-2"
        >
          <Send className="h-3.5 w-3.5 text-accent" aria-hidden="true" />
          Share store
        </button>

        <button
          type="button"
          onClick={() => {
            setSubmittedAction(null);
            setErrorMsg(null);
            setModalOpen(true);
          }}
          className="inline-flex min-h-11 items-center gap-1.5 rounded-full border border-line bg-surface px-4 text-sm font-medium text-ink-2 transition-colors hover:border-line-strong hover:text-ink"
        >
          <ShieldCheck className="h-3.5 w-3.5" aria-hidden="true" />
          Claim / remove store
        </button>
      </div>

      <span className="sr-only" aria-live="polite">
        {copied ? "Bio link copied to clipboard." : ""}
      </span>

      <Dialog
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        labelledBy="manage-shop-title"
        size="sm"
      >
        <div className="p-5 pb-[calc(1.25rem+var(--safe-bottom))] sm:p-6">
          <div className="flex items-start justify-between gap-4">
            <div>
              <p className="text-xs font-semibold text-accent">
                Merchant ownership
              </p>
              <h2
                id="manage-shop-title"
                className="mt-1 font-display text-xl font-semibold text-ink"
                translate="no"
              >
                Manage @{channel}
              </h2>
            </div>
            <button
              type="button"
              onClick={() => setModalOpen(false)}
              aria-label="Close modal"
              className="inline-flex min-h-11 min-w-11 items-center justify-center rounded-full text-ink-2 transition-colors hover:bg-surface-2 hover:text-ink"
            >
              <X className="h-4 w-4" aria-hidden="true" />
            </button>
          </div>

          {submittedAction ? (
            <div
              role="status"
              className="mt-4 rounded-xl border border-accent/30 bg-accent-soft p-4 text-sm text-ink"
            >
              {submittedAction === "claim" ? (
                <>
                  <p className="font-semibold text-accent">Claim request saved</p>
                  <p className="mt-1 text-ink-2">
                    We recorded your claim for{" "}
                    <span translate="no">@{channel}</span> ({contact.trim()}). We
                    will message you on Telegram with your 3-tap verification and
                    optional official HuluTera Bot setup.
                  </p>
                </>
              ) : (
                <>
                  <p className="font-semibold text-accent">Storefront removed</p>
                  <p className="mt-1 text-ink-2">
                    <span translate="no">@{channel}</span> has been deactivated and
                    hidden from HuluTera. Redirecting…
                  </p>
                </>
              )}
            </div>
          ) : (
            <>
              <p className="mt-3 text-sm leading-relaxed text-ink-2">
                This storefront is auto-generated from public posts on{" "}
                <strong className="font-semibold text-ink" translate="no">
                  @{channel}
                </strong>
                . Are you the shop owner?
              </p>

              <div className="mt-4">
                <label
                  htmlFor="claim-contact"
                  className="block text-xs font-semibold text-ink"
                >
                  Your Telegram @username or phone (for claiming)
                </label>
                <input
                  id="claim-contact"
                  name="contact"
                  type="text"
                  autoComplete="off"
                  spellCheck={false}
                  value={contact}
                  onChange={(e) => setContact(e.target.value)}
                  placeholder="@yourusername or 09…"
                  aria-invalid={errorMsg ? true : undefined}
                  aria-describedby={errorMsg ? "claim-error" : undefined}
                  className="mt-1.5 min-h-11 w-full rounded-xl border border-line bg-surface-2 px-3.5 text-sm text-ink placeholder:text-ink-3 focus:border-accent focus:bg-surface"
                />
              </div>

              {errorMsg && (
                <p
                  id="claim-error"
                  role="alert"
                  className="mt-2.5 text-xs font-semibold text-danger"
                >
                  {errorMsg}
                </p>
              )}

              <div className="mt-5 space-y-2.5">
                <button
                  type="button"
                  disabled={busy !== null}
                  onClick={handleClaim}
                  className="inline-flex min-h-12 w-full items-center justify-center gap-2 rounded-xl bg-accent px-4 text-sm font-semibold text-accent-ink transition-colors hover:bg-accent-hover disabled:opacity-60"
                >
                  {busy === "claim" && (
                    <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
                  )}
                  Claim this store (free)
                </button>
                <button
                  type="button"
                  disabled={busy !== null}
                  onClick={handleRemove}
                  className="inline-flex min-h-12 w-full items-center justify-center gap-2 rounded-xl border border-danger/30 bg-danger-soft px-4 text-sm font-semibold text-danger transition-opacity hover:opacity-90 disabled:opacity-60"
                >
                  {busy === "remove" && (
                    <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
                  )}
                  Remove my store immediately
                </button>
              </div>
            </>
          )}
        </div>
      </Dialog>
    </>
  );
}
