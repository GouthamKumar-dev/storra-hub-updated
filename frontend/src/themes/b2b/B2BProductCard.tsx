// frontend/src/themes/b2b/B2BProductCard.tsx
// B2B Wholesale Product Card: CSS-token themed SKU, MOQ, Volume Price Tiers, Stock & Bulk CTA.

import React, { useState } from "react";
import { useNavigate } from "react-router-dom";
import { PackageCheck, FileText } from "lucide-react";
import { useCart } from "../../context/CartContext";
import { domainUrl } from "../../utils/constant";
import { calculateDiscountedPrice } from "../../utils/product";
import { ProductCardProps } from "../types";

export const B2BProductCard: React.FC<ProductCardProps> = ({ product }) => {
  const navigate = useNavigate();
  const { addToCart } = useCart();
  const [adding, setAdding] = useState(false);

  if (!product || !product.id) return null;

  const moq = product.moq || 10;
  const isOutOfStock = product.stock !== undefined && product.stock <= 0;
  const imageUrl = product.image?.startsWith("http")
    ? product.image
    : product.image
    ? `${domainUrl}/${product.image}`
    : "https://placehold.co/400x400?text=B2B+Item";

  const tier1Price = Math.round(calculateDiscountedPrice(product.price, product.discount ?? 0));
  const tier2Price = Math.round(tier1Price * 0.88); // 12% bulk volume break for 50+

  const handleAddMOQ = async (e: React.MouseEvent) => {
    e.stopPropagation();
    if (isOutOfStock || adding) return;
    try {
      setAdding(true);
      await addToCart(product.id, { quantity: moq });
    } catch {
      // CartContext already surfaces guest auth modal / toast cleanly
    } finally {
      setAdding(false);
    }
  };

  return (
    <div
      onClick={() => navigate(`/products/${product.id}`)}
      style={{
        backgroundColor: "var(--theme-surface, #ffffff)",
        borderColor: "var(--theme-border, #e2e8f0)",
        borderRadius: "var(--theme-radius, 12px)",
        fontFamily: "var(--theme-font-body, inherit)",
      }}
      className={`border p-3.5 hover:border-[var(--theme-primary)]/50 hover:shadow-md transition-all cursor-pointer flex flex-col justify-between ${
        isOutOfStock ? "opacity-75" : ""
      }`}
    >
      <div className="flex gap-3.5">
        <div className="w-20 h-20 sm:w-24 sm:h-24 shrink-0 rounded-lg bg-slate-50 border border-slate-100 overflow-hidden flex items-center justify-center">
          <img src={imageUrl} alt={product.name} className="object-cover w-full h-full" />
        </div>

        <div className="flex-1 min-w-0">
          <div className="flex items-center flex-wrap gap-1.5 mb-1">
            <span className="text-[10px] font-mono font-bold bg-slate-100 text-slate-700 px-1.5 py-0.5 rounded">
              SKU: {product.sku || product.id.slice(-6).toUpperCase()}
            </span>
            <span
              style={{
                backgroundColor: "var(--theme-surface-alt, #f1f5f9)",
                color: "var(--theme-primary)",
              }}
              className="text-[10px] font-bold px-1.5 py-0.5 rounded"
            >
              MOQ: {moq} pcs
            </span>
            {isOutOfStock && (
              <span className="text-[10px] font-bold bg-rose-50 text-rose-700 px-1.5 py-0.5 rounded">
                Out of Stock
              </span>
            )}
          </div>

          <h3
            style={{
              color: "var(--theme-ink, #0f172a)",
              fontFamily: "var(--theme-font-heading, inherit)",
            }}
            className="text-xs sm:text-sm font-bold line-clamp-1 mb-1.5"
          >
            {product.name}
          </h3>

          <div
            style={{
              backgroundColor: "var(--theme-surface-alt, #f8fafc)",
              borderColor: "var(--theme-border, #e2e8f0)",
            }}
            className="text-[11px] p-2 rounded-md border mb-2 space-y-0.5"
          >
            <div className="flex justify-between">
              <span style={{ color: "var(--theme-body, #475569)" }}>{moq}–49 units:</span>
              <strong style={{ color: "var(--theme-ink, #0f172a)" }}>
                ₹{tier1Price.toLocaleString("en-IN")}/pc
              </strong>
            </div>
            <div className="flex justify-between" style={{ color: "var(--theme-primary)" }}>
              <span>50+ units (Wholesale):</span>
              <strong>₹{tier2Price.toLocaleString("en-IN")}/pc</strong>
            </div>
          </div>
        </div>
      </div>

      <div
        style={{ borderColor: "var(--theme-border, #f1f5f9)" }}
        className="mt-2 pt-2 border-t flex items-center justify-between gap-2"
      >
        <button
          type="button"
          onClick={(e) => {
            e.stopPropagation();
            navigate(`/contact?rfq=${product.id}`);
          }}
          style={{ color: "var(--theme-body, #475569)" }}
          className="text-[11px] font-semibold hover:text-[var(--theme-ink)] flex items-center gap-1 cursor-pointer"
        >
          <FileText className="w-3.5 h-3.5" />
          <span>Inquire RFQ</span>
        </button>

        <button
          type="button"
          onClick={handleAddMOQ}
          disabled={adding || isOutOfStock}
          style={{
            backgroundColor: "var(--theme-primary)",
            color: "var(--theme-primary-ink, #ffffff)",
            borderRadius: "var(--theme-radius, 8px)",
          }}
          className="text-xs font-semibold px-3 py-1.5 flex items-center gap-1.5 hover:brightness-110 transition-all disabled:opacity-45 cursor-pointer"
        >
          <PackageCheck className="w-3.5 h-3.5" />
          <span>{isOutOfStock ? "Unavailable" : adding ? "Adding..." : `Add MOQ (${moq})`}</span>
        </button>
      </div>
    </div>
  );
};

export default B2BProductCard;
