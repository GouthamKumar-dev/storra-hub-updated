// frontend/src/themes/artisan/ArtisanProductCard.tsx
// Warm Rounded Organic D2C Product Card

import React, { useState } from "react";
import { useNavigate } from "react-router-dom";
import { ShoppingBag } from "lucide-react";
import { useCart } from "../../context/CartContext";
import { domainUrl } from "../../utils/constant";
import { calculateDiscountedPrice } from "../../utils/product";
import { ProductCardProps } from "../types";

export const ArtisanProductCard: React.FC<ProductCardProps> = ({ product }) => {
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
    : "https://placehold.co/500x500?text=Handmade";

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
        borderColor: "var(--theme-border, #e7e0d5)",
      }}
      className="group rounded-3xl border p-3.5 hover:shadow-md transition-all cursor-pointer flex flex-col justify-between"
    >
      <div>
        <div
          style={{ backgroundColor: "var(--theme-surface-alt, #f6f2eb)" }}
          className="aspect-square rounded-2xl overflow-hidden mb-3 relative"
        >
          <img
            src={imageUrl}
            alt={product.name}
            className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-500"
          />
          {product.category?.name && (
            <span className="absolute top-2.5 left-2.5 bg-white/90 backdrop-blur-xs text-stone-800 text-[10px] font-semibold px-2.5 py-0.5 rounded-full">
              {product.category.name}
            </span>
          )}
        </div>

        <h3
          style={{ fontFamily: "var(--theme-font-heading, 'Lora', serif)" }}
          className="text-sm sm:text-base font-bold text-stone-900 line-clamp-1"
        >
          {product.name}
        </h3>
      </div>

      <div className="mt-3 flex items-center justify-between gap-2">
        <div className="flex items-baseline gap-1.5">
          <span className="text-sm sm:text-base font-bold text-stone-900">
            ₹{effectivePrice.toLocaleString("en-IN")}
          </span>
          {(product.discount ?? 0) > 0 && (
            <span className="text-xs text-stone-400 line-through">
              ₹{Math.round(product.price).toLocaleString("en-IN")}
            </span>
          )}
        </div>

        <button
          type="button"
          onClick={handleAdd}
          disabled={adding || outOfStock}
          style={{
            backgroundColor: "var(--theme-primary, #6b4226)",
            color: "var(--theme-primary-ink, #ffffff)",
          }}
          className="px-3.5 py-1.5 rounded-full text-xs font-semibold inline-flex items-center gap-1.5 hover:brightness-110 disabled:opacity-45 cursor-pointer"
        >
          <ShoppingBag className="w-3.5 h-3.5" />
          <span>{adding ? "Adding..." : outOfStock ? "Sold Out" : "Add"}</span>
        </button>
      </div>
    </div>
  );
};

export default ArtisanProductCard;
