// frontend/src/dashboard/components/StorefrontPreviewModal.tsx
// Full-viewport embedded storefront preview overlay rendered inside an <iframe>
// with ?preview=1 so isStorefrontPreview() allows admin/super-admin previewing
// without weakening top-level CustomerLayout access redirects.

import React, { useState } from "react";
import { createPortal } from "react-dom";
import { Monitor, Smartphone, RefreshCw, X, Eye } from "lucide-react";
import { useBodyScrollLock } from "../../hooks/useBodyScrollLock";

export interface StorefrontPreviewModalProps {
  open: boolean;
  onClose: () => void;
}

export const StorefrontPreviewModal: React.FC<StorefrontPreviewModalProps> = ({ open, onClose }) => {
  const [viewport, setViewport] = useState<"desktop" | "mobile">("desktop");
  const [reloadNonce, setReloadNonce] = useState(0);

  useBodyScrollLock(open);

  if (!open) return null;

  return createPortal(
    <div
      className="fixed inset-0 z-[100] flex flex-col bg-slate-950/75 backdrop-blur-sm"
      role="dialog"
      aria-modal="true"
      aria-label="Live Storefront Preview"
    >
      {/* Top Preview Toolbar */}
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-800 bg-slate-900 px-4 py-2.5 text-white shrink-0">
        <div className="flex items-center gap-2.5">
          <span className="p-1.5 rounded-lg bg-emerald-500/20 text-emerald-300">
            <Eye className="h-4 w-4" />
          </span>
          <div>
            <p className="text-xs font-bold tracking-wide text-white">Live Storefront Preview</p>
            <p className="text-[11px] text-slate-400">
              Embedded customer view (<code className="text-emerald-300">/?preview=1</code>) with active extensions &amp; theme
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2">
          <div className="inline-flex items-center rounded-lg border border-slate-700 bg-slate-800 p-0.5">
            <button
              type="button"
              onClick={() => setViewport("desktop")}
              className={`inline-flex items-center gap-1.5 rounded-md px-2.5 py-1 text-xs font-medium cursor-pointer transition-colors ${
                viewport === "desktop" ? "bg-slate-700 text-white" : "text-slate-400 hover:text-white"
              }`}
            >
              <Monitor className="h-3.5 w-3.5" />
              Desktop
            </button>
            <button
              type="button"
              onClick={() => setViewport("mobile")}
              className={`inline-flex items-center gap-1.5 rounded-md px-2.5 py-1 text-xs font-medium cursor-pointer transition-colors ${
                viewport === "mobile" ? "bg-slate-700 text-white" : "text-slate-400 hover:text-white"
              }`}
            >
              <Smartphone className="h-3.5 w-3.5" />
              Mobile
            </button>
          </div>

          <button
            type="button"
            onClick={() => setReloadNonce((n) => n + 1)}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-700 bg-slate-800 hover:bg-slate-700 px-2.5 py-1.5 text-xs font-medium text-slate-200 cursor-pointer transition-colors"
            title="Reload storefront preview"
          >
            <RefreshCw className="h-3.5 w-3.5" />
            Reload
          </button>

          <button
            type="button"
            onClick={onClose}
            className="inline-flex items-center gap-1.5 rounded-lg bg-white/10 hover:bg-white/20 px-3 py-1.5 text-xs font-semibold text-white cursor-pointer transition-colors"
          >
            <X className="h-3.5 w-3.5" />
            Close
          </button>
        </div>
      </div>

      {/* Preview Iframe Canvas */}
      <div className="flex-1 overflow-hidden bg-slate-900 p-3 sm:p-5 flex justify-center items-stretch">
        <div
          className={`h-full bg-white rounded-2xl overflow-hidden shadow-2xl border border-slate-700 transition-all duration-200 ${
            viewport === "mobile" ? "w-[390px] max-w-full" : "w-full"
          }`}
        >
          <iframe
            key={reloadNonce}
            src={`/?preview=1&_r=${reloadNonce}`}
            title="Storra Storefront Live Preview"
            className="w-full h-full border-0 bg-white"
          />
        </div>
      </div>
    </div>,
    document.body
  );
};

export default StorefrontPreviewModal;
