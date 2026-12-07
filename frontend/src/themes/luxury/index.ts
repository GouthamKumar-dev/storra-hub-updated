// frontend/src/themes/luxury/index.ts
// Luxury Atelier Storefront Theme Layout

import React from "react";
import { IStorefrontThemeLayout } from "../types";
import LuxuryHeader from "./LuxuryHeader";
import LuxuryProductCard from "./LuxuryProductCard";
import FooterSection from "../../components/FooterSection";
import ModularThemeHome from "../shared/ModularThemeHome";

const LuxuryHome: React.FC = () =>
  React.createElement(ModularThemeHome, {
    layoutId: "luxury-atelier",
    ProductCardComponent: LuxuryProductCard,
    gridClassName: "grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-x-5 gap-y-10",
    catalogHeading: "Atelier Signatures",
    catalogSubheading: "Curated seasonal silhouettes crafted for effortless elegance",
    emptyBadge: "THE EDIT",
  });

export const LuxuryThemeLayout: IStorefrontThemeLayout = {
  id: "luxury-atelier",
  name: "Luxury Boutique & Atelier",
  description: "Centered editorial serif header with 3:4 portrait lookbook cards, secondary image hover transitions, and refined gallery spacing.",
  category: "Retail",
  badges: ["Editorial", "3:4 Lookbook", "Serif"],

  Header: LuxuryHeader,
  HomePage: LuxuryHome,
  ProductCard: LuxuryProductCard,
  Footer: FooterSection,
};

export default LuxuryThemeLayout;
