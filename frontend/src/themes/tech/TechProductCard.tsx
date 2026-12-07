// frontend/src/themes/tech/TechProductCard.tsx
// Electronics & Gadgets Card: High-contrast spec badge, savings pill, stock state & fast Cart CTA

import React, { useState } from "react";
import { useNavigate } from "react-router-dom";
import { CheckCircle2, ShoppingCart } from "lucide-react";
import { useCart } from "../../context/CartContext";
import { domainUrl } from "../../utils/constant";
import { calculateDiscountedPrice } from "../../utils/product";
import { ProductCardProps } from "../types";

export const TechProductCard: React.FC<ProductCardProps> = ({ product }) => {
  const navigate = useNavigate();
  const { addToCart } = useCart();
  const [adding, setAdding] = useState(false);

  if (!product || !product.id) return null;

  const effectivePrice = Math.round(calculateDiscountedPrice(product.price, product.discount ?? 0));
  const savings = Math.max(0, Math.round(product.price - effectivePrice));
  const outOfStock = product.stock !== undefined && product.stock <= 0;

  const imageUrl = product.image?.startsWith("http")
    ? product.image
    : product.image
    ? `${domainUrl}/${product.image}`
    : "https://placehold.co/500x500?text=Gadget";

  const handleAdd = async (e: React.MouseEvent) => {
    e.stopPropagation();
    if (adding || outOfStock) return;
    try {
      setAdding(true);
      await addToCart(product.id, { quantity: 1 });
    } catch {
      // handled in CartContext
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
      className="group rounded-xl border p-3.5 hover:border-blue-500/60 hover:shadow-lg transition-all cursor-pointer flex flex-col justify-between"
    >
      <div>
        <div className="flex items-center justify-between gap-2 mb-2">
          <span className="text-[10px] font-mono font-bold uppercase px-2 py-0.5 rounded bg-slate-100 text-slate-700 truncate">
            {product.category?.name || "HARDWARE"}
          </span>
          {(product.discount ?? 0) > 0 && (
            <span className="text-[10px] font-bold px-2 py-0.5 rounded bg-emerald-50 text-emerald-700 border border-emerald-200 shrink-0">
              {product.discount}% OFF
            </span>
          )}
        </div>

        <div className="aspect-[4/3] w-full rounded-lg bg-slate-50 border border-slate-100 overflow-hidden mb-3 flex items-center justify-center p-2">
          <img
            src={imageUrl}
            alt={product.name}
            className="w-full h-full object-contain group-hover:scale-105 transition-transform duration-300"
          />
        </div>

        <h3 className="text-sm font-bold text-slate-900 line-clamp-2 min-h-[2.5rem] leading-snug">
          {product.name}
        </h3>

        <div className="mt-2 flex items-center gap-1.5 text-[11px] font-medium text-emerald-700">
          <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
          <span>{outOfStock ? "Out of stock" : "In stock · Official Warranty"}</span>
        </div>
      </div>

      <div className="mt-3 pt-3 border-t border-slate-100 flex items-center justify-between gap-2">
        <div>
          <p className="text-base font-black text-slate-950">₹{effectivePrice.toLocaleString("en-IN")}</p>
          {savings > 0 && (
            <p className="text-[11px] text-slate-400">
              <span className="line-through">₹{Math.round(product.price).toLocaleString("en-IN")}</span>{" "}
              <span className="text-emerald-600 font-semibold">Save ₹{savings.toLocaleString("en-IN")}</span>
            </p>
          )}
        </div>

        <button
          type="button"
          onClick={handleAdd}
          disabled={adding || outOfStock}
          style={{
            backgroundColor: "var(--theme-primary, #2563eb)",
            color: "var(--theme-primary-ink, #ffffff)",
          }}
          className="px-3 py-2 rounded-lg text-xs font-bold inline-flex items-center gap-1.5 hover:brightness-110 disabled:opacity-45 cursor-pointer"
        >
          <ShoppingCart className="w-3.5 h-3.5" />
          <span>{adding ? "..." : "Add"}</span>
        </button>
      </div>
    </div>
  );
};

export default TechProductCard;
