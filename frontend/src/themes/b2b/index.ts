// frontend/src/themes/b2b/index.ts
// B2B Wholesale Storefront Theme Layout (5 Clients)
// Features: RFQ Hotline Header, SKU & MOQ Badges, Volume Discount Tables,
// Commercial Compliance Badges.

import { IStorefrontThemeLayout } from "../types";
import B2BHeader from "./B2BHeader";
import B2BProductCard from "./B2BProductCard";
import B2BHome from "./B2BHome";
import FooterSection from "../../components/FooterSection";

export const B2BThemeLayout: IStorefrontThemeLayout = {
  id: "b2b-wholesale",
  name: "B2B Wholesale & Industrial Supply",
  description: "Wholesale procurement layout featuring GST input tax indicators, MOQ requirements, volume pricing tiers, and RFQ workflows.",
  category: "B2B",
  badges: ["5+ Stores", "Wholesale Tiers", "MOQ Ordering"],

  Header: B2BHeader,
  HomePage: B2BHome,
  ProductCard: B2BProductCard,
  Footer: FooterSection,
};

export default B2BThemeLayout;
