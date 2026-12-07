// frontend/src/layout/MainLayout.tsx
// Universal Storefront Layout Shell
// Dynamically renders the active theme layout's Header and Mobile Bottom Navigation
// while preserving 100% of the shared router, auth, and cart state.

import React from "react";
import { Outlet, useNavigate } from "react-router-dom";
import { useAuth } from "../context/AuthContext";
import { useCart } from "../context/CartContext";
import { useStorefrontThemeLayout } from "../context/ThemeLayoutContext";
import { Slot } from "../core/Slot";

const MainLayout = () => {
  const navigate = useNavigate();
  const { user, logout } = useAuth();
  const { cartItems } = useCart();
  const { HeaderComponent, BottomNavComponent } = useStorefrontThemeLayout();

  return (
    <div className="storefront-shell flex flex-col min-h-screen">
      <HeaderComponent
        user={user}
        role={user.role}
        cartItemCount={user.isAuthenticated ? cartItems.length : 0}
        handleLogout={logout}
      />
      <main className="flex-1">
        <Outlet />
      </main>
      {BottomNavComponent && <BottomNavComponent />}
      <Slot name="global:floating-widgets" />
    </div>
  );
};

export default MainLayout;
