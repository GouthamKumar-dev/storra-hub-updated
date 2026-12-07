// frontend/src/themes/tech/TechHeader.tsx
// Tech & Gadgets Command Header: Sleek Slate Bar + Wide Spec/SKU Search + Deal Nav + Cart Pill

import React, { useState } from "react";
import { useNavigate } from "react-router-dom";
import { Cpu, Search, ShoppingCart, User, Zap } from "lucide-react";
import { useBranding } from "../../context/BrandingContext";
import { useCart } from "../../context/CartContext";
import { HeaderProps } from "../types";

export const TechHeader: React.FC<HeaderProps> = ({ user, cartItemCount = 0 }) => {
  const navigate = useNavigate();
  const { branding } = useBranding();
  const { openCartDrawer } = useCart();
  const [query, setQuery] = useState("");

  const handleSearch = (e: React.FormEvent) => {
    e.preventDefault();
    if (query.trim()) {
      navigate(`/products?search=${encodeURIComponent(query.trim())}`);
    } else {
      navigate("/products");
    }
  };

  return (
    <header className="sticky top-0 z-40 bg-slate-950 text-white border-b border-slate-800 shadow-lg">
      <div className="max-w-7xl mx-auto px-4 h-16 flex items-center gap-4 justify-between">
        <button
          type="button"
          onClick={() => navigate("/")}
          className="flex items-center gap-2.5 shrink-0 cursor-pointer"
        >
          {branding.companyLogo ? (
            <img src={branding.companyLogo} alt={branding.companyName} className="h-8 w-8 rounded-lg object-cover" />
          ) : (
            <span
              style={{ backgroundColor: "var(--theme-primary, #2563eb)" }}
              className="h-8 w-8 rounded-lg flex items-center justify-center text-white"
            >
              <Cpu className="w-4 h-4" />
            </span>
          )}
          <div className="text-left">
            <p className="text-sm sm:text-base font-black tracking-tight leading-none">
              {branding.companyName || "TechStore"}
            </p>
            <p className="text-[10px] text-cyan-400 font-semibold tracking-wider uppercase mt-0.5">
              Official Store
            </p>
          </div>
        </button>

        <form onSubmit={handleSearch} className="flex-1 max-w-xl relative">
          <input
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search gadgets, model numbers, accessories..."
            className="w-full rounded-lg bg-slate-900 border border-slate-700 pl-9 pr-4 py-2 text-xs sm:text-sm text-white placeholder:text-slate-400 focus:outline-hidden focus:border-cyan-400"
          />
          <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
        </form>

        <div className="flex items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={() => navigate("/products")}
            className="hidden md:inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-xs font-semibold text-amber-300 hover:bg-slate-800 cursor-pointer"
          >
            <Zap className="w-3.5 h-3.5" />
            <span>Flash Deals</span>
          </button>

          <button
            type="button"
            onClick={() =>
              user?.isAuthenticated
                ? navigate("/profile")
                : window.dispatchEvent(new CustomEvent("openCustomerAuth"))
            }
            className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-xs font-semibold text-slate-200 hover:bg-slate-800 cursor-pointer"
          >
            <User className="w-4 h-4" />
            <span className="hidden sm:inline">{user?.isAuthenticated ? "Account" : "Sign In"}</span>
          </button>

          <button
            type="button"
            onClick={openCartDrawer}
            style={{
              backgroundColor: "var(--theme-primary, #2563eb)",
              color: "var(--theme-primary-ink, #ffffff)",
            }}
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg text-xs font-bold shadow-sm hover:brightness-110 cursor-pointer"
          >
            <ShoppingCart className="w-4 h-4" />
            <span>{cartItemCount}</span>
          </button>
        </div>
      </div>
    </header>
  );
};

export default TechHeader;
