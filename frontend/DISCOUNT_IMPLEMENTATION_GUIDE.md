# Implementation Guide: Product Discount Pricing in Admin & Order Management

This guide documents the root cause, architectural rules, and exact code changes required to ensure discounted selling prices are accurately displayed and used across:
1. **Products & Stocks Management** (`AdminProductStockManagement.tsx`)
2. **Place Order on Behalf of Customer** (`AdminOrderPage.tsx`)
3. **Backend API Data Projection** (`order.controller.ts`)
4. **Shared Discount Utility** (`product.ts`)

---

## 1. Problem Statement & Root Cause

### Symptoms
- When a product had a discount (e.g. Base MRP: ₹1,500 with a 5% discount, intended customer price: ₹1,425):
  - In **Products and Stocks**, the product cards and table rows displayed **₹1,500** instead of **₹1,425**, and did not show the strikethrough base price or discount percentage.
  - In **Place Order on Behalf of Customer**, the product search, variant dropdown, cart item list, and order confirmation table displayed **₹1,500** instead of **₹1,425**.

### Root Causes
1. **Backend Projection Omission (`order.controller.ts`)**:
   The backend API endpoint `getProductsForAdminOrder` queries products via Prisma. Its `select` projection included `price: true` but **omitted `discount: true`**. As a result, the admin order UI never received the product discount rate from the server.
2. **Legacy Field Fallback (`AdminProductStockManagement.tsx`)**:
   The component calculated discounts using:
   ```ts
   const displayPrice = p.salePrice || p.price;
   const hasDiscount = p.basePrice && p.basePrice > displayPrice;
   ```
   In the active schema, discounts are stored as a numeric percentage in `p.discount` (e.g. `5` for 5%), while `p.salePrice` and `p.basePrice` were `null` or `undefined`. Because `p.basePrice` was missing, `hasDiscount` evaluated to `false` and the UI always displayed `p.price`.
3. **Missing Pricing Resolution in Admin Cart (`AdminOrderPage.tsx`)**:
   - The `Product` TypeScript interface lacked `discount`.
   - `addToCart` took `p.price` directly as `unitPrice`.
   - `ProductVariantDropdown` rendered `priceOverride ?? basePrice` without applying any variant or product discount percentage.
   - The product list, cart sidebar, and confirmation review table had no discount strikethrough or calculated selling price display.

---

## 2. Pricing Architecture & Precedence Rules

In this e-commerce platform, the pricing rules are:

1. **Base Price**:
   - Non-variant product: `product.price`
   - Variant product: `variant.priceOverride ?? product.price`
2. **Discount Percentage**:
   - Non-variant product: `product.discount ?? 0`
   - Variant product: `variant.discountOverride ?? product.discount ?? 0` (variant-level override takes precedence)
3. **Selling Price Calculation**:
   $$\text{Selling Price} = \text{Base Price} \times \left(1 - \frac{\text{Discount}}{100}\right)$$
   *(with smart rounding to prevent floating-point / 1-paisa artifacts, e.g. ₹119.00 vs ₹118.99)*

---

## 3. Step-by-Step Code Changes

### Step 1: Ensure Backend Returns Discount in Admin Order API

**File:** `backend/src/controllers/order.controller.ts`  
**Endpoint:** `getProductsForAdminOrder`

#### Before:
```ts
const [products, total] = await Promise.all([
  prisma.product.findMany({
    where,
    select: {
      id: true,
      name: true,
      code: true,
      image: true,
      description: true,
      price: true,
      stock: true,
      category: { select: { id: true, name: true } },
    },
    orderBy: { name: "asc" },
    skip,
    take: limit,
  }),
  prisma.product.count({ where }),
]);
```

#### After:
Add `discount: true` to the Prisma `select` projection:
```ts
const [products, total] = await Promise.all([
  prisma.product.findMany({
    where,
    select: {
      id: true,
      name: true,
      code: true,
      image: true,
      description: true,
      price: true,
      discount: true, // <-- ADDED
      stock: true,
      category: { select: { id: true, name: true } },
    },
    orderBy: { name: "asc" },
    skip,
    take: limit,
  }),
  prisma.product.count({ where }),
]);
```

> **Note:**  
> In `order.controller.ts`, the order creation function (`placeAdminOrder` / `placeOrder`) already calculates the final unit price server-side using:
> ```ts
> const itemPrice = (item: any): number => {
>   const base = item.variant?.priceOverride ?? item.product.price;
>   const discount = item.variant?.discountOverride ?? item.product.discount;
>   if (!discount || discount <= 0) return base;
>   const raw = base * (1 - discount / 100);
>   const round = Math.round(raw);
>   const maxRoundingArtifact = Number.isInteger(base) ? Math.max(0.05, base * 0.00006) : 0.02;
>   return Math.abs(raw - round) <= maxRoundingArtifact ? round : Math.round(raw * 100) / 100;
> };
> ```
> Adding `discount: true` ensures the admin UI matches what the backend will bill.

---

### Step 2: Shared Discount Calculation Utility

**File:** `frontend/src/utils/product.ts`

Ensure you have a reliable discount calculation helper:

```ts
export const calculateDiscountDetails = (price: number | string, discount: number | string) => {
  const p = typeof price === "number" ? price : parseFloat(String(price || 0));
  const d = typeof discount === "number" ? discount : parseFloat(String(discount || 0));

  if (!p || isNaN(p) || p <= 0) {
    return { finalPrice: 0, discountAmount: 0, discountPercent: 0 };
  }
  if (!d || isNaN(d) || d <= 0) {
    return { finalPrice: p, discountAmount: 0, discountPercent: 0 };
  }

  const rawDiscountAmount = (p * d) / 100;
  const rawFinalPrice = p - rawDiscountAmount;

  // Snapping eliminates ugly .99 / .01 floating-point drift while preserving genuine paise
  const roundFinal = Math.round(rawFinalPrice);
  const maxRoundingArtifact = Number.isInteger(p) ? Math.max(0.05, p * 0.00006) : 0.02;

  let finalPrice: number;
  let discountAmount: number;

  if (Math.abs(rawFinalPrice - roundFinal) <= maxRoundingArtifact) {
    finalPrice = roundFinal;
    discountAmount = Number.isInteger(p) ? Math.round(p - finalPrice) : Math.round((p - finalPrice) * 100) / 100;
  } else {
    finalPrice = Math.round(rawFinalPrice * 100) / 100;
    discountAmount = Math.round((p - finalPrice) * 100) / 100;
  }

  return { finalPrice, discountAmount, discountPercent: d };
};

export const calculateDiscountedPrice = (price: number | string, discount: number | string): number => {
  return calculateDiscountDetails(price, discount).finalPrice;
};
```

---

### Step 3: Update Products & Stocks Page

**File:** `frontend/src/dashboard/AdminProductStockManagement.tsx`

#### 3.1. Add `discountOverride` to `ProductVariant` Interface
```ts
interface ProductVariant {
  id: string;
  options: Record<string, string>;
  sku?: string;
  priceOverride?: number;
  discountOverride?: number | null; // <-- ADDED
  stock: number;
  isActive: boolean;
  images?: string[];
  image?: string;
}
```

#### 3.2. Add Unified `getProductPricing` Helper Function
Define this above `AdminProductStockManagement`:
```ts
const getProductPricing = (p: ProductItem) => {
  const rawPrice = Number(p.price || 0);
  const discountVal = Number(p.discount || 0);

  // 1. Primary rule: Product has a numeric discount % (e.g. 5 for 5%)
  if (discountVal > 0) {
    const sellingPrice = calculateDiscountedPrice(rawPrice, discountVal);
    const minPrice = p.priceRange ? calculateDiscountedPrice(p.priceRange.min, discountVal) : sellingPrice;
    const maxPrice = p.priceRange ? calculateDiscountedPrice(p.priceRange.max, discountVal) : sellingPrice;
    return {
      hasDiscount: true,
      sellingPrice,
      basePrice: rawPrice,
      discountPercent: discountVal,
      displayPrice: sellingPrice,
      priceRange: p.priceRange ? { min: minPrice, max: maxPrice } : null,
      basePriceRange: p.priceRange,
    };
  }

  // 2. Legacy fallback: salePrice is present and lower than price
  if (p.salePrice != null && Number(p.salePrice) < rawPrice) {
    const sPrice = Number(p.salePrice);
    const discountPercent = rawPrice > 0 ? Math.round(((rawPrice - sPrice) / rawPrice) * 100) : 0;
    return {
      hasDiscount: true,
      sellingPrice: sPrice,
      basePrice: rawPrice,
      discountPercent,
      displayPrice: sPrice,
      priceRange: p.priceRange,
      basePriceRange: null,
    };
  }

  // 3. Legacy fallback: basePrice is present and higher than price
  if (p.basePrice != null && Number(p.basePrice) > rawPrice) {
    const bPrice = Number(p.basePrice);
    const discountPercent = bPrice > 0 ? Math.round(((bPrice - rawPrice) / bPrice) * 100) : 0;
    return {
      hasDiscount: true,
      sellingPrice: rawPrice,
      basePrice: bPrice,
      discountPercent,
      displayPrice: rawPrice,
      priceRange: p.priceRange,
      basePriceRange: null,
    };
  }

  // 4. No discount
  return {
    hasDiscount: false,
    sellingPrice: rawPrice,
    basePrice: rawPrice,
    discountPercent: 0,
    displayPrice: rawPrice,
    priceRange: p.priceRange,
    basePriceRange: null,
  };
};
```

#### 3.3. Update Card Grid View
Inside the card iteration (`sortedProducts.map((p) => { ... })`):

**Replace:**
```tsx
const displayPrice = p.salePrice || p.price;
const hasDiscount = p.basePrice && p.basePrice > displayPrice;
const discountPercent = hasDiscount
  ? Math.round(((p.basePrice! - displayPrice) / p.basePrice!) * 100)
  : 0;
```
**With:**
```tsx
const pricing = getProductPricing(p);
```

**Replace the card price rendering:**
```tsx
<div className="font-extrabold text-slate-900 text-sm sm:text-base">
  {p.priceRange ? (
    <span>₹{p.priceRange.min} – ₹{p.priceRange.max}</span>
  ) : (
    <span>₹{displayPrice}</span>
  )}
</div>
{hasDiscount && (
  <div className="flex items-center justify-end gap-1 text-[10px]">
    <span className="line-through text-slate-400">₹{p.basePrice}</span>
    <span className="font-semibold text-emerald-600">({discountPercent}% OFF)</span>
  </div>
)}
```
**With:**
```tsx
<div className="font-extrabold text-slate-900 text-sm sm:text-base">
  {pricing.priceRange ? (
    <span>₹{pricing.priceRange.min.toLocaleString("en-IN")} – ₹{pricing.priceRange.max.toLocaleString("en-IN")}</span>
  ) : (
    <span>₹{pricing.sellingPrice.toLocaleString("en-IN")}</span>
  )}
</div>
{pricing.hasDiscount && (
  <div className="flex items-center justify-end gap-1 text-[10px]">
    <span className="line-through text-slate-400">
      {pricing.basePriceRange
        ? `₹${pricing.basePriceRange.min.toLocaleString("en-IN")} – ₹${pricing.basePriceRange.max.toLocaleString("en-IN")}`
        : `₹${pricing.basePrice.toLocaleString("en-IN")}`}
    </span>
    <span className="font-semibold text-emerald-600">({pricing.discountPercent}% OFF)</span>
  </div>
)}
```

#### 3.4. Update Table View
Inside table rows:
```tsx
{/* Pricing column */}
<td className="py-3.5 px-4 whitespace-nowrap">
  <div className="font-bold text-slate-900">
    {pricing.priceRange ? (
      <span>
        ₹{pricing.priceRange.min.toLocaleString("en-IN")} – ₹{pricing.priceRange.max.toLocaleString("en-IN")}
      </span>
    ) : (
      <span>₹{pricing.sellingPrice.toLocaleString("en-IN")}</span>
    )}
  </div>
  {pricing.hasDiscount && (
    <div className="flex items-center gap-1.5 text-xs">
      <span className="line-through text-slate-400">
        {pricing.basePriceRange
          ? `₹${pricing.basePriceRange.min.toLocaleString("en-IN")} – ₹${pricing.basePriceRange.max.toLocaleString("en-IN")}`
          : `₹${pricing.basePrice.toLocaleString("en-IN")}`}
      </span>
      <span className="font-semibold text-emerald-600">({pricing.discountPercent}% OFF)</span>
    </div>
  )}
</td>

{/* Stock and Est. Value column */}
<td className="py-3.5 px-4 whitespace-nowrap">
  <div className="flex flex-col items-start gap-1">
    {renderStockBadge(p.stock)}
    <span className="text-[11px] text-slate-400">
      Est. Value: ₹{((p.stock ?? 0) * pricing.sellingPrice).toLocaleString("en-IN")}
    </span>
  </div>
</td>
```

#### 3.5. Update Details Drawer Variant Rows
Inside the drawer's variant mapping:
```tsx
const vBasePrice = Number(v.priceOverride || detailData.product.price || 0);
const vDiscount = Number(v.discountOverride ?? detailData.product.discount ?? 0);
const vSellingPrice = vDiscount > 0 ? calculateDiscountedPrice(vBasePrice, vDiscount) : vBasePrice;

return (
  <tr key={v.id} className="hover:bg-slate-50/60">
    <td className="p-3 font-semibold text-slate-800">{optString || "Default"}</td>
    <td className="p-3 font-mono text-slate-500">{v.sku || "—"}</td>
    <td className="p-3 font-medium text-slate-700">
      <div className="font-semibold text-slate-900">
        ₹{vSellingPrice.toLocaleString("en-IN")}
        {vDiscount > 0 && (
          <span className="ml-1 text-[10px] font-bold text-emerald-600">({vDiscount}% OFF)</span>
        )}
      </div>
      {vDiscount > 0 && (
        <div className="text-[10px] text-slate-400 line-through">
          ₹{vBasePrice.toLocaleString("en-IN")}
        </div>
      )}
    </td>
    ...
  </tr>
);
```

---

### Step 4: Update Place Order on Behalf of Customer

**File:** `frontend/src/dashboard/AdminOrderPage.tsx`

#### 4.1. Update Interfaces
```ts
interface Product {
  id: string;
  name: string;
  code?: string;
  image?: string;
  description?: string;
  price: number;
  discount?: number;          // <-- ADDED
  salePrice?: number | null;  // <-- ADDED
  basePrice?: number | null;  // <-- ADDED
  stock: number;
  category?: { id: string; name: string };
  variants?: ProductVariant[];
}

interface CartItem {
  product: Product;
  variantId: string | null;
  variantOptions: Record<string, string> | null;
  unitPrice: number;
  basePrice?: number;         // <-- ADDED (Original undiscounted price)
  discountPercent?: number;   // <-- ADDED (Discount percentage snapshot)
  maxStock: number;
  quantity: number;
}
```

#### 4.2. Add `getEffectiveProductPrice` Helper
```ts
const getEffectiveProductPrice = (product: Product, variant?: ProductVariant | null) => {
  const basePrice = Number(variant?.priceOverride ?? product.price ?? 0);
  const discount = Number(variant?.discountOverride ?? product.discount ?? 0);
  const hasDiscount = discount > 0;
  const sellingPrice = hasDiscount ? calculateDiscountedPrice(basePrice, discount) : basePrice;

  return {
    basePrice,
    sellingPrice,
    discountPercent: discount,
    hasDiscount,
  };
};
```

#### 4.3. Update `ProductVariantDropdown`
Accept `productDiscount?: number`:
```tsx
interface ProductVariantDropdownProps {
  variants: ProductVariant[];
  basePrice: number;
  productDiscount?: number; // <-- ADDED
  selectedVariantId: string;
  onSelect: (variantId: string) => void;
}
```
Compute selected and listed variant selling prices:
```tsx
function ProductVariantDropdown({
  variants,
  basePrice,
  productDiscount,
  selectedVariantId,
  onSelect,
}: ProductVariantDropdownProps) {
  ...
  const selectedVariant = variants.find(v => v.id === selectedVariantId);
  const selectedBase = Number(selectedVariant?.priceOverride ?? basePrice);
  const selectedDisc = Number(selectedVariant?.discountOverride ?? productDiscount ?? 0);
  const selectedSelling = selectedDisc > 0 ? calculateDiscountedPrice(selectedBase, selectedDisc) : selectedBase;

  // In the selected trigger button:
  <div className="flex items-center gap-1.5 shrink-0">
    <span className="text-indigo-600 font-bold">
      ₹{selectedSelling.toLocaleString("en-IN")}
    </span>
    {selectedDisc > 0 && (
      <span className="line-through text-gray-400 text-[10px]">
        ₹{selectedBase.toLocaleString("en-IN")}
      </span>
    )}
  </div>

  // In the dropdown menu item iteration:
  {variants.map(v => {
    const isSelected = v.id === selectedVariantId;
    const isOutOfStock = v.stock <= 0;
    const vBase = Number(v.priceOverride ?? basePrice);
    const vDisc = Number(v.discountOverride ?? productDiscount ?? 0);
    const vSelling = vDisc > 0 ? calculateDiscountedPrice(vBase, vDisc) : vBase;

    return (
      <button key={v.id} type="button" onClick={() => onSelect(v.id)} ...>
        ...
        <div className="flex items-center gap-1.5 shrink-0">
          <span className={`font-bold ${isSelected ? "text-indigo-700" : "text-gray-700"}`}>
            ₹{vSelling.toLocaleString("en-IN")}
          </span>
          {vDisc > 0 && (
            <span className="line-through text-gray-400 text-[10px]">
              ₹{vBase.toLocaleString("en-IN")}
            </span>
          )}
        </div>
      </button>
    );
  })}
}
```

#### 4.4. Update `addToCart` Function
Ensure the cart line stores the discounted `unitPrice` and snapshots `basePrice` and `discountPercent`:
```ts
const addToCart = (product: Product, variantId?: string | null) => {
  const variant = variantId ? product.variants?.find(v => v.id === variantId) ?? null : null;
  const maxStock = variant ? variant.stock : product.stock;
  if (maxStock <= 0) return;

  const { sellingPrice, basePrice, discountPercent } = getEffectiveProductPrice(product, variant);
  const unitPrice = sellingPrice;

  setCart(prev => {
    const existing = prev.find(item => item.product.id === product.id && item.variantId === (variant?.id ?? null));
    if (existing) {
      if (existing.quantity >= maxStock) return prev;
      return prev.map(item =>
        item === existing
          ? { ...item, quantity: item.quantity + 1, unitPrice, basePrice, discountPercent, maxStock }
          : item
      );
    }
    return [
      ...prev,
      {
        product,
        variantId: variant?.id ?? null,
        variantOptions: variant?.options ?? null,
        unitPrice,
        basePrice,
        discountPercent,
        maxStock,
        quantity: 1
      },
    ];
  });
};
```

#### 4.5. Update Step 1 (Product List View)
In the product list rendering:
```tsx
{hasVariants ? (
  <div className="mt-1" onClick={e => e.stopPropagation()}>
    <ProductVariantDropdown
      variants={p.variants!}
      basePrice={p.price}
      productDiscount={p.discount} // <-- Pass discount here
      selectedVariantId={selectedVid}
      onSelect={vid => {
        setSelectedVariantByProduct(prev => ({ ...prev, [p.id]: vid }));
        const existing = findCartLine(p.id, vid);
        if (!existing) {
          addToCart(p, vid);
        }
      }}
    />
  </div>
) : (() => {
  const pricing = getEffectiveProductPrice(p);
  return (
    <p className="text-xs text-gray-500 mt-1 flex items-center gap-1.5 flex-wrap">
      <span className="font-semibold text-gray-900">₹{pricing.sellingPrice.toLocaleString("en-IN")}</span>
      {pricing.basePrice > pricing.sellingPrice && (
        <>
          <span className="line-through text-gray-400">₹{pricing.basePrice.toLocaleString("en-IN")}</span>
          <span className="text-emerald-600 font-medium">({pricing.discountPercent}% OFF)</span>
        </>
      )}
      <span>· Stock: {p.stock}</span>
      {p.stock <= 0 && <span className="text-rose-600 font-semibold ml-1.5">(Out of stock)</span>}
    </p>
  );
})()}
```

#### 4.6. Update Cart Sidebar Summary
```tsx
<p className="text-xs text-gray-500 flex items-center gap-1 flex-wrap">
  <span>₹{item.unitPrice.toLocaleString("en-IN")}</span>
  {item.basePrice && item.basePrice > item.unitPrice && (
    <span className="line-through text-gray-400 text-[11px]">
      ₹{item.basePrice.toLocaleString("en-IN")}
    </span>
  )}
  <span>× {item.quantity}</span>
</p>
```

#### 4.7. Update Step 5 (Order Confirmation Table)
```tsx
<td className="py-2 text-right font-semibold text-gray-800">
  <div>₹{(item.unitPrice * item.quantity).toLocaleString("en-IN")}</div>
  {item.basePrice && item.basePrice > item.unitPrice && (
    <div className="text-xs font-normal line-through text-gray-400">
      ₹{(item.basePrice * item.quantity).toLocaleString("en-IN")}
    </div>
  )}
</td>
```

---

## 4. Verification Checklist

When replicating these changes in another repository, test the following:

- [ ] **Database & Query**: Check that your backend returns `discount` in the API response (inspect the Network tab for `/api/admin/orders/products` or equivalent).
- [ ] **Standard Products**: Verify that a product with base price ₹1,500 and 5% discount displays `₹1,425` with strikethrough `₹1,500 (5% OFF)`.
- [ ] **Variant Products**: Verify that variant dropdown options and triggers reflect either the product discount or the variant-specific `discountOverride`.
- [ ] **Cart Subtotal**: Verify that adding an item to the cart calculates the subtotal as `sellingPrice × quantity`, not `basePrice × quantity`.
- [ ] **Order Placement**: Complete an order and verify that the backend invoice / stored `OrderItem.price` matches the discounted selling price displayed in the UI.
- [ ] **TypeScript Check**: Run `npx tsc --noEmit` on both frontend and backend to confirm zero type discrepancies.
