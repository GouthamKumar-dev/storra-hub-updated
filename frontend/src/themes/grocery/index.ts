// frontend/src/themes/grocery/index.ts
// Quick-Commerce Grocery Storefront Theme Layout (20 Clients)
// Features: Sticky Pincode Delivery Search Header, Mobile Fixed Bottom Nav,
// Dense Instant '+ ADD' Quantity Stepper Cards.

import { IStorefrontThemeLayout } from "../types";
import GroceryHeader from "./GroceryHeader";
import GroceryBottomNav from "./GroceryBottomNav";
import GroceryProductCard from "./GroceryProductCard";
import GroceryHome from "./GroceryHome";
import FooterSection from "../../components/FooterSection";

export const GroceryThemeLayout: IStorefrontThemeLayout = {
  id: "quick-grocery",
  name: "Quick Commerce Grocery (Blinkit / Zepto Style)",
  description: "High-frequency quick-ordering layout with delivery pincode strip, live search, instant +ADD steppers, and mobile app-like bottom navigation.",
  category: "QuickCommerce",
  badges: ["20+ Stores", "Instant Add", "Mobile App Shell"],

  Header: GroceryHeader,
  BottomNav: GroceryBottomNav,
  HomePage: GroceryHome,
  ProductCard: GroceryProductCard,
  Footer: FooterSection,
};

export default GroceryThemeLayout;
