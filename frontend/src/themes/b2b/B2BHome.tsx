// frontend/src/themes/b2b/B2BHome.tsx
// B2B Wholesale Homepage View: Schema-driven via Canva Studio + Value Props, Category Filters & Price List CSV

import React, { useEffect, useMemo, useState } from "react";
import api from "../../utils/api";
import { B2BProductCard } from "./B2BProductCard";
import BannerCarousel from "../../components/BannerCarousel";
import CouponCarousel from "../../components/CouponCarousel";
import { useStorefrontThemeLayout } from "../../context/ThemeLayoutContext";
import { useHomepageStudioRuntime } from "../../hooks/useHomepageStudioRuntime";
import { calculateDiscountedPrice } from "../../utils/product";
import {
  CustomBannerBlockView,
  StudioSectionWrapper,
  TrustStripBlockView,
} from "../../components/StudioSectionWrapper";
import FreeformSectionView from "../../components/FreeformSectionView";
import type { StudioSectionBlock } from "../../types/homepageStudio";
import { Download, Search } from "lucide-react";

export const B2BHome: React.FC = () => {
  const { FooterComponent } = useStorefrontThemeLayout();
  const { blocks, isPreview, selectedSectionId, notifySelectSection } =
    useHomepageStudioRuntime("b2b-wholesale");

  const [products, setProducts] = useState<any[]>([]);
  const [categories, setCategories] = useState<any[]>([]);
  const [selectedCat, setSelectedCat] = useState<string>("ALL");
  const [query, setQuery] = useState("");
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const fetchCatalog = async () => {
      try {
        setLoading(true);
        const [prodRes, catRes] = await Promise.allSettled([
          api.get("/user/shop/products?limit=24"),
          api.get("/user/shop/categories"),
        ]);
        if (prodRes.status === "fulfilled") {
          const prods = prodRes.value.data?.products ?? prodRes.value.data;
          setProducts(Array.isArray(prods) ? prods : []);
        }
        if (catRes.status === "fulfilled") {
          const cats = catRes.value.data?.categories ?? catRes.value.data;
          setCategories(Array.isArray(cats) ? cats : []);
        }
      } catch (err) {
        console.error("B2BHome load error", err);
      } finally {
        setLoading(false);
      }
    };
    fetchCatalog();
  }, []);

  const filteredProducts = useMemo(() => {
    const q = query.trim().toLowerCase();
    return products.filter((p) => {
      const catId = p.categoryId || p.category?.id || p.category?._id || p.category;
      const matchesCat = selectedCat === "ALL" || String(catId) === String(selectedCat);
      const matchesQuery =
        !q ||
        String(p.name || "").toLowerCase().includes(q) ||
        String(p.sku || p.code || "").toLowerCase().includes(q) ||
        String(p.brand || "").toLowerCase().includes(q);
      return matchesCat && matchesQuery;
    });
  }, [products, selectedCat, query]);

  const handleDownloadPriceList = () => {
    if (filteredProducts.length === 0) return;
    const rows = [
      ["SKU", "Product Name", "Brand", "Retail MRP", "Unit Price (MOQ-49)", "Wholesale 50+ Tier"],
      ...filteredProducts.map((p) => {
        const effective = Math.round(calculateDiscountedPrice(p.price, p.discount ?? 0));
        const bulk = Math.round(effective * 0.88);
        return [
          p.sku || String(p.id || p._id || "").slice(-6).toUpperCase(),
          `"${String(p.name || "").replace(/"/g, '""')}"`,
          `"${String(p.brand || "Wholesale").replace(/"/g, '""')}"`,
          String(Math.round(p.price || 0)),
          String(effective),
          String(bulk),
        ];
      }),
    ];
    const csv = rows.map((r) => r.join(",")).join("\n");
    const blob = new Blob([csv], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = "b2b-wholesale-price-list.csv";
    link.click();
    URL.revokeObjectURL(url);
  };

  const renderSection = (block: StudioSectionBlock) => {
    switch (block.type) {
      case "trust-strip":
        return <TrustStripBlockView block={block} />;

      case "promo-banners":
        return <BannerCarousel />;

      case "coupons":
        return <CouponCarousel />;

      case "custom-banner":
        return <CustomBannerBlockView block={block} />;

      case "freeform-section":
        return <FreeformSectionView block={block} />;

      case "b2b-catalog":
      case "featured":
        return (
          <section className="max-w-7xl mx-auto px-4 pb-8">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 mb-4">
              <div>
                <h2
                  style={{ fontFamily: "var(--theme-font-heading, inherit)" }}
                  className="text-lg sm:text-xl font-black tracking-tight"
                >
                  {block.headerTitle || "Wholesale Product Catalog"}
                </h2>
                <p style={{ color: "var(--theme-body, #64748b)" }} className="text-xs">
                  {block.headerSubtitle || "Factory-direct procurement with MOQ tiers & GST invoicing"}
                </p>
              </div>

              <div className="flex items-center gap-2 flex-wrap">
                <div className="relative">
                  <input
                    type="text"
                    aria-label="Filter wholesale catalog"
                    value={query}
                    onChange={(e) => setQuery(e.target.value)}
                    placeholder="Filter by name or brand..."
                    style={{
                      backgroundColor: "var(--theme-surface, #ffffff)",
                      borderColor: "var(--theme-border, #e2e8f0)",
                      borderRadius: "var(--theme-radius, 8px)",
                    }}
                    className="border pl-8 pr-3 py-1.5 text-xs focus:outline-hidden"
                  />
                  <Search className="w-3.5 h-3.5 opacity-45 absolute left-2.5 top-1/2 -translate-y-1/2" />
                </div>

                <button
                  type="button"
                  onClick={handleDownloadPriceList}
                  disabled={filteredProducts.length === 0}
                  style={{
                    color: "var(--theme-primary)",
                    borderColor: "var(--theme-primary)",
                    borderRadius: "var(--theme-radius, 8px)",
                  }}
                  className="inline-flex items-center gap-1.5 text-xs font-bold border px-3 py-1.5 bg-white hover:bg-[var(--theme-primary)] hover:!text-[var(--theme-primary-ink)] transition-colors disabled:opacity-40 cursor-pointer"
                >
                  <Download className="w-3.5 h-3.5" />
                  <span>Price List (CSV)</span>
                </button>
              </div>
            </div>

            {categories.length > 0 && (
              <div className="flex items-center gap-2 overflow-x-auto no-scrollbar pb-4">
                <button
                  type="button"
                  onClick={() => setSelectedCat("ALL")}
                  style={{
                    backgroundColor:
                      selectedCat === "ALL"
                        ? "var(--theme-primary)"
                        : "var(--theme-surface, #ffffff)",
                    color:
                      selectedCat === "ALL"
                        ? "var(--theme-primary-ink, #ffffff)"
                        : "var(--theme-ink, #0f172a)",
                    borderColor:
                      selectedCat === "ALL"
                        ? "var(--theme-primary)"
                        : "var(--theme-border, #e2e8f0)",
                    borderRadius: "var(--theme-radius, 8px)",
                  }}
                  className="px-3 py-1.5 border text-xs font-bold shrink-0 cursor-pointer transition-colors"
                >
                  All Categories
                </button>
                {categories.map((c) => {
                  const cid = String(c.id || c._id || "");
                  const active = selectedCat === cid;
                  return (
                    <button
                      key={cid}
                      type="button"
                      onClick={() => setSelectedCat(active ? "ALL" : cid)}
                      style={{
                        backgroundColor: active
                          ? "var(--theme-primary)"
                          : "var(--theme-surface, #ffffff)",
                        color: active
                          ? "var(--theme-primary-ink, #ffffff)"
                          : "var(--theme-ink, #0f172a)",
                        borderColor: active
                          ? "var(--theme-primary)"
                          : "var(--theme-border, #e2e8f0)",
                        borderRadius: "var(--theme-radius, 8px)",
                      }}
                      className="px-3 py-1.5 border text-xs font-semibold shrink-0 cursor-pointer transition-colors"
                    >
                      {c.name}
                    </button>
                  );
                })}
              </div>
            )}

            {loading ? (
              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
                {Array.from({ length: 6 }).map((_, i) => (
                  <div key={i} className="h-36 bg-slate-200/70 rounded-xl animate-pulse" />
                ))}
              </div>
            ) : filteredProducts.length === 0 ? (
              <div
                style={{
                  backgroundColor: "var(--theme-surface, #ffffff)",
                  borderColor: "var(--theme-border, #e2e8f0)",
                  borderRadius: "var(--theme-radius, 12px)",
                }}
                className="border p-8 text-center text-sm opacity-75"
              >
                No SKUs matched your filter.
              </div>
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
                {filteredProducts.map((product) => (
                  <B2BProductCard key={product.id || product._id} product={product} />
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
    <div
      style={{
        backgroundColor: "var(--theme-surface-alt, #f8fafc)",
        fontFamily: "var(--theme-font-body, inherit)",
        color: "var(--theme-ink, #0f172a)",
      }}
      className="min-h-screen flex flex-col justify-between"
    >
      <div>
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
    </div>
  );
};

export default B2BHome;
