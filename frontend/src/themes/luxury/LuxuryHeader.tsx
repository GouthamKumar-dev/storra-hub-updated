// frontend/src/themes/luxury/LuxuryHeader.tsx
// Luxury Atelier Header: Centered editorial brand mark + minimal navigation + slide-out search & bag

import React, { useState } from "react";
import { useNavigate } from "react-router-dom";
import { Search, ShoppingBag, User, Heart, X } from "lucide-react";
import { useBranding } from "../../context/BrandingContext";
import { useCart } from "../../context/CartContext";
import { HeaderProps } from "../types";

export const LuxuryHeader: React.FC<HeaderProps> = ({ user, cartItemCount = 0 }) => {
  const navigate = useNavigate();
  const { branding } = useBranding();
  const { openCartDrawer } = useCart();
  const [searchOpen, setSearchOpen] = useState(false);
  const [query, setQuery] = useState("");

  const handleSearch = (e: React.FormEvent) => {
    e.preventDefault();
    setSearchOpen(false);
    if (query.trim()) {
      navigate(`/products?search=${encodeURIComponent(query.trim())}`);
    } else {
      navigate("/products");
    }
  };

  const handleAccount = () => {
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
        color: "var(--theme-ink, #14110f)",
        borderColor: "var(--theme-border, #e5e0d8)",
      }}
      className="sticky top-0 z-40 border-b backdrop-blur-md"
    >
      <div className="max-w-7xl mx-auto px-4 sm:px-6 h-16 flex items-center justify-between gap-4">
        {/* Left Editorial Links */}
        <nav className="hidden md:flex items-center gap-6 text-[11px] font-semibold uppercase tracking-[0.2em]">
          <button type="button" onClick={() => navigate("/products")} className="hover:opacity-65 cursor-pointer">
            Collection
          </button>
          <button type="button" onClick={() => navigate("/categories")} className="hover:opacity-65 cursor-pointer">
            Lookbooks
          </button>
          <button type="button" onClick={() => navigate("/about")} className="hover:opacity-65 cursor-pointer">
            Atelier
          </button>
        </nav>

        {/* Centered Luxury Wordmark */}
        <button
          type="button"
          onClick={() => navigate("/")}
          className="flex items-center gap-2.5 mx-auto md:mx-0 cursor-pointer"
        >
          {branding.companyLogo ? (
            <img src={branding.companyLogo} alt={branding.companyName} className="h-8 w-auto object-contain" />
          ) : null}
          <span
            style={{ fontFamily: "var(--theme-font-heading, 'Playfair Display', serif)" }}
            className="text-xl sm:text-2xl font-bold tracking-[0.14em] uppercase"
          >
            {branding.companyName || "ATELIER"}
          </span>
        </button>

        {/* Right Minimal Icons */}
        <div className="flex items-center gap-3 sm:gap-4">
          <button
            type="button"
            onClick={() => setSearchOpen((v) => !v)}
            aria-label="Search collection"
            className="p-1.5 hover:opacity-65 cursor-pointer"
          >
            {searchOpen ? <X className="w-4 h-4" /> : <Search className="w-4 h-4" />}
          </button>

          <button
            type="button"
            onClick={() => navigate("/wishlist")}
            aria-label="Wishlist"
            className="hidden sm:inline-flex p-1.5 hover:opacity-65 cursor-pointer"
          >
            <Heart className="w-4 h-4" />
          </button>

          <button
            type="button"
            onClick={handleAccount}
            aria-label="Account"
            className="p-1.5 hover:opacity-65 cursor-pointer"
          >
            <User className="w-4 h-4" />
          </button>

          <button
            type="button"
            onClick={openCartDrawer}
            className="inline-flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-[0.16em] px-3 py-1.5 border border-current/25 rounded-full hover:bg-black/5 cursor-pointer"
          >
            <ShoppingBag className="w-3.5 h-3.5" />
            <span>Bag ({cartItemCount})</span>
          </button>
        </div>
      </div>

      {searchOpen && (
        <div className="border-t border-black/10 px-4 py-3 bg-white/95">
          <form onSubmit={handleSearch} className="max-w-xl mx-auto flex items-center gap-2">
            <input
              type="text"
              autoFocus
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder={`Search the ${branding.companyName || "Atelier"} collection...`}
              className="flex-1 border-b border-black/25 px-2 py-1.5 text-sm focus:outline-hidden focus:border-black bg-transparent"
            />
            <button
              type="submit"
              style={{
                backgroundColor: "var(--theme-primary, #14110f)",
                color: "var(--theme-primary-ink, #ffffff)",
              }}
              className="px-4 py-1.5 text-[11px] font-bold uppercase tracking-widest cursor-pointer"
            >
              Find
            </button>
          </form>
        </div>
      )}
    </header>
  );
};

export default LuxuryHeader;
