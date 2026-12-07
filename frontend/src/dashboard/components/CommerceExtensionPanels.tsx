// frontend/src/dashboard/components/CommerceExtensionPanels.tsx
// Modular configuration panels for Announcement Bar, Pincode SLA & COD Guard,
// and Gift Wrap & Delivery Instructions rendered inside ExtensionManagement.tsx.

import React, { useEffect, useState } from "react";
import { Gift, MapPin, Megaphone, Save } from "lucide-react";
import toast from "react-hot-toast";
import api from "../../utils/api";

export interface AnnouncementBarSettingsData {
  enabled: boolean;
  message: string;
  badgeText: string;
  ctaLabel: string;
  ctaHref: string;
  couponCode: string;
  backgroundColor: string;
  textColor: string;
  endsAt: string;
  dismissible: boolean;
}

export interface PincodeGuardSettingsData {
  enabled: boolean;
  blockedPincodes: string[];
  codDisabledPincodes: string[];
  expressPrefixes: string[];
  standardEtaDays: string;
  expressEtaDays: string;
  codMinOrderAmount: number;
  codMaxOrderAmount: number;
}

export interface GiftOrderNotesSettingsData {
  enabled: boolean;
  allowGiftMessage: boolean;
  maxMessageLength: number;
  allowGiftWrapOption: boolean;
  giftWrapLabel: string;
  allowDeliveryInstructions: boolean;
  defaultHidePricesOnGift: boolean;
}

interface CommerceExtensionPanelsProps {
  activeIds: string[];
  canManage: boolean;
  selectedExtensionId?: string;
  announcementBar?: AnnouncementBarSettingsData;
  pincodeGuard?: PincodeGuardSettingsData;
  giftOrderNotes?: GiftOrderNotesSettingsData;
  onSaved: () => Promise<void> | void;
}

export const CommerceExtensionPanels: React.FC<CommerceExtensionPanelsProps> = ({
  activeIds,
  canManage,
  selectedExtensionId,
  announcementBar,
  pincodeGuard,
  giftOrderNotes,
  onSaved,
}) => {
  const showAnnouncement = !selectedExtensionId || selectedExtensionId === "announcement-bar";
  const showPincode = !selectedExtensionId || selectedExtensionId === "pincode-cod-guard";
  const showGift = !selectedExtensionId || selectedExtensionId === "gift-order-notes";
  // Announcement Bar state
  const [annMessage, setAnnMessage] = useState("");
  const [annBadge, setAnnBadge] = useState("OFFER");
  const [annCtaLabel, setAnnCtaLabel] = useState("Shop Now");
  const [annCtaHref, setAnnCtaHref] = useState("/products");
  const [annCoupon, setAnnCoupon] = useState("");
  const [annBg, setAnnBg] = useState("#0f172a");
  const [annText, setAnnText] = useState("#ffffff");
  const [annEndsAt, setAnnEndsAt] = useState("");
  const [annDismissible, setAnnDismissible] = useState(true);
  const [savingAnn, setSavingAnn] = useState(false);

  // Pincode Guard state
  const [pinBlocked, setPinBlocked] = useState("");
  const [pinCodDisabled, setPinCodDisabled] = useState("");
  const [pinExpress, setPinExpress] = useState("560, 400, 110, 600, 682, 500");
  const [pinStdEta, setPinStdEta] = useState("3-5 business days");
  const [pinExpEta, setPinExpEta] = useState("1-2 business days");
  const [pinCodMin, setPinCodMin] = useState("0");
  const [pinCodMax, setPinCodMax] = useState("25000");
  const [savingPin, setSavingPin] = useState(false);

  // Gift Order Notes state
  const [giftAllowWrap, setGiftAllowWrap] = useState(true);
  const [giftWrapLabel, setGiftWrapLabel] = useState("Include complimentary gift wrapping & printed gift card");
  const [giftAllowMsg, setGiftAllowMsg] = useState(true);
  const [giftMaxLen, setGiftMaxLen] = useState("200");
  const [giftAllowInstr, setGiftAllowInstr] = useState(true);
  const [giftHidePrice, setGiftHidePrice] = useState(true);
  const [savingGift, setSavingGift] = useState(false);

  useEffect(() => {
    if (announcementBar) {
      setAnnMessage(announcementBar.message || "");
      setAnnBadge(announcementBar.badgeText || "");
      setAnnCtaLabel(announcementBar.ctaLabel || "");
      setAnnCtaHref(announcementBar.ctaHref || "/products");
      setAnnCoupon(announcementBar.couponCode || "");
      setAnnBg(announcementBar.backgroundColor || "#0f172a");
      setAnnText(announcementBar.textColor || "#ffffff");
      setAnnEndsAt(announcementBar.endsAt || "");
      setAnnDismissible(announcementBar.dismissible !== false);
    }
  }, [announcementBar]);

  useEffect(() => {
    if (pincodeGuard) {
      setPinBlocked((pincodeGuard.blockedPincodes || []).join(", "));
      setPinCodDisabled((pincodeGuard.codDisabledPincodes || []).join(", "));
      setPinExpress((pincodeGuard.expressPrefixes || []).join(", "));
      setPinStdEta(pincodeGuard.standardEtaDays || "3-5 business days");
      setPinExpEta(pincodeGuard.expressEtaDays || "1-2 business days");
      setPinCodMin(String(pincodeGuard.codMinOrderAmount ?? 0));
      setPinCodMax(String(pincodeGuard.codMaxOrderAmount ?? 25000));
    }
  }, [pincodeGuard]);

  useEffect(() => {
    if (giftOrderNotes) {
      setGiftAllowWrap(giftOrderNotes.allowGiftWrapOption !== false);
      setGiftWrapLabel(giftOrderNotes.giftWrapLabel || "Include complimentary gift wrapping & printed gift card");
      setGiftAllowMsg(giftOrderNotes.allowGiftMessage !== false);
      setGiftMaxLen(String(giftOrderNotes.maxMessageLength ?? 200));
      setGiftAllowInstr(giftOrderNotes.allowDeliveryInstructions !== false);
      setGiftHidePrice(giftOrderNotes.defaultHidePricesOnGift !== false);
    }
  }, [giftOrderNotes]);

  const ensureActive = async (extId: string, flagKey: string, currentlyEnabled?: boolean) => {
    if (currentlyEnabled) return;
    await api.put("/settings/extensions", {
      extensionId: extId,
      active: true,
      [flagKey]: true,
    });
  };

  const handleSaveAnnouncement = async (e: React.FormEvent) => {
    e.preventDefault();
    setSavingAnn(true);
    try {
      await ensureActive("announcement-bar", "featureAnnouncementBar", announcementBar?.enabled);
      await api.put("/extensions/announcement-bar/config", {
        message: annMessage.trim(),
        badgeText: annBadge.trim(),
        ctaLabel: annCtaLabel.trim(),
        ctaHref: annCtaHref.trim() || "/products",
        couponCode: annCoupon.trim().toUpperCase(),
        backgroundColor: annBg,
        textColor: annText,
        endsAt: annEndsAt.trim(),
        dismissible: annDismissible,
      });
      await onSaved();
      toast.success("Announcement & Promo Bar settings saved");
    } catch (err: any) {
      toast.error(err?.response?.data?.message || "Failed to save Announcement Bar settings");
    } finally {
      setSavingAnn(false);
    }
  };

  const handleSavePincode = async (e: React.FormEvent) => {
    e.preventDefault();
    setSavingPin(true);
    try {
      await ensureActive("pincode-cod-guard", "featurePincodeCodGuard", pincodeGuard?.enabled);
      await api.put("/extensions/pincode-cod-guard/config", {
        blockedPincodes: pinBlocked,
        codDisabledPincodes: pinCodDisabled,
        expressPrefixes: pinExpress,
        standardEtaDays: pinStdEta.trim(),
        expressEtaDays: pinExpEta.trim(),
        codMinOrderAmount: Number(pinCodMin) || 0,
        codMaxOrderAmount: Number(pinCodMax) || 0,
      });
      await onSaved();
      toast.success("Pincode SLA & COD Guard rules saved");
    } catch (err: any) {
      toast.error(err?.response?.data?.message || "Failed to save Pincode Guard settings");
    } finally {
      setSavingPin(false);
    }
  };

  const handleSaveGift = async (e: React.FormEvent) => {
    e.preventDefault();
    setSavingGift(true);
    try {
      await ensureActive("gift-order-notes", "featureGiftOrderNotes", giftOrderNotes?.enabled);
      await api.put("/extensions/gift-order-notes/config", {
        allowGiftWrapOption: giftAllowWrap,
        giftWrapLabel: giftWrapLabel.trim(),
        allowGiftMessage: giftAllowMsg,
        maxMessageLength: Number(giftMaxLen) || 200,
        allowDeliveryInstructions: giftAllowInstr,
        defaultHidePricesOnGift: giftHidePrice,
      });
      await onSaved();
      toast.success("Gift Wrap & Delivery Instructions saved");
    } catch (err: any) {
      toast.error(err?.response?.data?.message || "Failed to save Gift Order Notes settings");
    } finally {
      setSavingGift(false);
    }
  };

  const singleMode = Boolean(selectedExtensionId);

  return (
    <div className="space-y-6">
      {(showAnnouncement || showPincode) && (
        <div className={singleMode ? "grid grid-cols-1 gap-6" : "grid grid-cols-1 lg:grid-cols-2 gap-6"}>
          {/* Announcement & Promo Bar Settings */}
          {showAnnouncement && (
            <form
              onSubmit={handleSaveAnnouncement}
              data-testid="announcement-bar-config-panel"
              className="bg-white rounded-2xl border border-slate-200 p-6 shadow-sm space-y-4"
            >
          <div className="flex items-center justify-between gap-2 border-b border-slate-100 pb-4">
            <div className="flex items-center gap-2.5">
              <span className="p-2 rounded-xl bg-sky-50 text-sky-600">
                <Megaphone className="h-5 w-5" />
              </span>
              <div>
                <h3 className="text-base font-bold text-slate-900">Announcement &amp; Promo Bar</h3>
                <p className="text-xs text-slate-500">Top storefront banner with countdown &amp; copyable coupon</p>
              </div>
            </div>
            <span
              className={`px-2.5 py-0.5 rounded-full text-[11px] font-semibold border ${
                announcementBar?.enabled
                  ? "bg-sky-50 text-sky-700 border-sky-200"
                  : "bg-slate-100 text-slate-600 border-slate-200"
              }`}
            >
              {announcementBar?.enabled ? "Active" : "Inactive"}
            </span>
          </div>

          <div className="space-y-3">
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Banner Message</label>
              <input
                type="text"
                value={annMessage}
                onChange={(e) => setAnnMessage(e.target.value)}
                placeholder="Free shipping on orders above ₹999!"
                className="w-full rounded-xl border border-slate-200 px-3 py-2 text-xs text-slate-800 focus:outline-none focus:ring-2 focus:ring-sky-500/20"
              />
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Badge Label</label>
                <input
                  type="text"
                  value={annBadge}
                  onChange={(e) => setAnnBadge(e.target.value)}
                  placeholder="OFFER"
                  className="w-full rounded-xl border border-slate-200 px-3 py-2 text-xs text-slate-800"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Promo Code (optional)</label>
                <input
                  type="text"
                  value={annCoupon}
                  onChange={(e) => setAnnCoupon(e.target.value.toUpperCase())}
                  placeholder="SAVE10"
                  className="w-full rounded-xl border border-slate-200 px-3 py-2 text-xs font-mono text-slate-800"
                />
              </div>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">CTA Link Label</label>
                <input
                  type="text"
                  value={annCtaLabel}
                  onChange={(e) => setAnnCtaLabel(e.target.value)}
                  placeholder="Shop Now"
                  className="w-full rounded-xl border border-slate-200 px-3 py-2 text-xs text-slate-800"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">CTA Path / URL</label>
                <input
                  type="text"
                  value={annCtaHref}
                  onChange={(e) => setAnnCtaHref(e.target.value)}
                  placeholder="/products"
                  className="w-full rounded-xl border border-slate-200 px-3 py-2 text-xs font-mono text-slate-800"
                />
              </div>
            </div>

            <div className="grid grid-cols-3 gap-3">
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Background</label>
                <input
                  type="color"
                  value={annBg}
                  onChange={(e) => setAnnBg(e.target.value)}
                  className="h-9 w-full rounded-xl border border-slate-200 bg-white p-1 cursor-pointer"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Text Color</label>
                <input
                  type="color"
                  value={annText}
                  onChange={(e) => setAnnText(e.target.value)}
                  className="h-9 w-full rounded-xl border border-slate-200 bg-white p-1 cursor-pointer"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Ends At (ISO/local)</label>
                <input
                  type="datetime-local"
                  value={annEndsAt ? annEndsAt.slice(0, 16) : ""}
                  onChange={(e) => setAnnEndsAt(e.target.value ? new Date(e.target.value).toISOString() : "")}
                  className="w-full rounded-xl border border-slate-200 px-2 py-1.5 text-[11px] text-slate-800"
                />
              </div>
            </div>

            <label className="flex items-center gap-2 text-xs text-slate-700 cursor-pointer pt-1">
              <input
                type="checkbox"
                checked={annDismissible}
                onChange={(e) => setAnnDismissible(e.target.checked)}
                className="rounded border-slate-300 text-sky-600 focus:ring-sky-500"
              />
              Allow shoppers to dismiss banner for their browser session
            </label>
          </div>

          <div className="flex items-center justify-end pt-3 border-t border-slate-100">
            <button
              type="submit"
              disabled={savingAnn || !canManage}
              className="inline-flex items-center gap-1.5 rounded-xl bg-slate-900 hover:bg-slate-800 px-4 py-2 text-xs font-semibold text-white disabled:opacity-50 disabled:cursor-not-allowed cursor-pointer"
            >
              <Save className="h-3.5 w-3.5" />
              {savingAnn ? "Saving..." : "Save Announcement Bar"}
            </button>
          </div>
            </form>
          )}

          {/* Pincode SLA & COD Guard Settings */}
          {showPincode && (
            <form
              onSubmit={handleSavePincode}
              data-testid="pincode-guard-config-panel"
              className="bg-white rounded-2xl border border-slate-200 p-6 shadow-sm space-y-4"
            >
          <div className="flex items-center justify-between gap-2 border-b border-slate-100 pb-4">
            <div className="flex items-center gap-2.5">
              <span className="p-2 rounded-xl bg-teal-50 text-teal-700">
                <MapPin className="h-5 w-5" />
              </span>
              <div>
                <h3 className="text-base font-bold text-slate-900">Pincode SLA &amp; COD Guard</h3>
                <p className="text-xs text-slate-500">Product ETA widget, blocked pincodes &amp; COD thresholds</p>
              </div>
            </div>
            <span
              className={`px-2.5 py-0.5 rounded-full text-[11px] font-semibold border ${
                pincodeGuard?.enabled
                  ? "bg-teal-50 text-teal-700 border-teal-200"
                  : "bg-slate-100 text-slate-600 border-slate-200"
              }`}
            >
              {pincodeGuard?.enabled ? "Active" : "Inactive"}
            </span>
          </div>

          <div className="space-y-3">
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Express Delivery ETA</label>
                <input
                  type="text"
                  value={pinExpEta}
                  onChange={(e) => setPinExpEta(e.target.value)}
                  placeholder="1-2 business days"
                  className="w-full rounded-xl border border-slate-200 px-3 py-2 text-xs text-slate-800"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Standard Delivery ETA</label>
                <input
                  type="text"
                  value={pinStdEta}
                  onChange={(e) => setPinStdEta(e.target.value)}
                  placeholder="3-5 business days"
                  className="w-full rounded-xl border border-slate-200 px-3 py-2 text-xs text-slate-800"
                />
              </div>
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Express City Prefixes (comma-separated 3–6 digits)
              </label>
              <input
                type="text"
                value={pinExpress}
                onChange={(e) => setPinExpress(e.target.value)}
                placeholder="560, 400, 110, 600, 682, 500"
                className="w-full rounded-xl border border-slate-200 px-3 py-2 text-xs font-mono text-slate-800"
              />
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Blocked Pincodes / Prefixes</label>
                <input
                  type="text"
                  value={pinBlocked}
                  onChange={(e) => setPinBlocked(e.target.value)}
                  placeholder="e.g. 799001, 194"
                  className="w-full rounded-xl border border-slate-200 px-3 py-2 text-xs font-mono text-slate-800"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">No-COD Pincodes / Prefixes</label>
                <input
                  type="text"
                  value={pinCodDisabled}
                  onChange={(e) => setPinCodDisabled(e.target.value)}
                  placeholder="e.g. 110099, 201301"
                  className="w-full rounded-xl border border-slate-200 px-3 py-2 text-xs font-mono text-slate-800"
                />
              </div>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Min COD Order (₹)</label>
                <input
                  type="number"
                  min={0}
                  value={pinCodMin}
                  onChange={(e) => setPinCodMin(e.target.value)}
                  className="w-full rounded-xl border border-slate-200 px-3 py-2 text-xs text-slate-800"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Max COD Cap (₹, 0 = none)</label>
                <input
                  type="number"
                  min={0}
                  value={pinCodMax}
                  onChange={(e) => setPinCodMax(e.target.value)}
                  className="w-full rounded-xl border border-slate-200 px-3 py-2 text-xs text-slate-800"
                />
              </div>
            </div>
          </div>

          <div className="flex items-center justify-end pt-3 border-t border-slate-100">
            <button
              type="submit"
              disabled={savingPin || !canManage}
              className="inline-flex items-center gap-1.5 rounded-xl bg-teal-700 hover:bg-teal-800 px-4 py-2 text-xs font-semibold text-white disabled:opacity-50 disabled:cursor-not-allowed cursor-pointer"
            >
              <Save className="h-3.5 w-3.5" />
              {savingPin ? "Saving..." : "Save Pincode Guard Rules"}
            </button>
          </div>
            </form>
          )}
        </div>
      )}

      {/* Gift Wrap & Order Notes Settings */}
      {showGift && (
        <form
          onSubmit={handleSaveGift}
          data-testid="gift-order-notes-config-panel"
          className="bg-white rounded-2xl border border-slate-200 p-6 shadow-sm space-y-4"
        >
        <div className="flex items-center justify-between gap-2 border-b border-slate-100 pb-4">
          <div className="flex items-center gap-2.5">
            <span className="p-2 rounded-xl bg-rose-50 text-rose-600">
              <Gift className="h-5 w-5" />
            </span>
            <div>
              <h3 className="text-base font-bold text-slate-900">Gift Wrap &amp; Delivery Instructions</h3>
              <p className="text-xs text-slate-500">
                Checkout gift wrapping, recipient notes &amp; packing slip visibility in orders/invoices
              </p>
            </div>
          </div>
          <span
            className={`px-2.5 py-0.5 rounded-full text-[11px] font-semibold border ${
              giftOrderNotes?.enabled
                ? "bg-rose-50 text-rose-700 border-rose-200"
                : "bg-slate-100 text-slate-600 border-slate-200"
            }`}
          >
            {giftOrderNotes?.enabled ? "Active" : "Inactive"}
          </span>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          <div className="md:col-span-2">
            <label className="block text-xs font-semibold text-slate-700 mb-1">Checkout Gift Option Label</label>
            <input
              type="text"
              value={giftWrapLabel}
              onChange={(e) => setGiftWrapLabel(e.target.value)}
              className="w-full rounded-xl border border-slate-200 px-3 py-2 text-xs text-slate-800"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">Max Gift Message Length</label>
            <input
              type="number"
              min={40}
              max={500}
              value={giftMaxLen}
              onChange={(e) => setGiftMaxLen(e.target.value)}
              className="w-full rounded-xl border border-slate-200 px-3 py-2 text-xs text-slate-800"
            />
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 rounded-xl border border-slate-200/80 bg-slate-50/70 p-3 text-xs">
          <label className="flex items-center gap-2 text-slate-700 cursor-pointer">
            <input
              type="checkbox"
              checked={giftAllowWrap}
              onChange={(e) => setGiftAllowWrap(e.target.checked)}
              className="rounded border-slate-300 text-rose-600 focus:ring-rose-500"
            />
            Allow &ldquo;Mark as Gift&rdquo;
          </label>
          <label className="flex items-center gap-2 text-slate-700 cursor-pointer">
            <input
              type="checkbox"
              checked={giftAllowMsg}
              onChange={(e) => setGiftAllowMsg(e.target.checked)}
              className="rounded border-slate-300 text-rose-600 focus:ring-rose-500"
            />
            Allow Gift Card Message
          </label>
          <label className="flex items-center gap-2 text-slate-700 cursor-pointer">
            <input
              type="checkbox"
              checked={giftHidePrice}
              onChange={(e) => setGiftHidePrice(e.target.checked)}
              className="rounded border-slate-300 text-rose-600 focus:ring-rose-500"
            />
            Default &ldquo;Hide Prices&rdquo;
          </label>
          <label className="flex items-center gap-2 text-slate-700 cursor-pointer">
            <input
              type="checkbox"
              checked={giftAllowInstr}
              onChange={(e) => setGiftAllowInstr(e.target.checked)}
              className="rounded border-slate-300 text-rose-600 focus:ring-rose-500"
            />
            Delivery Instructions Field
          </label>
        </div>

        <div className="flex items-center justify-end pt-3 border-t border-slate-100">
          <button
            type="submit"
            disabled={savingGift || !canManage}
            className="inline-flex items-center gap-1.5 rounded-xl bg-rose-600 hover:bg-rose-700 px-4 py-2 text-xs font-semibold text-white disabled:opacity-50 disabled:cursor-not-allowed cursor-pointer"
          >
            <Save className="h-3.5 w-3.5" />
            {savingGift ? "Saving..." : "Save Gift Notes Settings"}
          </button>
        </div>
        </form>
      )}
    </div>
  );
};

export default CommerceExtensionPanels;
