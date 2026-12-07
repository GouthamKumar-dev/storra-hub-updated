// frontend/src/themes/grocery/GroceryProductCard.tsx
// Quick-Commerce Card with CSS-token theming & instant '+ ADD' / '- [qty] +' stepper.

import React, { useState } from "react";
import { useNavigate } from "react-router-dom";
import { Plus, Minus, Zap } from "lucide-react";
import { useCart } from "../../context/CartContext";
import { domainUrl } from "../../utils/constant";
import { calculateDiscountedPrice } from "../../utils/product";
import { ProductCardProps } from "../types";

export const GroceryProductCard: React.FC<ProductCardProps> = ({ product }) => {
  const navigate = useNavigate();
  const { cartItems, addToCart, updateQuantity } = useCart();
  const [loading, setLoading] = useState(false);

  if (!product || !product.id) return null;

  const cartItem = cartItems.find((i) => i.productId === product.id);
  const currentQty = cartItem?.quantity || 0;
  const isOutOfStock = product.stock !== undefined && product.stock <= 0;

  const imageUrl = product.image?.startsWith("http")
    ? product.image
    : product.image
    ? `${domainUrl}/${product.image}`
    : "https://placehold.co/400x400?text=Fresh";

  const effectivePrice = calculateDiscountedPrice(product.price, product.discount ?? 0);

  const handleAdd = async (e: React.MouseEvent) => {
    e.stopPropagation();
    if (isOutOfStock) return;
    try {
      setLoading(true);
      await addToCart(product.id, { quantity: 1 });
    } catch {
      // CartContext already surfaces guest auth modal / toast cleanly
    } finally {
      setLoading(false);
    }
  };

  const handleIncrement = async (e: React.MouseEvent) => {
    e.stopPropagation();
    if (cartItem) {
      await updateQuantity(product.id, currentQty + 1, cartItem.variantId);
    }
  };

  const handleDecrement = async (e: React.MouseEvent) => {
    e.stopPropagation();
    if (cartItem) {
      await updateQuantity(product.id, currentQty - 1, cartItem.variantId);
    }
  };

  return (
    <div
      onClick={() => navigate(`/products/${product.id}`)}
      style={{
        backgroundColor: "var(--theme-surface, #ffffff)",
        borderColor: "var(--theme-border, #e2e8f0)",
        borderRadius: "var(--theme-radius, 16px)",
        fontFamily: "var(--theme-font-body, inherit)",
      }}
      className={`group relative border p-2.5 sm:p-3 hover:shadow-md hover:border-[var(--theme-primary)]/40 transition-all cursor-pointer flex flex-col justify-between ${
        isOutOfStock ? "opacity-75" : ""
      }`}
    >
      {/* Product Image & Badges */}
      <div className="relative aspect-square w-full rounded-xl overflow-hidden bg-slate-50 flex items-center justify-center mb-2">
        <img
          src={imageUrl}
          alt={product.name}
          className="object-cover w-full h-full group-hover:scale-105 transition-transform duration-300"
          loading="lazy"
        />

        <div
          style={{
            backgroundColor: "var(--theme-surface, #ffffff)",
            color: "var(--theme-primary)",
          }}
          className="absolute top-1.5 left-1.5 text-[9px] font-bold px-1.5 py-0.5 rounded-md flex items-center gap-0.5 shadow-xs border border-black/5"
        >
          <Zap className="w-2.5 h-2.5 shrink-0" />
          <span>EXPRESS</span>
        </div>

        {product.discount && product.discount > 0 ? (
          <div className="absolute bottom-1.5 left-1.5 bg-rose-600 text-white text-[9px] font-extrabold px-1.5 py-0.5 rounded-md shadow-xs">
            {product.discount}% OFF
          </div>
        ) : null}
      </div>

      {/* Info */}
      <div className="flex-1 min-w-0">
        <h3
          style={{ color: "var(--theme-ink, #0f172a)" }}
          className="text-xs sm:text-sm font-semibold line-clamp-2 leading-snug mb-0.5"
        >
          {product.name}
        </h3>
        <p style={{ color: "var(--theme-body, #64748b)" }} className="text-[11px] font-medium mb-2">
          {product.unit || "1 pack"}
        </p>
      </div>

      {/* Price & Stepper CTA */}
      <div
        style={{ borderColor: "var(--theme-border, #f1f5f9)" }}
        className="flex items-center justify-between gap-1 pt-1.5 border-t"
      >
        <div className="flex flex-col">
          <span
            style={{ color: "var(--theme-ink, #0f172a)" }}
            className="text-xs sm:text-sm font-black"
          >
            ₹{Math.round(effectivePrice).toLocaleString("en-IN")}
          </span>
          {product.discount && product.discount > 0 ? (
            <span className="text-[10px] opacity-55 line-through">
              ₹{Math.round(product.price).toLocaleString("en-IN")}
            </span>
          ) : null}
        </div>

        {currentQty > 0 ? (
          <div
            onClick={(e) => e.stopPropagation()}
            style={{
              backgroundColor: "var(--theme-primary)",
              color: "var(--theme-primary-ink, #ffffff)",
              borderRadius: "var(--theme-radius, 12px)",
            }}
            className="flex items-center shadow-xs overflow-hidden h-7 sm:h-8"
          >
            <button
              type="button"
              onClick={handleDecrement}
              className="px-2 h-full hover:bg-black/15 transition-colors flex items-center justify-center cursor-pointer"
              aria-label="Decrease quantity"
            >
              <Minus className="w-3 h-3" />
            </button>
            <span className="px-2 text-xs font-bold min-w-5 text-center">{currentQty}</span>
            <button
              type="button"
              onClick={handleIncrement}
              className="px-2 h-full hover:bg-black/15 transition-colors flex items-center justify-center cursor-pointer"
              aria-label="Increase quantity"
            >
              <Plus className="w-3 h-3" />
            </button>
          </div>
        ) : (
          <button
            type="button"
            onClick={handleAdd}
            disabled={loading || isOutOfStock}
            style={{
              color: isOutOfStock ? undefined : "var(--theme-primary)",
              borderColor: isOutOfStock ? undefined : "var(--theme-primary)",
              borderRadius: "var(--theme-radius, 12px)",
            }}
            className="px-3 sm:px-3.5 py-1.5 border font-bold text-xs transition-all bg-white hover:bg-[var(--theme-primary)] hover:!text-[var(--theme-primary-ink)] active:scale-95 disabled:opacity-45 cursor-pointer"
          >
            {isOutOfStock ? "Out" : loading ? "..." : "+ ADD"}
          </button>
        )}
      </div>
    </div>
  );
};

export default GroceryProductCard;
