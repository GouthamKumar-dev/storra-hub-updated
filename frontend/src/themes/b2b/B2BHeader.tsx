// frontend/src/themes/b2b/B2BHeader.tsx
// B2B Wholesale Portal Header: Compliance Strip + SKU Search + Account & Bulk PO Cart

import React, { useState } from "react";
import { useNavigate } from "react-router-dom";
import { Building2, Phone, ShoppingCart, ShieldCheck, Search, User, ClipboardList } from "lucide-react";
import { useBranding } from "../../context/BrandingContext";
import { useCart } from "../../context/CartContext";
import { useExtensionRuntime } from "../../core/Slot";
import { HeaderProps } from "../types";

export const B2BHeader: React.FC<HeaderProps> = ({ user, cartItemCount = 0 }) => {
  const navigate = useNavigate();
  const { branding } = useBranding();
  const { openCartDrawer } = useCart();
  const { b2bSeller } = useExtensionRuntime();
  const [skuSearch, setSkuSearch] = useState("");

  const handleSearch = (e: React.FormEvent) => {
    e.preventDefault();
    if (skuSearch.trim()) {
      navigate(`/products?search=${encodeURIComponent(skuSearch.trim())}`);
    } else {
      navigate("/products");
    }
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
      style={{ fontFamily: "var(--theme-font-body, inherit)" }}
      className="sticky top-0 z-40 bg-slate-900 text-white border-b border-slate-800 shadow-md"
    >
      {/* Top B2B Compliance & Support Strip */}
      <div className="bg-slate-950 text-slate-300 text-xs px-4 py-1.5 border-b border-slate-800/80">
        <div className="max-w-7xl mx-auto flex items-center justify-between gap-2">
          <div className="flex items-center gap-3 min-w-0">
            <span
              style={{ color: "var(--theme-accent, #34d399)" }}
              className="flex items-center gap-1 font-semibold truncate"
            >
              <ShieldCheck className="w-3.5 h-3.5 shrink-0" />
              <span>
                {b2bSeller?.gstin
                  ? `Verified GSTIN ${b2bSeller.gstin} • Input Tax Credit`
                  : "GST Invoicing & Input Tax Credit"}
              </span>
            </span>
            <span className="hidden md:inline text-slate-600">|</span>
            <span className="hidden md:inline text-slate-400">Direct Factory Wholesale Rates</span>
          </div>
          <div className="flex items-center gap-3 shrink-0">
            <button
              type="button"
              onClick={() => navigate("/contact")}
              className="flex items-center gap-1 hover:text-white transition-colors cursor-pointer"
            >
              <Phone style={{ color: "var(--theme-accent, #34d399)" }} className="w-3 h-3" />
              <span className="text-[11px] font-medium">Request RFQ Quote</span>
            </button>
          </div>
        </div>
      </div>

      {/* Main B2B Navigation */}
      <div className="max-w-7xl mx-auto px-4 py-3 flex items-center justify-between gap-4">
        <button
          type="button"
          onClick={() => navigate("/")}
          className="cursor-pointer flex items-center gap-2.5 shrink-0 text-left"
        >
          {branding.companyLogo ? (
            <img src={branding.companyLogo} alt={branding.companyName} className="h-8 object-contain" />
          ) : (
            <Building2 style={{ color: "var(--theme-accent, #34d399)" }} className="w-6 h-6 shrink-0" />
          )}
          <div className="flex flex-col">
            <span
              style={{ fontFamily: "var(--theme-font-heading, inherit)" }}
              className="font-extrabold text-base sm:text-lg tracking-tight text-white leading-tight"
            >
              {branding.companyName || "Wholesale Portal"}
            </span>
            <span
              style={{ color: "var(--theme-accent, #34d399)" }}
              className="text-[10px] font-bold tracking-widest uppercase"
            >
              B2B WHOLESALE PORTAL
            </span>
          </div>
        </button>

        {/* SKU / Product Search Bar */}
        <form onSubmit={handleSearch} className="hidden sm:block flex-1 max-w-md relative">
          <input
            type="text"
            aria-label="Search B2B SKU or product name"
            value={skuSearch}
            onChange={(e) => setSkuSearch(e.target.value)}
            placeholder="Search SKU, hamper, corporate gift..."
            style={{ borderRadius: "var(--theme-radius, 8px)" }}
            className="w-full bg-slate-800/90 border border-slate-700 text-white placeholder:text-slate-400 pl-9 pr-3 py-1.5 text-xs focus:outline-hidden focus:border-white/50"
          />
          <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
        </form>

        {/* Navigation Links */}
        <nav className="hidden lg:flex items-center gap-5 text-xs font-semibold text-slate-300">
          <button
            type="button"
            onClick={() => navigate("/products")}
            className="hover:text-white transition-colors cursor-pointer"
          >
            All SKUs
          </button>
          <button
            type="button"
            onClick={() => navigate("/categories")}
            className="hover:text-white transition-colors cursor-pointer"
          >
            Categories
          </button>
          {user?.isAuthenticated && (
            <button
              type="button"
              onClick={() => navigate("/myorders")}
              className="inline-flex items-center gap-1 hover:text-white transition-colors cursor-pointer"
            >
              <ClipboardList className="w-3.5 h-3.5" />
              <span>PO Orders</span>
            </button>
          )}
        </nav>

        {/* Actions: Account & Bulk Cart */}
        <div className="flex items-center gap-2.5">
          <button
            type="button"
            onClick={handleAccountClick}
            className="hidden sm:inline-flex items-center gap-1.5 text-xs font-semibold text-slate-200 hover:text-white px-2.5 py-2 rounded-lg hover:bg-slate-800 transition-colors cursor-pointer"
          >
            <User className="w-4 h-4" />
            <span>{user?.isAuthenticated ? user.username?.split(" ")[0] || "Account" : "Buyer Login"}</span>
          </button>

          <button
            type="button"
            onClick={openCartDrawer}
            style={{
              backgroundColor: "var(--theme-primary)",
              color: "var(--theme-primary-ink, #ffffff)",
              borderRadius: "var(--theme-radius, 8px)",
            }}
            className="flex items-center gap-2 px-3.5 py-2 font-semibold text-xs transition-all shadow-sm hover:brightness-110 cursor-pointer"
          >
            <ShoppingCart className="w-4 h-4" />
            <span>Purchase Order ({cartItemCount})</span>
          </button>
        </div>
      </div>
    </header>
  );
};

export default B2BHeader;
