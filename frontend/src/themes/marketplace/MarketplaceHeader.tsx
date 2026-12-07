// frontend/src/themes/marketplace/MarketplaceHeader.tsx
// Multi-Category Superstore Header: Search + Department Bar synced with store categories

import React, { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import { LayoutGrid, MapPin, Search, ShoppingCart, User } from "lucide-react";
import api from "../../utils/api";
import { useBranding } from "../../context/BrandingContext";
import { useCart } from "../../context/CartContext";
import { HeaderProps } from "../types";

export const MarketplaceHeader: React.FC<HeaderProps> = ({ user, cartItemCount = 0 }) => {
  const navigate = useNavigate();
  const { branding } = useBranding();
  const { openCartDrawer } = useCart();
  const [query, setQuery] = useState("");
  const [categories, setCategories] = useState<any[]>([]);

  useEffect(() => {
    api
      .get("/user/shop/categories")
      .then((res) => {
        const cats = res.data?.categories ?? res.data;
        if (Array.isArray(cats)) setCategories(cats.slice(0, 10));
      })
      .catch(() => {});
  }, []);

  const handleSearch = (e: React.FormEvent) => {
    e.preventDefault();
    if (query.trim()) {
      navigate(`/products?search=${encodeURIComponent(query.trim())}`);
    } else {
      navigate("/products");
    }
  };

  return (
    <header
      style={{ backgroundColor: "var(--theme-primary, #1e3a8a)", color: "var(--theme-primary-ink, #ffffff)" }}
      className="sticky top-0 z-40 shadow-md"
    >
      {/* Main Utility Bar */}
      <div className="max-w-7xl mx-auto px-4 py-2.5 flex items-center gap-3 sm:gap-4 justify-between">
        <button type="button" onClick={() => navigate("/")} className="flex items-center gap-2 shrink-0 cursor-pointer">
          {branding.companyLogo ? (
            <img src={branding.companyLogo} alt={branding.companyName} className="h-8 w-8 rounded-md object-cover bg-white p-0.5" />
          ) : null}
          <span className="text-base sm:text-lg font-black tracking-tight truncate max-w-[160px]">
            {branding.companyName || "SuperStore"}
          </span>
        </button>

        <span className="hidden lg:inline-flex items-center gap-1 text-[11px] opacity-85 shrink-0">
          <MapPin className="w-3.5 h-3.5" />
          <span>Delivering Pan-India</span>
        </span>

        <form onSubmit={handleSearch} className="flex-1 max-w-2xl relative text-slate-900">
          <input
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder={`Search all departments in ${branding.companyName || "store"}...`}
            className="w-full rounded-lg bg-white pl-3.5 pr-10 py-2 text-xs sm:text-sm focus:outline-hidden shadow-xs"
          />
          <button
            type="submit"
            aria-label="Search"
            style={{ backgroundColor: "var(--theme-accent, #facc15)", color: "var(--theme-accent-ink, #0f172a)" }}
            className="absolute right-1 top-1 bottom-1 px-2.5 rounded-md flex items-center justify-center cursor-pointer"
          >
            <Search className="w-3.5 h-3.5" />
          </button>
        </form>

        <div className="flex items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={() =>
              user?.isAuthenticated
                ? navigate("/profile")
                : window.dispatchEvent(new CustomEvent("openCustomerAuth"))
            }
            className="hidden sm:inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg hover:bg-white/10 text-xs font-semibold cursor-pointer"
          >
            <User className="w-4 h-4" />
            <span>{user?.isAuthenticated ? user.username?.split(" ")[0] || "Account" : "Sign In"}</span>
          </button>

          <button
            type="button"
            onClick={openCartDrawer}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-white/15 hover:bg-white/25 text-xs font-bold cursor-pointer"
          >
            <ShoppingCart className="w-4 h-4" />
            <span>Cart ({cartItemCount})</span>
          </button>
        </div>
      </div>

      {/* Department Strip */}
      <div className="bg-black/20 border-t border-white/10">
        <div className="max-w-7xl mx-auto px-4 py-1.5 flex items-center gap-4 overflow-x-auto no-scrollbar text-[11px] font-semibold">
          <button
            type="button"
            onClick={() => navigate("/categories")}
            className="inline-flex items-center gap-1 shrink-0 hover:underline cursor-pointer"
          >
            <LayoutGrid className="w-3.5 h-3.5" />
            <span>All Departments</span>
          </button>
          {categories.map((cat) => (
            <button
              key={cat.id || cat._id}
              type="button"
              onClick={() => navigate(`/products?category=${encodeURIComponent(cat.id || cat._id)}`)}
              className="shrink-0 opacity-90 hover:opacity-100 hover:underline cursor-pointer"
            >
              {cat.name}
            </button>
          ))}
        </div>
      </div>
    </header>
  );
};

export default MarketplaceHeader;
