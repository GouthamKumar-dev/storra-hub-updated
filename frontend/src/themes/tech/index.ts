// frontend/src/themes/tech/index.ts
// Electronics & Gadgets Storefront Theme Layout

import React from "react";
import { IStorefrontThemeLayout } from "../types";
import TechHeader from "./TechHeader";
import TechProductCard from "./TechProductCard";
import FooterSection from "../../components/FooterSection";
import ModularThemeHome from "../shared/ModularThemeHome";

const TechHome: React.FC = () =>
  React.createElement(ModularThemeHome, {
    layoutId: "electronics-hub",
    ProductCardComponent: TechProductCard,
    gridClassName: "grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-4",
    catalogHeading: "Flagship Gear & Top Deals",
    catalogSubheading: "Genuine warranty-backed electronics with express pan-India dispatch",
    emptyBadge: "TECH CATALOG",
  });

export const TechThemeLayout: IStorefrontThemeLayout = {
  id: "electronics-hub",
  name: "Electronics & Tech Megastore",
  description: "Dark command header, spec-highlighted 4:3 product cards with savings breakdown, warranty status, and fast deal filtering.",
  category: "Retail",
  badges: ["Electronics", "Savings Badges", "Spec Grid"],

  Header: TechHeader,
  HomePage: TechHome,
  ProductCard: TechProductCard,
  Footer: FooterSection,
};

export default TechThemeLayout;
