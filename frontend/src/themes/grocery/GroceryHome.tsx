// frontend/src/themes/grocery/GroceryHome.tsx
// Quick-Commerce Homepage View — Schema-driven via Canva Studio + CSS-token-driven category & essentials blocks

import React, { useEffect, useMemo, useState } from "react";
import { useNavigate } from "react-router-dom";
import api from "../../utils/api";
import { GroceryProductCard } from "./GroceryProductCard";
import BannerCarousel from "../../components/BannerCarousel";
import CouponCarousel from "../../components/CouponCarousel";
import DiscountPage from "../../components/DiscountPage";
import { useStorefrontThemeLayout } from "../../context/ThemeLayoutContext";
import { useHomepageStudioRuntime } from "../../hooks/useHomepageStudioRuntime";
import {
  CustomBannerBlockView,
  StudioSectionWrapper,
  TrustStripBlockView,
} from "../../components/StudioSectionWrapper";
import FreeformSectionView from "../../components/FreeformSectionView";
import type { StudioSectionBlock } from "../../types/homepageStudio";
import { Zap, Flame } from "lucide-react";

export const GroceryHome: React.FC = () => {
  const navigate = useNavigate();
  const { FooterComponent } = useStorefrontThemeLayout();
  const { blocks, isPreview, selectedSectionId, notifySelectSection } =
    useHomepageStudioRuntime("quick-grocery");

  const [categories, setCategories] = useState<any[]>([]);
  const [products, setProducts] = useState<any[]>([]);
  const [selectedCategoryId, setSelectedCategoryId] = useState<string>("ALL");
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const fetchData = async () => {
      try {
        setLoading(true);
        const [catRes, prodRes] = await Promise.allSettled([
          api.get("/user/shop/categories"),
          api.get("/user/shop/products?limit=24"),
        ]);

        if (catRes.status === "fulfilled") {
          const cats = catRes.value.data?.categories ?? catRes.value.data;
          setCategories(Array.isArray(cats) ? cats : []);
        }
        if (prodRes.status === "fulfilled") {
          const prods = prodRes.value.data?.products ?? prodRes.value.data;
          setProducts(Array.isArray(prods) ? prods : []);
        }
      } catch (err) {
        console.error("GroceryHome load error", err);
      } finally {
        setLoading(false);
      }
    };
    fetchData();
  }, []);

  const filteredProducts = useMemo(() => {
    if (selectedCategoryId === "ALL") return products;
    return products.filter((p) => {
      const catId = p.categoryId || p.category?.id || p.category?._id || p.category;
      return String(catId) === String(selectedCategoryId);
    });
  }, [products, selectedCategoryId]);

  const renderSection = (block: StudioSectionBlock) => {
    switch (block.type) {
      case "promo-banners":
        return (
          <div className="max-w-7xl mx-auto px-4 pt-4">
            <BannerCarousel />
          </div>
        );

      case "coupons":
        return <CouponCarousel />;

      case "discounts":
        return <DiscountPage />;

      case "categories":
        return (
          <section className="max-w-7xl mx-auto px-4 py-3">
            <div className="flex items-center justify-between mb-3">
              <div
                style={{ fontFamily: "var(--theme-font-heading, inherit)" }}
                className="flex items-center gap-1.5 font-bold text-base sm:text-lg"
              >
                <Zap style={{ color: "var(--theme-primary)" }} className="w-4 h-4" />
                <span>{block.headerTitle || "Shop by Category"}</span>
              </div>
              <button
                type="button"
                onClick={() => navigate("/categories")}
                style={{ color: "var(--theme-primary)" }}
                className="text-xs font-bold hover:underline cursor-pointer"
              >
                See All &rarr;
              </button>
            </div>

            {categories.length === 0 && !loading ? (
              <div className="text-xs opacity-60 py-2">No categories configured yet.</div>
            ) : (
              <div className="flex items-center gap-3 overflow-x-auto no-scrollbar pb-2">
                <button
                  type="button"
                  onClick={() => setSelectedCategoryId("ALL")}
                  style={{
                    backgroundColor:
                      selectedCategoryId === "ALL"
                        ? "var(--theme-primary)"
                        : "var(--theme-surface, #ffffff)",
                    color:
                      selectedCategoryId === "ALL"
                        ? "var(--theme-primary-ink, #ffffff)"
                        : "var(--theme-ink, #0f172a)",
                    borderColor:
                      selectedCategoryId === "ALL"
                        ? "var(--theme-primary)"
                        : "var(--theme-border, #e2e8f0)",
                    borderRadius: "var(--theme-radius, 12px)",
                  }}
                  className="shrink-0 px-4 py-2.5 border text-xs font-bold shadow-2xs transition-all cursor-pointer"
                >
                  All Items
                </button>

                {categories.slice(0, 12).map((cat) => {
                  const catId = String(cat.id || cat._id || cat.slug || "");
                  const isSelected = selectedCategoryId === catId;
                  return (
                    <button
                      key={catId}
                      type="button"
                      onClick={() => setSelectedCategoryId(isSelected ? "ALL" : catId)}
                      style={{
                        backgroundColor: "var(--theme-surface, #ffffff)",
                        borderColor: isSelected
                          ? "var(--theme-primary)"
                          : "var(--theme-border, #e2e8f0)",
                        borderRadius: "var(--theme-radius, 14px)",
                      }}
                      className={`shrink-0 flex items-center gap-2.5 px-3 py-1.5 border transition-all cursor-pointer ${
                        isSelected ? "ring-2 ring-[var(--theme-primary)]/25 shadow-xs" : "hover:shadow-2xs"
                      }`}
                    >
                      <div className="w-9 h-9 rounded-lg overflow-hidden bg-slate-50 flex items-center justify-center shrink-0">
                        {cat.image ? (
                          <img src={cat.image} alt={cat.name} className="w-full h-full object-cover" />
                        ) : (
                          <span
                            style={{ color: "var(--theme-primary)" }}
                            className="font-bold text-xs"
                          >
                            {cat.name?.[0] || "C"}
                          </span>
                        )}
                      </div>
                      <span className="text-xs font-semibold whitespace-nowrap">{cat.name}</span>
                    </button>
                  );
                })}
              </div>
            )}
          </section>
        );

      case "grocery-essentials":
      case "featured":
        return (
          <section className="max-w-7xl mx-auto px-4 pb-6">
            <div className="flex items-center justify-between mb-3.5">
              <div
                style={{ fontFamily: "var(--theme-font-heading, inherit)" }}
                className="flex items-center gap-1.5 font-bold text-base sm:text-lg"
              >
                <Flame className="w-4 h-4 text-rose-500 fill-rose-500" />
                <span>{block.headerTitle || "Daily Essentials & Quick Picks"}</span>
              </div>
              <button
                type="button"
                onClick={() => navigate("/products")}
                style={{ color: "var(--theme-primary)" }}
                className="text-xs font-bold hover:underline cursor-pointer"
              >
                Browse All &rarr;
              </button>
            </div>

            {loading ? (
              <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-6 gap-3">
                {Array.from({ length: 6 }).map((_, i) => (
                  <div key={i} className="h-52 bg-slate-200/70 rounded-2xl animate-pulse" />
                ))}
              </div>
            ) : filteredProducts.length === 0 ? (
              <div
                style={{
                  backgroundColor: "var(--theme-surface, #ffffff)",
                  borderColor: "var(--theme-border, #e2e8f0)",
                  borderRadius: "var(--theme-radius, 16px)",
                }}
                className="border p-8 text-center text-sm opacity-75"
              >
                No products matched this category yet.
              </div>
            ) : (
              <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-6 gap-3">
                {filteredProducts.map((product) => (
                  <GroceryProductCard key={product.id || product._id} product={product} />
                ))}
              </div>
            )}
          </section>
        );

      case "custom-banner":
        return <CustomBannerBlockView block={block} />;

      case "trust-strip":
        return <TrustStripBlockView block={block} />;

      case "freeform-section":
        return <FreeformSectionView block={block} />;

      case "footer":
        return <FooterComponent />;

      default:
        return null;
    }
  };

  return (
    <div
      style={{
        backgroundColor: "var(--theme-surface-alt, #f8fafc)",
        fontFamily: "var(--theme-font-body, inherit)",
        color: "var(--theme-ink, #0f172a)",
      }}
      className="min-h-screen flex flex-col pb-16 sm:pb-0"
    >
      {blocks.map((block) => (
        <StudioSectionWrapper
          key={block.id}
            block={block}
            homeOrderBlock
          isPreview={isPreview}
          isSelected={selectedSectionId === block.id}
          onSelect={notifySelectSection}
        >
          {renderSection(block)}
        </StudioSectionWrapper>
      ))}
    </div>
  );
};

export default GroceryHome;
