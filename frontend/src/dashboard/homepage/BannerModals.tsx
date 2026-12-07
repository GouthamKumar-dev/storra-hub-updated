import React from "react";
import { PhotoIcon, TrashIcon } from "@heroicons/react/24/outline";
import {
  BannerType,
  HomeBanner,
  CAROUSEL_TEMPLATE_LABELS,
  DISCOUNT_TEMPLATE_LABELS,
} from "./homepageShared";

interface BannerFormState {
  type: BannerType;
  title: string;
  link: string;
  discount: string;
  description: string;
  sortOrder: string;
  isActive: boolean;
}

interface BannerModalsProps {
  showModal: boolean;
  setShowModal: React.Dispatch<React.SetStateAction<boolean>>;
  editBanner: HomeBanner | null;
  form: BannerFormState;
  setForm: React.Dispatch<React.SetStateAction<BannerFormState>>;
  imagePreview: string | null;
  fileInputRef: React.RefObject<HTMLInputElement | null>;
  handleImageChange: (e: React.ChangeEvent<HTMLInputElement>) => void;
  handleSubmit: (e: React.FormEvent) => void;
  saving: boolean;
  discountTemplate: number;
  carouselTemplate: number;
  bannerToDelete: HomeBanner | null;
  setBannerToDelete: React.Dispatch<React.SetStateAction<HomeBanner | null>>;
  deletingId: string | null;
  handleConfirmDelete: () => void;
}

export const BannerModals: React.FC<BannerModalsProps> = ({
  showModal,
  setShowModal,
  editBanner,
  form,
  setForm,
  imagePreview,
  fileInputRef,
  handleImageChange,
  handleSubmit,
  saving,
  discountTemplate,
  carouselTemplate,
  bannerToDelete,
  setBannerToDelete,
  deletingId,
  handleConfirmDelete,
}) => {
  return (
    <>
      {/* ---¢-¢---¬Â-¢---¬---¢-¢---¬Â-¢---¬ BANNER MODAL ---¢-¢---¬Â-¢---¬---¢-¢---¬Â-¢---¬---¢-¢---¬Â-¢---¬---¢-¢---¬Â-¢---¬---¢-¢---¬Â-¢---¬---¢-¢---¬Â-¢---¬---¢-¢---¬Â-¢---¬---¢-¢---¬Â-¢---¬---¢-¢---¬Â-¢---¬---¢-¢---¬Â-¢---¬---¢-¢---¬Â-¢---¬---¢-¢---¬Â-¢---¬---¢-¢---¬Â-¢---¬---¢-¢---¬Â-¢---¬---¢-¢---¬Â-¢---¬---¢-¢---¬Â-¢---¬---¢-¢---¬Â-¢---¬---¢-¢---¬Â-¢---¬---¢-¢---¬Â-¢---¬---¢-¢---¬Â-¢---¬---¢-¢---¬Â-¢---¬---¢-¢---¬Â-¢---¬---¢-¢---¬Â-¢---¬---¢-¢---¬Â-¢---¬---¢-¢---¬Â-¢---¬---¢-¢---¬Â-¢---¬---¢-¢---¬Â-¢---¬---¢-¢---¬Â-¢---¬---¢-¢---¬Â-¢---¬---¢-¢---¬Â-¢---¬---¢-¢---¬Â-¢---¬---¢-¢---¬Â-¢---¬---¢-¢---¬Â-¢---¬---¢-¢---¬Â-¢---¬---¢-¢---¬Â-¢---¬---¢-¢---¬Â-¢---¬---¢-¢---¬Â-¢---¬---¢-¢---¬Â-¢---¬---¢-¢---¬Â-¢---¬---¢-¢---¬Â-¢---¬---¢-¢---¬Â-¢---¬---¢-¢---¬Â-¢---¬---¢-¢---¬Â-¢---¬---¢-¢---¬Â-¢---¬---¢-¢---¬Â-¢---¬---¢-¢---¬Â-¢---¬---¢-¢---¬Â-¢---¬---¢-¢---¬Â-¢---¬---¢-¢---¬Â-¢---¬---¢-¢---¬Â-¢---¬---¢-¢---¬Â-¢---¬---¢-¢---¬Â-¢---¬---¢-¢---¬Â-¢---¬---¢-¢---¬Â-¢---¬---¢-¢---¬Â-¢---¬ */}
      {showModal && (
        <div className="fixed inset-0 z-[80] flex items-center justify-center bg-black/50 p-4">
          <div className="bg-white rounded-2xl shadow-2xl w-full max-w-lg max-h-[90vh] flex flex-col">
            <div className="flex items-center justify-between px-6 pt-5 pb-4 border-b border-gray-100 shrink-0">
              <h2 className="text-lg font-bold text-gray-900">
                {editBanner ? "Edit" : "Add"}{" "}
                {form.type === "DISCOUNT_PANEL"
                  ? "Discount Panel"
                  : form.type === "CAROUSEL_ITEM"
                    ? "Carousel Item"
                    : "Promo Banner"}
              </h2>
              <button
                onClick={() => setShowModal(false)}
                className="text-gray-400 hover:text-gray-600 text-2xl leading-none"
              >
                &times;
              </button>
            </div>

            <form onSubmit={(e) => { e.preventDefault(); handleSubmit(e); }} className="flex-1 min-h-0 flex flex-col">
              <div className="flex-1 overflow-y-auto px-6 py-5 space-y-4 [scrollbar-width:none] [-ms-overflow-style:none] [&::-webkit-scrollbar]:hidden">
              {/* Image upload */}
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">
                  Image{" "}
                  {editBanner && (
                    <span className="text-gray-400 font-normal">
                      (leave blank to keep current)
                    </span>
                  )}
                </label>

                {form.type === "DISCOUNT_PANEL" && (
                  <div className="mb-2.5 bg-indigo-50/80 border border-indigo-150 rounded-xl p-2.5 text-xs text-indigo-950 flex items-start gap-2.5">
                    <span className="text-base select-none">📐</span>
                    <div className="min-w-0 flex-1">
                      <p className="font-semibold text-indigo-950">
                        Recommended for {DISCOUNT_TEMPLATE_LABELS[String(discountTemplate)]?.name || "Split Grid"}:
                      </p>
                      <p className="text-indigo-900 text-xs mt-0.5">
                        Ratio: <span className="font-bold text-indigo-950">{DISCOUNT_TEMPLATE_LABELS[String(discountTemplate)]?.ratio || "16:9"}</span> &bull; Size: <span className="font-bold text-indigo-950">{DISCOUNT_TEMPLATE_LABELS[String(discountTemplate)]?.sizeHint || "1200 × 675 px (or 1600 × 900 px)"}</span>
                      </p>
                      <p className="text-indigo-600 text-[10px] mt-0.5 italic">
                        All text and graphics should be designed directly into the banner. The storefront displays full, clean banner images starting from the edge.
                      </p>
                    </div>
                  </div>
                )}

                {form.type === "PROMO_BANNER" && (
                  <div className="mb-2.5 bg-indigo-50/80 border border-indigo-150 rounded-xl p-2.5 text-xs text-indigo-950 flex items-start gap-2.5">
                    <span className="text-base select-none">📐 </span>
                    <div className="min-w-0 flex-1">
                      <p className="font-semibold text-indigo-950">
                        Recommended for {CAROUSEL_TEMPLATE_LABELS[String(carouselTemplate)]?.name || "Active Layout"}:
                      </p>
                      <p className="text-indigo-800 text-[11px] mt-0.5">
                        Ratio: <span className="font-bold text-indigo-900">{CAROUSEL_TEMPLATE_LABELS[String(carouselTemplate)]?.ratio}</span> &bull; Size: <span className="font-bold text-indigo-900">{CAROUSEL_TEMPLATE_LABELS[String(carouselTemplate)]?.sizeHint}</span>
                      </p>
                    </div>
                  </div>
                )}
                <div
                  className="relative border-2 border-dashed border-gray-300 rounded-xl flex flex-col items-center justify-center h-48 cursor-pointer hover:border-indigo-400 transition-colors overflow-hidden bg-slate-50"
                  onClick={() => fileInputRef.current?.click()}
                >
                  {imagePreview ? (
                    <img
                      src={imagePreview}
                      alt="Preview"
                      className="absolute inset-0 w-full h-full object-contain p-1.5 rounded-xl"
                    />
                  ) : (
                    <>
                      <PhotoIcon className="w-10 h-10 text-gray-300" />
                      <p className="text-sm font-medium text-gray-600 mt-2">
                        Click to upload image
                      </p>
                      <p className="text-xs text-indigo-600 font-semibold mt-1">
                        {form.type === "DISCOUNT_PANEL"
                          ? `Recommended: ${DISCOUNT_TEMPLATE_LABELS[String(discountTemplate)]?.sizeHint || "1600 × 900 px"} (${DISCOUNT_TEMPLATE_LABELS[String(discountTemplate)]?.ratio || "16:9"})`
                          : form.type === "PROMO_BANNER"
                            ? `Recommended: ${CAROUSEL_TEMPLATE_LABELS[String(carouselTemplate)]?.sizeHint || "1920 × 1080 px"}`
                            : "Recommended: 900 × 1200 px (3:4)"}
                      </p>
                    </>
                  )}
                </div>
                <input
                  ref={fileInputRef}
                  type="file"
                  accept="image/*"
                  className="hidden"
                  onChange={handleImageChange}
                />
              </div>

              {/* Title (Optional) */}
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">
                  Title (Optional)
                </label>
                <input
                  className="w-full border border-gray-300 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-indigo-400"
                  placeholder="Banner title (leave empty if text is designed on image)"
                  value={form.title}
                  onChange={(e) =>
                    setForm((p) => ({ ...p, title: e.target.value }))
                  }
                />
              </div>

              {/* Redirect Link to Product (Optional) */}
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">
                  Product / Redirect Link (Optional)
                </label>
                <input
                  type="text"
                  className="w-full border border-gray-300 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-indigo-400"
                  placeholder="e.g. /products/..., /products, or https://..."
                  value={form.link}
                  onChange={(e) =>
                    setForm((p) => ({ ...p, link: e.target.value }))
                  }
                />
                <p className="text-xs text-gray-400 mt-1">
                  Clicking this banner will redirect customers directly to this product or page.
                </p>
              </div>

              {/* Discount (DISCOUNT_PANEL only) */}
              {form.type === "DISCOUNT_PANEL" && (
                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-1">
                    Discount Label (Optional)
                  </label>
                  <input
                    className="w-full border border-gray-300 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-indigo-400"
                    placeholder="e.g. 20% OFF"
                    value={form.discount}
                    onChange={(e) =>
                      setForm((p) => ({ ...p, discount: e.target.value }))
                    }
                  />
                </div>
              )}

              {/* Description (DISCOUNT_PANEL + PROMO_BANNER) */}
              {(form.type === "DISCOUNT_PANEL" ||
                form.type === "PROMO_BANNER") && (
                  <div>
                    <label className="block text-sm font-medium text-gray-700 mb-1">
                      Description (Optional)
                    </label>
                    <textarea
                      rows={2}
                      className="w-full border border-gray-300 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-indigo-400 resize-none"
                      placeholder="Short description (optional)"
                      value={form.description}
                      onChange={(e) =>
                        setForm((p) => ({ ...p, description: e.target.value }))
                      }
                    />
                  </div>
                )}

              {/* Sort order */}
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">
                  Sort Order
                </label>
                <input
                  type="number"
                  min="0"
                  className="w-full border border-gray-300 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-indigo-400"
                  value={form.sortOrder}
                  onChange={(e) =>
                    setForm((p) => ({ ...p, sortOrder: e.target.value }))
                  }
                />
                <p className="text-xs text-gray-400 mt-0.5">
                  Lower numbers appear first.
                </p>
              </div>

              {/* Active */}
              <label className="flex items-center gap-3 cursor-pointer select-none">
                <input
                  type="checkbox"
                  className="w-4 h-4 rounded accent-indigo-600"
                  checked={form.isActive}
                  onChange={(e) =>
                    setForm((p) => ({ ...p, isActive: e.target.checked }))
                  }
                />
                <span className="text-sm text-gray-700">
                  Show on home page (active)
                </span>
              </label>
              </div>

              {/* Buttons */}
              <div className="flex gap-3 px-6 py-4 border-t border-gray-100 shrink-0">
                <button
                  type="button"
                  onClick={() => setShowModal(false)}
                  className="flex-1 px-4 py-2 border border-gray-300 rounded-lg text-sm font-medium text-gray-700 hover:bg-gray-50"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={saving}
                  className="flex-1 px-4 py-2 bg-indigo-600 text-white rounded-lg text-sm font-semibold hover:bg-indigo-700 disabled:opacity-50"
                >
                  {saving ? "Saving..." : editBanner ? "Update" : "Create"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* -¢------¬-¢------¬ DELETE BANNER CONFIRMATION MODAL -¢------¬-¢------¬ */}
      {bannerToDelete && (
        <div className="fixed inset-0 z-[120] flex items-center justify-center bg-black/50 backdrop-blur-xs p-4 animate-fadeIn">
          <div className="bg-white rounded-2xl shadow-2xl border border-gray-100 max-w-sm w-full overflow-hidden animate-scaleIn">
            <div className="p-6 text-center">
              <div className="w-12 h-12 rounded-2xl bg-rose-50 border border-rose-100 flex items-center justify-center text-rose-600 mx-auto mb-4 shadow-xs">
                <TrashIcon className="w-6 h-6" />
              </div>
              <h3 className="text-lg font-bold text-gray-900">
                Are you sure?
              </h3>
              <p className="text-xs text-gray-500 mt-1.5 leading-relaxed">
                Do you really want to delete this banner? This action cannot be undone.
              </p>
            </div>

            {/* Actions */}
            <div className="flex items-center gap-3 px-6 py-4 bg-gray-50/70 border-t border-gray-100">
              <button
                type="button"
                disabled={deletingId !== null}
                onClick={() => setBannerToDelete(null)}
                className="flex-1 py-2.5 text-xs font-semibold text-gray-700 hover:text-gray-900 bg-white border border-gray-200 rounded-xl hover:bg-gray-50 transition-colors disabled:opacity-50"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={deletingId !== null}
                onClick={handleConfirmDelete}
                className="flex-1 py-2.5 text-xs font-bold text-white bg-rose-600 hover:bg-rose-700 rounded-xl transition-colors shadow-sm shadow-rose-600/20 flex items-center justify-center gap-1.5 disabled:opacity-50"
              >
                {deletingId === bannerToDelete.id ? (
                  <>
                    <div className="w-3.5 h-3.5 border-2 border-white border-t-transparent rounded-full animate-spin" />
                    Deleting...
                  </>
                ) : (
                  <>
                    <TrashIcon className="w-4 h-4" />
                    Delete
                  </>
                )}
              </button>
            </div>
          </div>
        </div>
      )}
    </>
  );
};
