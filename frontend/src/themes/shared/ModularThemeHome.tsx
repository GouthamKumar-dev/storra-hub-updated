// frontend/src/themes/shared/ModularThemeHome.tsx
// Shared Studio-driven Storefront Home composer for modular UI Style packs.
// Supports all Studio blocks cleanly with customizable grid & product card components.

import React, { useEffect, useMemo, useState } from "react";
import { useNavigate } from "react-router-dom";
import api from "../../utils/api";
import HeroSection from "../../components/HeroSection";
import CouponCarousel from "../../components/CouponCarousel";
import CategorySection from "../../cart/CategorySection";
import BannerCarousel from "../../components/BannerCarousel";
import CuratedLooksGallery from "../../components/CuratedLooksGallery";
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
import type { ProductCardProps } from "../types";
import { ArrowRight } from "lucide-react";

interface ModularThemeHomeProps {
  layoutId: string;
  ProductCardComponent: React.ComponentType<ProductCardProps>;
  gridClassName: string;
  catalogHeading?: string;
  catalogSubheading?: string;
  showCategoryFilterBar?: boolean;
  emptyBadge?: string;
}

export const ModularThemeHome: React.FC<ModularThemeHomeProps> = ({
  layoutId,
  ProductCardComponent,
  gridClassName,
  catalogHeading = "Curated Collection",
  catalogSubheading,
  showCategoryFilterBar = true,
  emptyBadge,
}) => {
  const navigate = useNavigate();
  const { FooterComponent } = useStorefrontThemeLayout();
  const { blocks, isPreview, selectedSectionId, notifySelectSection } =
    useHomepageStudioRuntime(layoutId);

  const [products, setProducts] = useState<any[]>([]);
  const [categories, setCategories] = useState<any[]>([]);
  const [selectedCat, setSelectedCat] = useState<string>("ALL");
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let cancelled = false;
    const loadCatalog = async () => {
      try {
        setLoading(true);
        const [prodRes, catRes] = await Promise.allSettled([
          api.get("/user/shop/products?limit=24"),
          api.get("/user/shop/categories"),
        ]);
        if (cancelled) return;
        if (prodRes.status === "fulfilled") {
          const prods = prodRes.value.data?.products ?? prodRes.value.data;
          setProducts(Array.isArray(prods) ? prods : []);
        }
        if (catRes.status === "fulfilled") {
          const cats = catRes.value.data?.categories ?? catRes.value.data;
          setCategories(Array.isArray(cats) ? cats : []);
        }
      } catch {
        // fail quietly on preview
      } finally {
        if (!cancelled) setLoading(false);
      }
    };
    void loadCatalog();
    return () => {
      cancelled = true;
    };
  }, []);

  const filteredProducts = useMemo(() => {
    if (selectedCat === "ALL") return products.slice(0, 12);
    return products
      .filter((p) => {
        const cid = p.categoryId || p.category?.id || p.category?._id || p.category;
        return String(cid) === String(selectedCat);
      })
      .slice(0, 12);
  }, [products, selectedCat]);

  const renderSection = (block: StudioSectionBlock) => {
    switch (block.type) {
      case "hero":
        return <HeroSection />;

      case "coupons":
        return <CouponCarousel />;

      case "categories":
        return <CategorySection />;

      case "promo-banners":
        return <BannerCarousel />;

      case "curated-looks":
        return <CuratedLooksGallery />;

      case "discounts":
        return <DiscountPage />;

      case "custom-banner":
        return <CustomBannerBlockView block={block} />;

      case "trust-strip":
        return <TrustStripBlockView block={block} />;

      case "freeform-section":
        return <FreeformSectionView block={block} />;

      case "featured":
      case "grocery-essentials":
      case "b2b-catalog":
        return (
          <section className="max-w-7xl mx-auto px-4 py-6 sm:py-8">
            <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-3 mb-5">
              <div>
                {emptyBadge && (
                  <span
                    style={{
                      backgroundColor: "var(--theme-surface-alt, #f1f5f9)",
                      color: "var(--theme-primary)",
                    }}
                    className="inline-block text-[10px] font-bold uppercase tracking-widest px-2.5 py-1 rounded-full mb-2"
                  >
                    {emptyBadge}
                  </span>
                )}
                <h2
                  style={{ fontFamily: "var(--theme-font-heading, inherit)" }}
                  className="text-xl sm:text-2xl font-black tracking-tight"
                >
                  {block.headerTitle || catalogHeading}
                </h2>
                {(block.headerSubtitle || catalogSubheading) && (
                  <p className="text-xs sm:text-sm opacity-75 mt-1">
                    {block.headerSubtitle || catalogSubheading}
                  </p>
                )}
              </div>

              <button
                type="button"
                onClick={() => navigate("/products")}
                style={{ color: "var(--theme-primary)" }}
                className="inline-flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider hover:underline cursor-pointer self-start sm:self-auto"
              >
                <span>View All</span>
                <ArrowRight className="w-3.5 h-3.5" />
              </button>
            </div>

            {showCategoryFilterBar && categories.length > 0 && (
              <div className="flex items-center gap-2 overflow-x-auto pb-3 mb-5 no-scrollbar">
                <button
                  type="button"
                  onClick={() => setSelectedCat("ALL")}
                  style={
                    selectedCat === "ALL"
                      ? {
                          backgroundColor: "var(--theme-primary)",
                          color: "var(--theme-primary-ink, #ffffff)",
                        }
                      : {
                          backgroundColor: "var(--theme-surface-alt, #f8fafc)",
                          borderColor: "var(--theme-border, #e2e8f0)",
                        }
                  }
                  className={`px-3.5 py-1.5 rounded-full text-xs font-semibold border shrink-0 cursor-pointer transition-all ${
                    selectedCat === "ALL" ? "border-transparent shadow-xs" : "hover:opacity-80"
                  }`}
                >
                  All Items
                </button>
                {categories.slice(0, 10).map((cat) => {
                  const cid = String(cat.id || cat._id);
                  const active = selectedCat === cid;
                  return (
                    <button
                      key={cid}
                      type="button"
                      onClick={() => setSelectedCat(cid)}
                      style={
                        active
                          ? {
                              backgroundColor: "var(--theme-primary)",
                              color: "var(--theme-primary-ink, #ffffff)",
                            }
                          : {
                              backgroundColor: "var(--theme-surface-alt, #f8fafc)",
                              borderColor: "var(--theme-border, #e2e8f0)",
                            }
                      }
                      className={`px-3.5 py-1.5 rounded-full text-xs font-semibold border shrink-0 cursor-pointer transition-all ${
                        active ? "border-transparent shadow-xs" : "hover:opacity-80"
                      }`}
                    >
                      {cat.name}
                    </button>
                  );
                })}
              </div>
            )}

            {loading ? (
              <div className={gridClassName}>
                {Array.from({ length: 8 }).map((_, idx) => (
                  <div
                    key={idx}
                    className="h-64 rounded-xl bg-slate-100 animate-pulse border border-slate-200/70"
                  />
                ))}
              </div>
            ) : filteredProducts.length === 0 ? (
              <div className="rounded-xl border border-dashed border-slate-300 py-12 text-center text-sm opacity-65">
                No products match this category yet.
              </div>
            ) : (
              <div className={gridClassName}>
                {filteredProducts.map((product) => (
                  <ProductCardComponent
                    key={product.id || product._id}
                    product={{
                      ...product,
                      id: product.id || product._id,
                    }}
                  />
                ))}
              </div>
            )}
          </section>
        );

      case "footer":
        return <FooterComponent />;

      default:
        return null;
    }
  };

  return (
    <div style={{ backgroundColor: "var(--theme-surface, #ffffff)", fontFamily: "var(--theme-font-body, inherit)" }}>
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

export default ModularThemeHome;
