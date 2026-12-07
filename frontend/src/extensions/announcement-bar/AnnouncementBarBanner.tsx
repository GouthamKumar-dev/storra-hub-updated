// frontend/src/extensions/announcement-bar/AnnouncementBarBanner.tsx
// Storefront top promo banner rendered in <Slot name="storefront:top-bar" />.

import React, { useEffect, useMemo, useState } from "react";
import { Link } from "react-router-dom";
import { Check, Copy, Sparkles, Timer, X } from "lucide-react";
import { useExtensionRuntime } from "../../core/Slot";
import { useUiUxSectionPreview } from "../../hooks/useUiUxSectionPreview";
import { isUiUxStudioPreview } from "../../utils/preview";
import type { AnnouncementBarPublicConfig } from "../../utils/publicSettings";

const DISMISS_KEY = "storra_announcement_dismissed_msg";

export const AnnouncementBarBanner: React.FC = () => {
  const { announcementBar: savedAnnouncement } = useExtensionRuntime();
  const previewAnnouncement = useUiUxSectionPreview<AnnouncementBarPublicConfig>("promo");
  const announcementBar = previewAnnouncement ?? savedAnnouncement;
  const [copied, setCopied] = useState(false);
  const [nowMs, setNowMs] = useState(() => Date.now());
  const [dismissedMsg, setDismissedMsg] = useState<string>(() => {
    try {
      return typeof window !== "undefined" ? sessionStorage.getItem(DISMISS_KEY) || "" : "";
    } catch {
      return "";
    }
  });

  const endTimestamp = useMemo(() => {
    if (!announcementBar?.endsAt) return 0;
    const ms = new Date(announcementBar.endsAt).getTime();
    return Number.isFinite(ms) ? ms : 0;
  }, [announcementBar?.endsAt]);

  useEffect(() => {
    if (!endTimestamp || endTimestamp <= Date.now()) return;
    const id = window.setInterval(() => setNowMs(Date.now()), 1000);
    return () => window.clearInterval(id);
  }, [endTimestamp]);

  const remainingMs = endTimestamp > nowMs ? endTimestamp - nowMs : 0;
  const countdownText = useMemo(() => {
    if (!remainingMs) return "";
    const totalSec = Math.floor(remainingMs / 1000);
    const days = Math.floor(totalSec / 86400);
    const hrs = Math.floor((totalSec % 86400) / 3600);
    const mins = Math.floor((totalSec % 3600) / 60);
    const secs = totalSec % 60;
    const pad = (n: number) => String(n).padStart(2, "0");
    return days > 0 ? `${days}d ${pad(hrs)}h ${pad(mins)}m` : `${pad(hrs)}:${pad(mins)}:${pad(secs)}`;
  }, [remainingMs]);

  if (!announcementBar?.message) return null;
  if (announcementBar.dismissible && dismissedMsg === announcementBar.message && !isUiUxStudioPreview()) return null;

  const handleCopyCoupon = async () => {
    if (!announcementBar.couponCode) return;
    try {
      await navigator.clipboard.writeText(announcementBar.couponCode);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1800);
    } catch {}
  };

  const handleDismiss = () => {
    setDismissedMsg(announcementBar.message);
    try {
      sessionStorage.setItem(DISMISS_KEY, announcementBar.message);
    } catch {}
  };

  const isExternalCta = /^https?:\/\//i.test(announcementBar.ctaHref || "");

  return (
    <div
      data-testid="announcement-bar-banner"
      data-uiux-edit-section="store-promo"
      style={{
        backgroundColor: announcementBar.backgroundColor || "#0f172a",
        color: announcementBar.textColor || "#ffffff",
        marginTop: "var(--app-header-h, 0px)",
        marginBottom: "calc(-1 * var(--app-header-h, 0px))",
      }}
      className="relative z-30 w-full px-4 py-2 text-xs shadow-xs"
    >
      <div className="max-w-7xl mx-auto flex flex-wrap items-center justify-center gap-x-3 gap-y-1.5 pr-6">
        {announcementBar.badgeText && (
          <span className="inline-flex items-center gap-1 rounded-full bg-white/15 px-2 py-0.5 text-[10px] font-extrabold uppercase tracking-wider">
            <Sparkles className="h-3 w-3" />
            {announcementBar.badgeText}
          </span>
        )}

        <span className="font-medium text-center leading-snug">{announcementBar.message}</span>

        {countdownText && (
          <span className="inline-flex items-center gap-1 rounded-md bg-black/25 px-2 py-0.5 font-mono text-[11px] font-bold">
            <Timer className="h-3 w-3" />
            {countdownText}
          </span>
        )}

        {announcementBar.couponCode && (
          <button
            type="button"
            onClick={() => void handleCopyCoupon()}
            className="inline-flex items-center gap-1 rounded-md border border-white/30 bg-white/10 hover:bg-white/20 px-2 py-0.5 font-mono text-[11px] font-bold cursor-pointer transition-colors"
            title="Copy coupon code"
          >
            {announcementBar.couponCode}
            {copied ? <Check className="h-3 w-3 text-emerald-300" /> : <Copy className="h-3 w-3 opacity-80" />}
          </button>
        )}

        {announcementBar.ctaLabel && announcementBar.ctaHref && (
          isExternalCta ? (
            <a
              href={announcementBar.ctaHref}
              target="_blank"
              rel="noopener noreferrer"
              className="underline underline-offset-2 font-bold hover:opacity-85"
            >
              {announcementBar.ctaLabel} →
            </a>
          ) : (
            <Link to={announcementBar.ctaHref} className="underline underline-offset-2 font-bold hover:opacity-85">
              {announcementBar.ctaLabel} →
            </Link>
          )
        )}

        {announcementBar.dismissible && (
          <button
            type="button"
            onClick={handleDismiss}
            aria-label="Dismiss announcement"
            className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1 rounded-full hover:bg-white/15 cursor-pointer"
          >
            <X className="h-3.5 w-3.5" />
          </button>
        )}
      </div>
    </div>
  );
};

export default AnnouncementBarBanner;
