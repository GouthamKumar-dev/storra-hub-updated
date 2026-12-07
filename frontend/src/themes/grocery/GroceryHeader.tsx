// frontend/src/themes/grocery/GroceryHeader.tsx
// Quick-Commerce Header: Theme-tokenized Delivery Pincode Selector + Instant Search + Cart Pill

import React, { useEffect, useRef, useState } from "react";
import { useNavigate } from "react-router-dom";
import {
  Search,
  MapPin,
  ShoppingBag,
  User,
  Zap,
  ChevronDown,
  CheckCircle2,
  AlertCircle,
} from "lucide-react";
import { useBranding } from "../../context/BrandingContext";
import { useCart } from "../../context/CartContext";
import { useExtensionRuntime } from "../../core/Slot";
import api from "../../utils/api";
import { HeaderProps } from "../types";

const PIN_STORAGE_KEY = "storra_delivery_pincode";

export const GroceryHeader: React.FC<HeaderProps> = ({ user, cartItemCount = 0 }) => {
  const navigate = useNavigate();
  const { branding } = useBranding();
  const { openCartDrawer, cartItems } = useCart();
  const { enabledExtensions, pincodeGuard } = useExtensionRuntime();

  const [searchQuery, setSearchQuery] = useState("");
  const [pincode, setPincode] = useState(() => {
    try {
      return localStorage.getItem(PIN_STORAGE_KEY) || "560038";
    } catch {
      return "560038";
    }
  });
  const [pinDraft, setPinDraft] = useState(pincode);
  const [pinOpen, setPinOpen] = useState(false);
  const [pinEtaText, setPinEtaText] = useState<string>("");
  const [pinServiceable, setPinServiceable] = useState<boolean>(true);
  const pinRef = useRef<HTMLDivElement>(null);

  const hasPincodeGuard = enabledExtensions.includes("pincode-cod-guard");
  const totalAmount = cartItems.reduce((acc, item) => acc + (item.price || 0) * (item.quantity || 1), 0);

  useEffect(() => {
    const onOutsideClick = (e: MouseEvent) => {
      if (pinRef.current && !pinRef.current.contains(e.target as Node)) {
        setPinOpen(false);
      }
    };
    if (pinOpen) document.addEventListener("mousedown", onOutsideClick);
    return () => document.removeEventListener("mousedown", onOutsideClick);
  }, [pinOpen]);

  useEffect(() => {
    if (!hasPincodeGuard || !/^\d{6}$/.test(pincode)) {
      setPinEtaText(pincodeGuard?.expressEtaDays || "10–15 Mins");
      setPinServiceable(true);
      return;
    }
    let cancelled = false;
    api
      .get(`/extensions/pincode-cod-guard/check/${pincode}`, {
        params: { amount: totalAmount || undefined },
      })
      .then((res) => {
        if (cancelled) return;
        const serviceable = res.data?.serviceable !== false;
        setPinServiceable(serviceable);
        setPinEtaText(
          serviceable
            ? res.data?.etaText || pincodeGuard?.expressEtaDays || "Same-day delivery"
            : "Unserviceable"
        );
      })
      .catch(() => {
        if (!cancelled) {
          setPinServiceable(true);
          setPinEtaText(pincodeGuard?.expressEtaDays || "10–15 Mins");
        }
      });
    return () => {
      cancelled = true;
    };
  }, [hasPincodeGuard, pincode, pincodeGuard?.expressEtaDays, totalAmount]);

  const handleSearch = (e: React.FormEvent) => {
    e.preventDefault();
    if (searchQuery.trim()) {
      navigate(`/products?search=${encodeURIComponent(searchQuery.trim())}`);
    } else {
      navigate("/products");
    }
  };

  const handleSavePincode = (e: React.FormEvent) => {
    e.preventDefault();
    const clean = pinDraft.replace(/\D/g, "").slice(0, 6);
    if (clean.length !== 6) return;
    setPincode(clean);
    try {
      localStorage.setItem(PIN_STORAGE_KEY, clean);
    } catch {}
    setPinOpen(false);
  };

  const handleAccountClick = () => {
    if (user?.isAuthenticated) {
      navigate("/profile");
    } else {
      window.dispatchEvent(new CustomEvent("openCustomerAuth"));
    }
  };

  return (
    <header
      style={{
        backgroundColor: "var(--theme-surface, #ffffff)",
        borderColor: "var(--theme-border, #e2e8f0)",
        fontFamily: "var(--theme-font-body, inherit)",
      }}
      className="sticky top-0 z-40 border-b shadow-xs"
    >
      {/* Top Delivery & SLA Strip */}
      <div
        style={{
          backgroundColor: "var(--theme-primary)",
          color: "var(--theme-primary-ink, #ffffff)",
        }}
        className="text-xs font-semibold px-4 py-1.5"
      >
        <div className="max-w-7xl mx-auto flex items-center justify-between gap-3">
          <div className="flex items-center gap-1.5 min-w-0">
            <Zap
              style={{ color: "var(--theme-accent, #fde047)" }}
              className="w-3.5 h-3.5 shrink-0"
            />
            <span className="truncate">
              {pinServiceable ? (
                <>
                  Delivery ETA: <strong>{pinEtaText || "10–15 Mins"}</strong>
                </>
              ) : (
                <span className="inline-flex items-center gap-1">
                  <AlertCircle className="w-3.5 h-3.5 shrink-0" />
                  Delivery unavailable for {pincode}
                </span>
              )}
            </span>
          </div>

          <div ref={pinRef} className="relative shrink-0">
            <button
              type="button"
              onClick={() => {
                setPinDraft(pincode);
                setPinOpen((prev) => !prev);
              }}
              className="flex items-center gap-1 hover:underline cursor-pointer"
            >
              <MapPin className="w-3 h-3 opacity-90" />
              <span>
                Deliver to: <strong>{pincode}</strong>
              </span>
              <ChevronDown className="w-3 h-3 opacity-90" />
            </button>

            {pinOpen && (
              <form
                onSubmit={handleSavePincode}
                style={{
                  backgroundColor: "var(--theme-surface, #ffffff)",
                  color: "var(--theme-ink, #0f172a)",
                  borderColor: "var(--theme-border, #e2e8f0)",
                  borderRadius: "var(--theme-radius, 12px)",
                }}
                className="absolute right-0 mt-2 w-64 border shadow-xl p-3 z-50 text-left"
              >
                <p className="text-[11px] font-bold uppercase tracking-wider opacity-70 mb-1.5">
                  Check Delivery Pincode
                </p>
                <div className="flex items-center gap-1.5">
                  <input
                    type="text"
                    inputMode="numeric"
                    maxLength={6}
                    value={pinDraft}
                    onChange={(e) => setPinDraft(e.target.value.replace(/\D/g, "").slice(0, 6))}
                    placeholder="6-digit pincode"
                    className="flex-1 min-w-0 rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-mono text-slate-900 focus:outline-hidden"
                  />
                  <button
                    type="submit"
                    disabled={pinDraft.length !== 6}
                    style={{
                      backgroundColor: "var(--theme-primary)",
                      color: "var(--theme-primary-ink, #ffffff)",
                    }}
                    className="rounded-lg px-3 py-1.5 text-xs font-bold disabled:opacity-40 cursor-pointer"
                  >
                    Apply
                  </button>
                </div>
                {hasPincodeGuard && (
                  <p className="mt-2 flex items-center gap-1 text-[11px] text-slate-500">
                    <CheckCircle2 className="w-3 h-3 shrink-0" />
                    <span>Live Pincode SLA & COD check active</span>
                  </p>
                )}
              </form>
            )}
          </div>
        </div>
      </div>

      {/* Main Header Bar */}
      <div className="max-w-7xl mx-auto px-4 py-2.5 flex items-center justify-between gap-3">
        <button
          type="button"
          onClick={() => navigate("/")}
          className="cursor-pointer flex items-center gap-2 shrink-0 text-left"
        >
          {branding.companyLogo ? (
            <img src={branding.companyLogo} alt={branding.companyName} className="h-8 object-contain" />
          ) : (
            <span
              style={{
                color: "var(--theme-primary)",
                fontFamily: "var(--theme-font-heading, inherit)",
              }}
              className="font-black text-xl tracking-tight"
            >
              {branding.companyName || "QuickMart"}
            </span>
          )}
        </button>

        {/* Instant Product Search Bar */}
        <form onSubmit={handleSearch} className="flex-1 max-w-xl relative">
          <input
            type="text"
            aria-label="Search store products"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder={`Search products${branding.companyName ? ` in ${branding.companyName}` : ""}...`}
            style={{
              backgroundColor: "var(--theme-surface-alt, #f8fafc)",
              borderColor: "var(--theme-border, #e2e8f0)",
              color: "var(--theme-ink, #0f172a)",
              borderRadius: "var(--theme-radius, 12px)",
            }}
            className="w-full border pl-9 pr-4 py-2 text-sm focus:outline-hidden focus:bg-white transition-all"
          />
          <Search className="w-4 h-4 opacity-50 absolute left-3 top-1/2 -translate-y-1/2" />
        </form>

        {/* Quick Nav + Account & Cart */}
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => navigate("/categories")}
            style={{ color: "var(--theme-body, #475569)" }}
            className="hidden md:inline-flex items-center text-xs font-semibold px-2.5 py-2 rounded-lg hover:bg-black/5 cursor-pointer"
          >
            Categories
          </button>

          <button
            type="button"
            onClick={handleAccountClick}
            style={
              user?.isAuthenticated
                ? { color: "var(--theme-ink, #0f172a)" }
                : {
                    color: "var(--theme-primary)",
                    borderColor: "var(--theme-border, #cbd5e1)",
                  }
            }
            className={`hidden sm:flex items-center gap-1.5 text-xs font-semibold px-3 py-2 rounded-lg transition-colors cursor-pointer ${
              user?.isAuthenticated ? "hover:bg-black/5" : "border hover:bg-black/5"
            }`}
          >
            <User className="w-4 h-4" />
            <span>{user?.isAuthenticated ? user.username?.split(" ")[0] || "Profile" : "Login"}</span>
          </button>

          <button
            type="button"
            onClick={openCartDrawer}
            style={{
              backgroundColor: "var(--theme-primary)",
              color: "var(--theme-primary-ink, #ffffff)",
              borderRadius: "var(--theme-radius, 12px)",
            }}
            className="flex items-center gap-2.5 px-3.5 py-2 font-semibold text-xs shadow-sm hover:brightness-95 transition-all cursor-pointer"
          >
            <div className="relative">
              <ShoppingBag className="w-4 h-4" />
              {cartItemCount > 0 && (
                <span
                  style={{
                    backgroundColor: "var(--theme-accent, #facc15)",
                    color: "var(--theme-accent-ink, #0f172a)",
                  }}
                  className="absolute -top-1.5 -right-1.5 text-[10px] font-bold w-4 h-4 rounded-full flex items-center justify-center"
                >
                  {cartItemCount}
                </span>
              )}
            </div>
            <div className="hidden sm:flex flex-col text-left leading-tight">
              <span>{cartItemCount} items</span>
              <span className="text-[10px] opacity-85 font-normal">
                ₹{Math.round(totalAmount).toLocaleString("en-IN")}
              </span>
            </div>
          </button>
        </div>
      </div>
    </header>
  );
};

export default GroceryHeader;
