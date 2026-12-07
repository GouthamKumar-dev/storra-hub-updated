import React from "react";
import { THEMES } from "../../utils/themes";

interface ThemeTabPanelProps {
  draftLayoutId: string;
  setDraftLayoutId: React.Dispatch<React.SetStateAction<string>>;
  draftThemeId: string;
  setDraftThemeId: React.Dispatch<React.SetStateAction<string>>;
  themeId: string;
  draftButtonBg: string;
  setDraftButtonBg: React.Dispatch<React.SetStateAction<string>>;
  draftButtonText: string;
  setDraftButtonText: React.Dispatch<React.SetStateAction<string>>;
  customButtonBg: string;
  customButtonText: string;
  savingTheme: boolean;
  saveTheme: () => void;
}

export const ThemeTabPanel: React.FC<ThemeTabPanelProps> = ({
  draftThemeId,
  setDraftThemeId,
  themeId,
  draftButtonBg,
  setDraftButtonBg,
  draftButtonText,
  setDraftButtonText,
  customButtonBg,
  customButtonText,
  savingTheme,
  saveTheme,
}) => {
  return (
        <div className="animate-fadeIn">
          <div className="bg-white border border-gray-200 shadow-sm rounded-xl p-5 space-y-5">
            <div>
              <h3 className="font-bold text-gray-900 text-sm">Color & Typography Theme</h3>
              <p className="text-xs text-gray-400 mt-1">
                Pick a visual color scheme — applies consistently across all layouts from header through checkout.
              </p>
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5">
              {THEMES.map((theme) => {
                const isDraft = draftThemeId === theme.id;
                const isLive = themeId === theme.id;
                return (
                  <button
                    key={theme.id}
                    type="button"
                    onClick={() => setDraftThemeId(theme.id)}
                    className={`text-left rounded-xl border-2 p-3 transition-all cursor-pointer ${
                      isDraft
                        ? "border-indigo-600 ring-2 ring-indigo-100"
                        : "border-gray-200 hover:border-gray-300"
                    }`}
                  >
                    <div className="flex gap-1.5 mb-2">
                      <span
                        className="h-6 w-6 rounded-full border border-black/10 shrink-0"
                        style={{ background: theme.primary }}
                      />
                      <span
                        className="h-6 w-6 rounded-full border border-black/10 shrink-0"
                        style={{ background: theme.accent }}
                      />
                      <span
                        className="h-6 w-6 rounded-full border border-black/10 shrink-0"
                        style={{ background: theme.surfaceAlt }}
                      />
                    </div>
                    <p className="text-xs font-bold text-gray-900 leading-tight">{theme.name}</p>
                    <p className="text-[11px] text-gray-400 leading-tight mt-0.5">{theme.vibe}</p>
                    {isLive && (
                      <span className="mt-1.5 inline-flex items-center gap-1 text-[10px] font-bold uppercase tracking-wide text-emerald-600">
                        <span className="w-1.5 h-1.5 rounded-full bg-emerald-500" />
                        Live
                      </span>
                    )}
                  </button>
                );
              })}
            </div>

            {/* Button & CTA Color Override Section */}
            {(() => {
              const currentTheme = THEMES.find((t) => t.id === draftThemeId) || THEMES[0];
              const effectiveButtonBg = draftButtonBg || currentTheme.primary;
              const effectiveButtonText = draftButtonText || currentTheme.primaryInk;

              return (
                <div className="pt-5 border-t border-gray-100 space-y-4">
                  <div className="flex items-center justify-between flex-wrap gap-2">
                    <div>
                      <h4 className="font-bold text-gray-900 text-xs sm:text-sm flex items-center gap-2">
                        <span>Button & CTA Colors</span>
                        {draftButtonBg ? (
                          <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-emerald-50 text-emerald-700 border border-emerald-200">
                            Custom Color Active
                          </span>
                        ) : (
                          <span className="text-[10px] font-semibold px-2 py-0.5 rounded-full bg-gray-100 text-gray-600">
                            Following Storefront Theme
                          </span>
                        )}
                      </h4>
                      <p className="text-[11px] text-gray-400 mt-0.5 leading-relaxed">
                        Customize Call-To-Action buttons across the storefront (Add to Cart, Buy Now, Checkout). If cleared, buttons smoothly draw back to the active theme color.
                      </p>
                    </div>
                    {draftButtonBg && (
                      <button
                        type="button"
                        onClick={() => {
                          setDraftButtonBg("");
                          setDraftButtonText("");
                        }}
                        className="text-xs font-semibold text-rose-600 hover:text-rose-700 hover:underline cursor-pointer flex items-center gap-1"
                      >
                        Reset to Theme Default
                      </button>
                    )}
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    {/* Button Background Color */}
                    <div className="p-3.5 bg-gray-50/80 rounded-xl border border-gray-200/80 space-y-2.5">
                      <div className="flex items-center justify-between">
                        <label className="text-xs font-bold text-gray-700">Button Background</label>
                        <span className="text-[11px] font-mono text-gray-500">
                          {draftButtonBg || `${currentTheme.primary} (Theme)`}
                        </span>
                      </div>
                      <div className="flex items-center gap-2">
                        <input
                          type="color"
                          value={draftButtonBg || currentTheme.primary}
                          onChange={(e) => setDraftButtonBg(e.target.value)}
                          className="w-10 h-10 p-0.5 border border-gray-300 rounded-lg cursor-pointer bg-white"
                          title="Pick button background color"
                        />
                        <input
                          type="text"
                          value={draftButtonBg}
                          placeholder={currentTheme.primary}
                          onChange={(e) => {
                            const val = e.target.value.trim();
                            setDraftButtonBg(val);
                          }}
                          maxLength={7}
                          className="flex-1 min-w-0 h-10 px-3 border border-gray-300 rounded-lg text-xs font-mono uppercase bg-white outline-none focus:border-indigo-600 focus:ring-1 focus:ring-indigo-600"
                        />
                      </div>
                      {/* Presets */}
                      <div className="flex items-center gap-1.5 flex-wrap pt-1">
                        <span className="text-[10px] text-gray-400 font-semibold mr-1">Presets:</span>
                        {[
                          { name: "Forest", hex: "#0c6b5e" },
                          { name: "Emerald", hex: "#0b5d45" },
                          { name: "Minimal", hex: "#14110f" },
                          { name: "Navy", hex: "#1e3a8a" },
                          { name: "Crimson", hex: "#d62828" },
                          { name: "Gold", hex: "#c9a227" },
                          { name: "Rose", hex: "#a6425b" },
                          { name: "Terra", hex: "#6b4226" },
                        ].map((p) => (
                          <button
                            key={p.hex}
                            type="button"
                            onClick={() => setDraftButtonBg(p.hex)}
                            title={p.name}
                            className={`w-5 h-5 rounded-full border border-black/15 transition-transform hover:scale-110 cursor-pointer ${
                              draftButtonBg.toLowerCase() === p.hex.toLowerCase() ? "ring-2 ring-indigo-600 ring-offset-1 scale-110" : ""
                            }`}
                            style={{ backgroundColor: p.hex }}
                          />
                        ))}
                      </div>
                    </div>

                    {/* Button Text (Ink) Color */}
                    <div className="p-3.5 bg-gray-50/80 rounded-xl border border-gray-200/80 space-y-2.5">
                      <div className="flex items-center justify-between">
                        <label className="text-xs font-bold text-gray-700">Button Text Color</label>
                        <span className="text-[11px] font-mono text-gray-500">
                          {draftButtonText || `${currentTheme.primaryInk} (Theme)`}
                        </span>
                      </div>
                      <div className="flex items-center gap-2">
                        <input
                          type="color"
                          value={draftButtonText || currentTheme.primaryInk}
                          onChange={(e) => setDraftButtonText(e.target.value)}
                          className="w-10 h-10 p-0.5 border border-gray-300 rounded-lg cursor-pointer bg-white"
                          title="Pick button text color"
                        />
                        <input
                          type="text"
                          value={draftButtonText}
                          placeholder={currentTheme.primaryInk}
                          onChange={(e) => {
                            const val = e.target.value.trim();
                            setDraftButtonText(val);
                          }}
                          maxLength={7}
                          className="flex-1 min-w-0 h-10 px-3 border border-gray-300 rounded-lg text-xs font-mono uppercase bg-white outline-none focus:border-indigo-600 focus:ring-1 focus:ring-indigo-600"
                        />
                      </div>
                      {/* Quick text options */}
                      <div className="flex items-center gap-2 pt-1">
                        <span className="text-[10px] text-gray-400 font-semibold mr-1">Quick:</span>
                        {[
                          { label: "White (#FFF)", hex: "#ffffff" },
                          { label: "Dark (#111)", hex: "#111111" },
                          { label: "Ivory (#FDF6E2)", hex: "#fdf6e2" },
                        ].map((opt) => (
                          <button
                            key={opt.hex}
                            type="button"
                            onClick={() => setDraftButtonText(opt.hex)}
                            className={`text-[10px] font-bold px-2 py-0.5 rounded border transition-all cursor-pointer ${
                              draftButtonText.toLowerCase() === opt.hex.toLowerCase()
                                ? "bg-indigo-600 text-white border-indigo-600 shadow-xs"
                                : "bg-white text-gray-700 border-gray-200 hover:bg-gray-100"
                            }`}
                          >
                            {opt.label}
                          </button>
                        ))}
                      </div>
                    </div>
                  </div>

                  {/* Live Button Preview Box */}
                  <div className="p-4 bg-white rounded-xl border border-dashed border-gray-300 flex flex-col sm:flex-row items-center justify-between gap-4">
                    <div>
                      <span className="text-[11px] font-bold uppercase tracking-wider text-gray-500">Live Button Preview:</span>
                      <p className="text-[10px] text-gray-400">Shows how primary action buttons look across product and checkout pages.</p>
                    </div>
                    <div className="flex items-center gap-3 w-full sm:w-auto shrink-0">
                      <button
                        type="button"
                        style={{ backgroundColor: effectiveButtonBg, color: effectiveButtonText }}
                        className="px-5 py-2.5 rounded-sm text-xs font-bold uppercase tracking-wider shadow-sm pointer-events-none"
                      >
                        ADD TO CART
                      </button>
                      <button
                        type="button"
                        style={{ backgroundColor: effectiveButtonBg, color: effectiveButtonText, borderColor: effectiveButtonBg }}
                        className="px-5 py-2.5 rounded-sm text-xs font-bold uppercase tracking-wider shadow-sm border-2 pointer-events-none"
                      >
                        BUY IT NOW
                      </button>
                    </div>
                  </div>
                </div>
              );
            })()}

            <div className="pt-3 border-t border-gray-100 flex items-center justify-between gap-3">
              {draftThemeId !== themeId ||
              draftButtonBg !== customButtonBg ||
              draftButtonText !== customButtonText ? (
                <span className="text-xs font-semibold text-amber-600">Unsaved — click Save to apply</span>
              ) : (
                <span className="text-xs text-gray-400">Matches what's live on the storefront</span>
              )}
              <button
                onClick={saveTheme}
                disabled={
                  (draftThemeId === themeId &&
                    draftButtonBg === customButtonBg &&
                    draftButtonText === customButtonText) ||
                  savingTheme
                }
                className="shrink-0 px-6 py-2.5 bg-indigo-600 text-white rounded-xl text-xs font-bold tracking-wide uppercase hover:bg-indigo-700 active:scale-[0.98] transition-all duration-150 shadow-sm disabled:opacity-50 disabled:cursor-not-allowed"
              >
                {savingTheme ? "Saving..." : "Save"}
              </button>
            </div>
          </div>
        </div>
  );
};
