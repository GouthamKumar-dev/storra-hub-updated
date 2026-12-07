import React from "react";
import { CheckCircleIcon, Squares2X2Icon } from "@heroicons/react/24/outline";

interface CategoriesTabPanelProps {
  draftCategoryShape: "square" | "circle";
  setDraftCategoryShape: React.Dispatch<React.SetStateAction<"square" | "circle">>;
  categoryShape: "square" | "circle";
  savingCategoryShape: boolean;
  handleSaveCategoryShape: (shape: "square" | "circle") => void;
}

export const CategoriesTabPanel: React.FC<CategoriesTabPanelProps> = ({
  draftCategoryShape,
  setDraftCategoryShape,
  categoryShape,
  savingCategoryShape,
  handleSaveCategoryShape,
}) => {
  return (
        <div className="space-y-6 w-full max-w-full overflow-hidden animate-fadeIn">
          <div className="bg-white border border-gray-200/90 rounded-2xl p-6 shadow-xs">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 mb-6 pb-4 border-b border-gray-100">
              <div>
                <div className="flex items-center gap-2">
                  <span className="w-2 h-2 rounded-full bg-indigo-600" />
                  <h3 className="text-sm font-bold text-gray-950 uppercase tracking-wider">
                    Category Display Shape
                  </h3>
                </div>
                <p className="text-xs text-gray-500 mt-1 max-w-xl">
                  Configure the visual shape of your collections across the storefront homepage ("Shop by Category") and the all-categories directory page.
                </p>
              </div>
              <button
                type="button"
                onClick={() => handleSaveCategoryShape(draftCategoryShape)}
                disabled={savingCategoryShape || draftCategoryShape === categoryShape}
                className={`inline-flex items-center gap-2 px-5 py-2.5 rounded-xl text-xs font-bold transition-all ${
                  draftCategoryShape !== categoryShape
                    ? "bg-indigo-600 hover:bg-indigo-700 text-white shadow-md shadow-indigo-100 cursor-pointer"
                    : "bg-gray-100 text-gray-400 cursor-not-allowed"
                }`}
              >
                <CheckCircleIcon className="w-4 h-4" />
                {savingCategoryShape ? "Saving..." : "Save Category Shape"}
              </button>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
              {/* Option 1: Square */}
              <div
                onClick={() => setDraftCategoryShape("square")}
                className={`relative p-5 rounded-2xl border-2 transition-all cursor-pointer ${
                  draftCategoryShape === "square"
                    ? "border-indigo-600 bg-indigo-50/20 shadow-md ring-2 ring-indigo-600/10"
                    : "border-gray-200 hover:border-gray-300 hover:bg-gray-50/50"
                }`}
              >
                <div className="flex items-start justify-between mb-4">
                  <div className="flex items-center gap-3">
                    <div className="w-10 h-10 rounded-xl bg-slate-100 border border-slate-200 flex items-center justify-center text-slate-700">
                      <Squares2X2Icon className="w-5 h-5" />
                    </div>
                    <div>
                      <h4 className="text-sm font-bold text-gray-900">Square (Default)</h4>
                      <span className="text-[11px] text-gray-500 font-medium">1:1 Aspect Ratio · Rounded-2xl</span>
                    </div>
                  </div>
                  {draftCategoryShape === "square" && (
                    <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-indigo-600 text-white uppercase tracking-wider">
                      Active
                    </span>
                  )}
                </div>

                <div className="bg-slate-50 border border-slate-200/70 rounded-xl p-4 flex items-center justify-center gap-6">
                  <div className="flex flex-col items-start gap-1.5">
                    <div className="w-16 h-16 rounded-xl bg-gradient-to-br from-amber-100 to-amber-200 border border-amber-300/60 shadow-xs flex items-center justify-center text-[10px] font-bold text-amber-900">
                      Rings
                    </div>
                    <span className="text-[10px] font-bold uppercase text-gray-700 tracking-wider">Rings</span>
                  </div>
                  <div className="flex flex-col items-start gap-1.5">
                    <div className="w-16 h-16 rounded-xl bg-gradient-to-br from-emerald-100 to-emerald-200 border border-emerald-300/60 shadow-xs flex items-center justify-center text-[10px] font-bold text-emerald-900">
                      Silks
                    </div>
                    <span className="text-[10px] font-bold uppercase text-gray-700 tracking-wider">Sarees</span>
                  </div>
                </div>

                <p className="text-xs text-gray-600 mt-4 leading-relaxed">
                  Clean modern presentation with soft rounded-square tiles (<code>rounded-2xl</code>). Great for detailed catalog photography, editorial layouts, and high-resolution textures.
                </p>
              </div>

              {/* Option 2: Circle */}
              <div
                onClick={() => setDraftCategoryShape("circle")}
                className={`relative p-5 rounded-2xl border-2 transition-all cursor-pointer ${
                  draftCategoryShape === "circle"
                    ? "border-indigo-600 bg-indigo-50/20 shadow-md ring-2 ring-indigo-600/10"
                    : "border-gray-200 hover:border-gray-300 hover:bg-gray-50/50"
                }`}
              >
                <div className="flex items-start justify-between mb-4">
                  <div className="flex items-center gap-3">
                    <div className="w-10 h-10 rounded-full bg-slate-100 border border-slate-200 flex items-center justify-center text-slate-700">
                      <div className="w-5 h-5 rounded-full border-2 border-slate-700" />
                    </div>
                    <div>
                      <h4 className="text-sm font-bold text-gray-900">Circle (Boutique)</h4>
                      <span className="text-[11px] text-gray-500 font-medium">1:1 Aspect Ratio · Rounded-Full</span>
                    </div>
                  </div>
                  {draftCategoryShape === "circle" && (
                    <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-indigo-600 text-white uppercase tracking-wider">
                      Active
                    </span>
                  )}
                </div>

                <div className="bg-slate-50 border border-slate-200/70 rounded-xl p-4 flex items-center justify-center gap-6">
                  <div className="flex flex-col items-center gap-1.5">
                    <div className="w-16 h-16 rounded-full bg-gradient-to-br from-purple-100 to-purple-200 border-2 border-purple-300 shadow-xs flex items-center justify-center text-[10px] font-bold text-purple-900">
                      Chains
                    </div>
                    <span className="text-[10px] font-bold uppercase text-gray-700 tracking-wider">Chains</span>
                  </div>
                  <div className="flex flex-col items-center gap-1.5">
                    <div className="w-16 h-16 rounded-full bg-gradient-to-br from-rose-100 to-rose-200 border-2 border-rose-300 shadow-xs flex items-center justify-center text-[10px] font-bold text-rose-900">
                      Kurtas
                    </div>
                    <span className="text-[10px] font-bold uppercase text-gray-700 tracking-wider">Kurtas</span>
                  </div>
                </div>

                <p className="text-xs text-gray-600 mt-4 leading-relaxed">
                  Distinctive circular avatars (<code>rounded-full</code>) with centered typography. Ideal for mobile shopping, quick discovery, fashion accessories, and beauty stores.
                </p>
              </div>
            </div>
          </div>
        </div>
  );
};
