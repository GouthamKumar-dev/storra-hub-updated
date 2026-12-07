// frontend/src/themes/artisan/ArtisanHeader.tsx
// D2C Artisan & Craft Collective Header: Warm Story-Led Pill Navigation

import React from "react";
import { useNavigate } from "react-router-dom";
import { Search, ShoppingBag, Sparkles, User } from "lucide-react";
import { useBranding } from "../../context/BrandingContext";
import { useCart } from "../../context/CartContext";
import { HeaderProps } from "../types";

export const ArtisanHeader: React.FC<HeaderProps> = ({ user, cartItemCount = 0 }) => {
  const navigate = useNavigate();
  const { branding } = useBranding();
  const { openCartDrawer } = useCart();

  return (
    <header
      style={{
        backgroundColor: "var(--theme-surface, #fbf8f3)",
        color: "var(--theme-ink, #292524)",
        borderColor: "var(--theme-border, #e7e0d5)",
      }}
      className="sticky top-0 z-40 border-b"
    >
      <div className="max-w-7xl mx-auto px-4 sm:px-6 h-16 flex items-center justify-between gap-4">
        <button type="button" onClick={() => navigate("/")} className="flex items-center gap-2.5 cursor-pointer">
          {branding.companyLogo ? (
            <img src={branding.companyLogo} alt={branding.companyName} className="h-9 w-9 rounded-full object-cover border border-stone-200" />
          ) : (
            <span
              style={{ backgroundColor: "var(--theme-surface-alt, #f3ede2)" }}
              className="h-9 w-9 rounded-full flex items-center justify-center"
            >
              <Sparkles className="w-4 h-4 text-amber-700" />
            </span>
          )}
          <span
            style={{ fontFamily: "var(--theme-font-heading, 'Lora', serif)" }}
            className="text-lg sm:text-xl font-bold tracking-tight"
          >
            {branding.companyName || "Craft Collective"}
          </span>
        </button>

        <nav className="hidden md:flex items-center gap-2">
          {[
            { label: "All Crafts", path: "/products" },
            { label: "Collections", path: "/categories" },
            { label: "Our Story", path: "/about" },
          ].map((item) => (
            <button
              key={item.path}
              type="button"
              onClick={() => navigate(item.path)}
              className="px-3.5 py-1.5 rounded-full text-xs font-semibold hover:bg-stone-200/60 transition-colors cursor-pointer"
            >
              {item.label}
            </button>
          ))}
        </nav>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => navigate("/products")}
            aria-label="Browse products"
            className="p-2 rounded-full hover:bg-stone-200/60 cursor-pointer"
          >
            <Search className="w-4 h-4" />
          </button>

          <button
            type="button"
            onClick={() =>
              user?.isAuthenticated
                ? navigate("/profile")
                : window.dispatchEvent(new CustomEvent("openCustomerAuth"))
            }
            className="hidden sm:inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full text-xs font-semibold hover:bg-stone-200/60 cursor-pointer"
          >
            <User className="w-4 h-4" />
            <span>{user?.isAuthenticated ? "Account" : "Login"}</span>
          </button>

          <button
            type="button"
            onClick={openCartDrawer}
            style={{
              backgroundColor: "var(--theme-primary, #6b4226)",
              color: "var(--theme-primary-ink, #ffffff)",
            }}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-full text-xs font-bold shadow-xs hover:brightness-110 cursor-pointer"
          >
            <ShoppingBag className="w-3.5 h-3.5" />
            <span>Basket ({cartItemCount})</span>
          </button>
        </div>
      </div>
    </header>
  );
};

export default ArtisanHeader;
