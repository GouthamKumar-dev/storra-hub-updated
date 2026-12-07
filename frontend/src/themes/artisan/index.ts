// frontend/src/themes/artisan/index.ts
// Artisan Craft & D2C Collective Storefront Theme Layout

import React from "react";
import { IStorefrontThemeLayout } from "../types";
import ArtisanHeader from "./ArtisanHeader";
import ArtisanProductCard from "./ArtisanProductCard";
import FooterSection from "../../components/FooterSection";
import ModularThemeHome from "../shared/ModularThemeHome";

const ArtisanHome: React.FC = () =>
  React.createElement(ModularThemeHome, {
    layoutId: "artisan-craft",
    ProductCardComponent: ArtisanProductCard,
    gridClassName: "grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-6",
    catalogHeading: "Small-Batch Favorites",
    catalogSubheading: "Thoughtfully made goods from studio artisans and sustainable makers",
    emptyBadge: "SMALL BATCH",
  });

export const ArtisanThemeLayout: IStorefrontThemeLayout = {
  id: "artisan-craft",
  name: "D2C Artisan, Decor & Lifestyle",
  description: "Warm organic editorial layout with rounded pill navigation, story-first campaign sections, and soft craft cards.",
  category: "Retail",
  badges: ["D2C Story", "Organic Warm", "Rounded Cards"],

  Header: ArtisanHeader,
  HomePage: ArtisanHome,
  ProductCard: ArtisanProductCard,
  Footer: FooterSection,
};

export default ArtisanThemeLayout;
