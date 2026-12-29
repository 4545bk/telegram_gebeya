"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { Check, Copy, ExternalLink, Loader2, ShieldCheck, X } from "lucide-react";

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
          className="inline-flex items-center gap-1.5 rounded-full bg-[#111110] px-4 py-2 text-sm font-semibold text-white transition hover:bg-[#2a2a28]"
        >
          Open Telegram
          <ExternalLink className="h-3.5 w-3.5" />
        </a>

        <button
          type="button"
          onClick={handleCopy}
          className="inline-flex items-center gap-1.5 rounded-full border border-[#dfddd6] bg-white px-4 py-2 text-sm font-medium text-[#111110] transition hover:bg-[#f3f2ed]"
        >
          {copied ? (
            <>
              <Check className="h-3.5 w-3.5 text-emerald-600" />
              Link Copied
            </>
          ) : (
            <>
              <Copy className="h-3.5 w-3.5" />
              Copy Bio Link
            </>
          )}
        </button>

        <button
          type="button"
          onClick={() => {
            setSubmittedAction(null);
            setErrorMsg(null);
            setModalOpen(true);
          }}
          className="inline-flex items-center gap-1.5 rounded-full border border-[#dfddd6] bg-white px-4 py-2 text-sm font-medium text-[#575651] transition hover:border-[#111110] hover:text-[#111110]"
        >
          <ShieldCheck className="h-3.5 w-3.5" />
          Claim / Remove Store
        </button>
      </div>

      {modalOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4 backdrop-blur-xs"
          onClick={() => setModalOpen(false)}
        >
          <div
            className="w-full max-w-md rounded-2xl border border-[#e7e5df] bg-white p-6 shadow-xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-start justify-between gap-4">
              <div>
                <p className="text-xs font-semibold uppercase tracking-wider text-teal-700">
                  Merchant Ownership
                </p>
                <h2 className="mt-1 text-lg font-bold text-[#111110]">
                  Manage @{channel}
                </h2>
              </div>
              <button
                type="button"
                onClick={() => setModalOpen(false)}
                className="rounded-full p-1.5 text-[#64635e] transition hover:bg-[#f3f2ed] hover:text-[#111110]"
                aria-label="Close modal"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            {submittedAction ? (
              <div className="mt-4 rounded-xl border border-emerald-200 bg-emerald-50 p-4 text-sm text-emerald-900">
                {submittedAction === "claim" ? (
                  <>
                    <p className="font-semibold">Claim request saved</p>
                    <p className="mt-1 text-emerald-800">
                      We recorded your claim for @{channel} ({contact.trim()}).
                      We will message you on Telegram with your 3-tap verification
                      and optional official Telegram Gebeya Bot setup.
                    </p>
                  </>
                ) : (
                  <>
                    <p className="font-semibold">Storefront removed</p>
                    <p className="mt-1 text-emerald-800">
                      @{channel} has been deactivated and hidden from Telegram
                      Gebeya. Redirecting...
                    </p>
                  </>
                )}
              </div>
            ) : (
              <>
                <p className="mt-3 text-sm leading-relaxed text-[#575651]">
                  This storefront is auto-generated from public posts on{" "}
                  <span className="font-semibold text-[#111110]">@{channel}</span>.
                  Are you the shop owner?
                </p>

                <div className="mt-4">
                  <label
                    htmlFor="claim-contact"
                    className="block text-xs font-semibold text-[#3b3a36]"
                  >
                    Your Telegram @username or phone (for claiming)
                  </label>
                  <input
                    id="claim-contact"
                    type="text"
                    value={contact}
                    onChange={(e) => setContact(e.target.value)}
                    placeholder="@yourusername or 09..."
                    className="mt-1.5 w-full rounded-xl border border-[#dfddd6] bg-[#fafaf8] px-3.5 py-2 text-sm text-[#111110] placeholder:text-[#8c8a84] focus:border-teal-600 focus:bg-white focus:outline-none"
                  />
                </div>

                {errorMsg && (
                  <p className="mt-2.5 text-xs font-semibold text-rose-600">
                    {errorMsg}
                  </p>
                )}

                <div className="mt-5 space-y-2.5">
                  <button
                    type="button"
                    disabled={busy !== null}
                    onClick={handleClaim}
                    className="inline-flex w-full items-center justify-center gap-2 rounded-xl bg-teal-700 px-4 py-2.5 text-sm font-semibold text-white transition hover:bg-teal-800 disabled:opacity-60"
                  >
                    {busy === "claim" && <Loader2 className="h-4 w-4 animate-spin" />}
                    Claim This Store (Free)
                  </button>
                  <button
                    type="button"
                    disabled={busy !== null}
                    onClick={handleRemove}
                    className="inline-flex w-full items-center justify-center gap-2 rounded-xl border border-rose-200 bg-rose-50 px-4 py-2.5 text-sm font-semibold text-rose-700 transition hover:bg-rose-100 disabled:opacity-60"
                  >
                    {busy === "remove" && <Loader2 className="h-4 w-4 animate-spin" />}
                    Remove My Store Immediately
                  </button>
                </div>
              </>
            )}
          </div>
        </div>
      )}
    </>
  );
}
