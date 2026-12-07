// frontend/src/themes/types.ts
// Storefront Theme Layout Engine Types
// Allows divergent UI/UX layouts (Classic Fashion, Quick Commerce Grocery, B2B Wholesale)
// to plug into a single universal codebase without branching.

import React from "react";

export interface HeaderProps {
  user?: any;
  role?: string | null;
  cartItemCount?: number;
  handleLogout?: () => void;
}

export interface ProductCardProps {
  product: {
    id: string;
    name: string;
    price: number;
    discount?: number;
    image?: string;
    secondaryImage?: string | null;
    stock?: number;
    category?: any;
    unit?: string;
    moq?: number; // Minimum Order Quantity for B2B
    sku?: string;
  };
}

export interface IStorefrontThemeLayout {
  readonly id: string;
  readonly name: string;
  readonly description: string;
  readonly category: "Retail" | "QuickCommerce" | "B2B" | "Custom";
  readonly badges?: string[];

  // Shell Layout Components (Fall back to default Navbar/Footer if undefined)
  Header?: React.ComponentType<HeaderProps>;
  Footer?: React.ComponentType;
  BottomNav?: React.ComponentType; // Mobile app-style fixed bottom navigation

  // Page Level Views (Fall back to standard Customerdashboard, PDP, etc. if undefined)
  HomePage?: React.ComponentType;
  ProductCard?: React.ComponentType<ProductCardProps>;
  ProductDetailPage?: React.ComponentType;
  CategoryPage?: React.ComponentType;
}
