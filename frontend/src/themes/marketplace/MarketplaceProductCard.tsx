// frontend/src/themes/marketplace/MarketplaceProductCard.tsx
// Marketplace Deal Card: Dense 5-column superstore card with discount ribbon & instant Add CTA

import React, { useState } from "react";
import { useNavigate } from "react-router-dom";
import { Plus } from "lucide-react";
import { useCart } from "../../context/CartContext";
import { domainUrl } from "../../utils/constant";
import { calculateDiscountedPrice } from "../../utils/product";
import { ProductCardProps } from "../types";

export const MarketplaceProductCard: React.FC<ProductCardProps> = ({ product }) => {
  const navigate = useNavigate();
  const { addToCart } = useCart();
  const [adding, setAdding] = useState(false);

  if (!product || !product.id) return null;

  const effectivePrice = Math.round(calculateDiscountedPrice(product.price, product.discount ?? 0));
  const outOfStock = product.stock !== undefined && product.stock <= 0;

  const imageUrl = product.image?.startsWith("http")
    ? product.image
    : product.image
    ? `${domainUrl}/${product.image}`
    : "https://placehold.co/400x400?text=Deal";

  const handleAdd = async (e: React.MouseEvent) => {
    e.stopPropagation();
    if (adding || outOfStock) return;
    try {
      setAdding(true);
      await addToCart(product.id, { quantity: 1 });
    } catch {
      // handled cleanly by CartContext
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
      }}
      className="group rounded-xl border p-2.5 hover:shadow-md transition-all cursor-pointer flex flex-col justify-between"
    >
      <div>
        <div className="relative aspect-square rounded-lg bg-slate-50 overflow-hidden mb-2.5 flex items-center justify-center p-2">
          <img
            src={imageUrl}
            alt={product.name}
            className="w-full h-full object-contain group-hover:scale-105 transition-transform duration-300"
          />
          {(product.discount ?? 0) > 0 && (
            <span className="absolute top-1.5 left-1.5 bg-rose-600 text-white text-[10px] font-extrabold px-1.5 py-0.5 rounded">
              -{product.discount}%
            </span>
          )}
        </div>

        <h3 className="text-xs sm:text-sm font-semibold text-slate-900 line-clamp-2 min-h-[2.25rem]">
          {product.name}
        </h3>
      </div>

      <div className="mt-2 pt-2 border-t border-slate-100 flex items-center justify-between gap-2">
        <div>
          <span className="text-sm sm:text-base font-black text-slate-950">
            ₹{effectivePrice.toLocaleString("en-IN")}
          </span>
          {(product.discount ?? 0) > 0 && (
            <span className="ml-1.5 text-[11px] text-slate-400 line-through">
              ₹{Math.round(product.price).toLocaleString("en-IN")}
            </span>
          )}
        </div>

        <button
          type="button"
          onClick={handleAdd}
          disabled={adding || outOfStock}
          style={{
            backgroundColor: "var(--theme-primary, #1e3a8a)",
            color: "var(--theme-primary-ink, #ffffff)",
          }}
          className="px-2.5 py-1.5 rounded-lg text-[11px] font-bold inline-flex items-center gap-1 hover:brightness-110 disabled:opacity-45 cursor-pointer"
        >
          <Plus className="w-3 h-3" />
          <span>{adding ? "..." : outOfStock ? "Out" : "Cart"}</span>
        </button>
      </div>
    </div>
  );
};

export default MarketplaceProductCard;
