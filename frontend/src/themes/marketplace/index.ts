// frontend/src/themes/marketplace/index.ts
// Multi-Category Superstore Marketplace Layout

import React from "react";
import { IStorefrontThemeLayout } from "../types";
import MarketplaceHeader from "./MarketplaceHeader";
import MarketplaceProductCard from "./MarketplaceProductCard";
import FooterSection from "../../components/FooterSection";
import ModularThemeHome from "../shared/ModularThemeHome";

const MarketplaceHome: React.FC = () =>
  React.createElement(ModularThemeHome, {
    layoutId: "marketplace-mega",
    ProductCardComponent: MarketplaceProductCard,
    gridClassName: "grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 gap-3",
    catalogHeading: "Top Value Picks Across Departments",
    catalogSubheading: "Compare everyday deals and add straight to cart in one tap",
    emptyBadge: "SUPERSTORE DEALS",
  });

export const MarketplaceThemeLayout: IStorefrontThemeLayout = {
  id: "marketplace-mega",
  name: "Marketplace Superstore (Amazon / Flipkart Style)",
  description: "Two-tier superstore navbar with live department rail, scoped search, and high-density 5-column deal grid.",
  category: "QuickCommerce",
  badges: ["Departments", "5-Col Grid", "Deal Ribbons"],

  Header: MarketplaceHeader,
  HomePage: MarketplaceHome,
  ProductCard: MarketplaceProductCard,
  Footer: FooterSection,
};

export default MarketplaceThemeLayout;
