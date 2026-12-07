// frontend/src/themes/classic/index.ts
// Classic Retail & Boutique Storefront Theme (Default - 75 Clients)
// Wraps the existing Storra storefront views with zero regression.

import React from "react";
import { IStorefrontThemeLayout } from "../types";
import Navbar from "../../components/Navbar";
import FooterSection from "../../components/FooterSection";
import Customerdashboard from "../../dashboard/Customerdashboard";
import ProductCard from "../../cart/ProductCard";

export const ClassicThemeLayout: IStorefrontThemeLayout = {
  id: "classic",
  name: "Classic Retail (Fashion & Boutique)",
  description: "Standard editorial storefront layout with full-bleed hero banners, curated lookbooks, and slide-out cart drawer.",
  category: "Retail",
  badges: ["Default", "75+ Stores"],

  Header: Navbar,
  Footer: FooterSection,
  HomePage: Customerdashboard,
  ProductCard: ProductCard,
};

export default ClassicThemeLayout;
