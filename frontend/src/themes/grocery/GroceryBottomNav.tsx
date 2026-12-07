// frontend/src/themes/grocery/GroceryBottomNav.tsx
// Mobile Fixed Bottom Navigation Bar for Quick-Commerce Stores

import React from "react";
import { useNavigate, useLocation } from "react-router-dom";
import { Home, Grid, Search, ShoppingBag, User } from "lucide-react";
import { useCart } from "../../context/CartContext";
import { useAuth } from "../../context/AuthContext";

export const GroceryBottomNav: React.FC = () => {
  const navigate = useNavigate();
  const location = useLocation();
  const { cartItems, openCartDrawer } = useCart();
  const { user } = useAuth();

  const totalCount = cartItems.reduce((acc, i) => acc + (i.quantity || 1), 0);
  const isActive = (path: string) => location.pathname === path;

  const handleAccount = () => {
    if (user?.isAuthenticated) {
      navigate("/profile");
    } else {
      window.dispatchEvent(new CustomEvent("openCustomerAuth"));
    }
  };

  return (
    <nav
      style={{
        backgroundColor: "var(--theme-surface, #ffffff)",
        borderColor: "var(--theme-border, #e2e8f0)",
        fontFamily: "var(--theme-font-body, inherit)",
      }}
      className="sm:hidden fixed bottom-0 left-0 right-0 z-40 border-t px-2 py-1.5 flex items-center justify-around shadow-lg"
    >
      <button
        type="button"
        onClick={() => navigate("/")}
        style={isActive("/") ? { color: "var(--theme-primary)" } : undefined}
        className={`flex flex-col items-center gap-0.5 py-1 px-3 rounded-lg text-[10px] font-medium transition-colors cursor-pointer ${
          isActive("/") ? "font-bold" : "text-slate-500 hover:text-slate-900"
        }`}
      >
        <Home className="w-5 h-5" />
        <span>Home</span>
      </button>

      <button
        type="button"
        onClick={() => navigate("/categories")}
        style={isActive("/categories") ? { color: "var(--theme-primary)" } : undefined}
        className={`flex flex-col items-center gap-0.5 py-1 px-3 rounded-lg text-[10px] font-medium transition-colors cursor-pointer ${
          isActive("/categories") ? "font-bold" : "text-slate-500 hover:text-slate-900"
        }`}
      >
        <Grid className="w-5 h-5" />
        <span>Categories</span>
      </button>

      <button
        type="button"
        onClick={() => navigate("/products")}
        style={isActive("/products") ? { color: "var(--theme-primary)" } : undefined}
        className={`flex flex-col items-center gap-0.5 py-1 px-3 rounded-lg text-[10px] font-medium transition-colors cursor-pointer ${
          isActive("/products") ? "font-bold" : "text-slate-500 hover:text-slate-900"
        }`}
      >
        <Search className="w-5 h-5" />
        <span>Search</span>
      </button>

      <button
        type="button"
        onClick={openCartDrawer}
        style={{ color: "var(--theme-primary)" }}
        className="flex flex-col items-center gap-0.5 py-1 px-3 rounded-lg text-[10px] font-semibold relative cursor-pointer"
      >
        <div className="relative">
          <ShoppingBag className="w-5 h-5" />
          {totalCount > 0 && (
            <span
              style={{
                backgroundColor: "var(--theme-primary)",
                color: "var(--theme-primary-ink, #ffffff)",
              }}
              className="absolute -top-1 -right-2 text-[9px] font-extrabold w-4 h-4 rounded-full flex items-center justify-center"
            >
              {totalCount}
            </span>
          )}
        </div>
        <span>Cart</span>
      </button>

      <button
        type="button"
        onClick={handleAccount}
        style={isActive("/profile") ? { color: "var(--theme-primary)" } : undefined}
        className={`flex flex-col items-center gap-0.5 py-1 px-3 rounded-lg text-[10px] font-medium transition-colors cursor-pointer ${
          isActive("/profile") ? "font-bold" : "text-slate-500 hover:text-slate-900"
        }`}
      >
        <User className="w-5 h-5" />
        <span>{user?.isAuthenticated ? "Profile" : "Login"}</span>
      </button>
    </nav>
  );
};

export default GroceryBottomNav;
