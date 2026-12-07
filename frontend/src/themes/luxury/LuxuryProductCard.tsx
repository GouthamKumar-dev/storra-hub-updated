// frontend/src/themes/luxury/LuxuryProductCard.tsx
// Luxury Atelier Product Card: 3:4 Portrait Lookbook Aspect + Secondary Image Fade + Quick Bag Action

import React, { useState } from "react";
import { useNavigate } from "react-router-dom";
import { Heart, ShoppingBag } from "lucide-react";
import { useWishlist } from "../../context/WishlistContext";
import { useCart } from "../../context/CartContext";
import { domainUrl } from "../../utils/constant";
import { calculateDiscountedPrice } from "../../utils/product";
import { ProductCardProps } from "../types";

export const LuxuryProductCard: React.FC<ProductCardProps> = ({ product }) => {
  const navigate = useNavigate();
  const { isProductInWishlist, toggleWishlist } = useWishlist();
  const { addToCart } = useCart();
  const [adding, setAdding] = useState(false);

  if (!product || !product.id) return null;

  const isSaved = isProductInWishlist(product.id);
  const effectivePrice = Math.round(calculateDiscountedPrice(product.price, product.discount ?? 0));

  const primaryUrl = product.image?.startsWith("http")
    ? product.image
    : product.image
    ? `${domainUrl}/${product.image}`
    : "https://placehold.co/600x800?text=Atelier";

  const secondaryUrl = product.secondaryImage
    ? product.secondaryImage.startsWith("http")
      ? product.secondaryImage
      : `${domainUrl}/${product.secondaryImage}`
    : null;

  const handleBag = async (e: React.MouseEvent) => {
    e.stopPropagation();
    if (adding || (product.stock !== undefined && product.stock <= 0)) return;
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
      className="group cursor-pointer flex flex-col"
    >
      <div
        style={{ backgroundColor: "var(--theme-surface-alt, #f5f3ef)" }}
        className="relative aspect-[3/4] w-full overflow-hidden mb-3"
      >
        <img
          src={primaryUrl}
          alt={product.name}
          className={`w-full h-full object-cover transition-all duration-700 ${
            secondaryUrl ? "group-hover:opacity-0" : "group-hover:scale-105"
          }`}
        />
        {secondaryUrl && (
          <img
            src={secondaryUrl}
            alt={`${product.name} alternate view`}
            className="absolute inset-0 w-full h-full object-cover opacity-0 group-hover:opacity-100 group-hover:scale-105 transition-all duration-700"
          />
        )}

        <button
          type="button"
          onClick={(e) => {
            e.stopPropagation();
            void toggleWishlist(product.id);
          }}
          aria-label="Toggle wishlist"
          className="absolute top-3 right-3 h-8 w-8 rounded-full bg-white/85 backdrop-blur-xs flex items-center justify-center text-slate-900 hover:bg-white shadow-xs cursor-pointer"
        >
          <Heart className={`w-4 h-4 ${isSaved ? "fill-rose-600 text-rose-600" : ""}`} />
        </button>

        <button
          type="button"
          onClick={handleBag}
          disabled={adding || (product.stock !== undefined && product.stock <= 0)}
          style={{
            backgroundColor: "var(--theme-primary, #14110f)",
            color: "var(--theme-primary-ink, #ffffff)",
          }}
          className="absolute bottom-3 left-3 right-3 py-2 text-[11px] font-bold uppercase tracking-[0.18em] flex items-center justify-center gap-1.5 opacity-95 sm:opacity-0 sm:group-hover:opacity-100 transition-opacity disabled:opacity-45 cursor-pointer"
        >
          <ShoppingBag className="w-3.5 h-3.5" />
          <span>{adding ? "Adding..." : product.stock === 0 ? "Sold Out" : "Add to Bag"}</span>
        </button>
      </div>

      <div className="space-y-1 text-center px-1">
        {product.category?.name && (
          <p className="text-[10px] uppercase tracking-[0.2em] opacity-55">
            {product.category.name}
          </p>
        )}
        <h3
          style={{ fontFamily: "var(--theme-font-heading, 'Playfair Display', serif)" }}
          className="text-sm font-medium line-clamp-1"
        >
          {product.name}
        </h3>
        <div className="flex items-center justify-center gap-2 text-xs">
          <span className="font-semibold">₹{effectivePrice.toLocaleString("en-IN")}</span>
          {(product.discount ?? 0) > 0 && (
            <span className="opacity-45 line-through">₹{Math.round(product.price).toLocaleString("en-IN")}</span>
          )}
        </div>
      </div>
    </div>
  );
};

export default LuxuryProductCard;
