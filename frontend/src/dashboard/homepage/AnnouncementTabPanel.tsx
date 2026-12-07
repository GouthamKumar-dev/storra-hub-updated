import React from "react";
import { OccasionPreset } from "../../utils/occasionPresets";
import {
  ANNOUNCEMENT_TEMPLATE_LABELS,
  SectionTemplatePicker,
  Tab,
} from "./homepageShared";

interface AnnouncementTabPanelProps {
  isOccasionActive: boolean;
  activeOccasion: OccasionPreset | null;
  setActiveTab: React.Dispatch<React.SetStateAction<Tab>>;
  announcementTemplate: number;
  handleAnnouncementTemplateSelect: (n: number) => void;
  canBannerEdit: boolean;
  configLoading: boolean;
  toggleAnnouncement: (next: boolean) => void;
  togglingAnnouncement: boolean;
  announcementEnabled: boolean;
  announcementText: string;
  setAnnouncementText: React.Dispatch<React.SetStateAction<string>>;
  saveAnnouncement: () => void;
  savingAnnouncement: boolean;
}

export const AnnouncementTabPanel: React.FC<AnnouncementTabPanelProps> = ({
  isOccasionActive,
  activeOccasion,
  setActiveTab,
  announcementTemplate,
  handleAnnouncementTemplateSelect,
  canBannerEdit,
  configLoading,
  toggleAnnouncement,
  togglingAnnouncement,
  announcementEnabled,
  announcementText,
  setAnnouncementText,
  saveAnnouncement,
  savingAnnouncement,
}) => {
  return (
        <div className="space-y-6 animate-fadeIn">
          {isOccasionActive && activeOccasion && (
            <div className="bg-gradient-to-r from-amber-500/10 via-amber-50 to-orange-50/50 border border-amber-300 rounded-2xl p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3 shadow-sm">
              <div className="flex items-center gap-3">
                <span className="text-3xl">{activeOccasion.emoji}</span>
                <div>
                  <h4 className="text-sm font-bold text-amber-950 flex items-center gap-2">
                    <span>{activeOccasion.name} Occasion is Active</span>
                    <span className="px-2 py-0.5 rounded-full text-[10px] font-bold uppercase bg-amber-200 text-amber-900 border border-amber-300">
                      Live Festive Marquee
                    </span>
                  </h4>
                  <p className="text-xs text-amber-800 mt-0.5 max-w-xl">
                    Your storefront is currently rendering the celebratory {activeOccasion.name} festive banner style. You can edit the festive messages directly below!
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setActiveTab("OCCASIONS")}
                className="text-xs font-bold text-amber-900 bg-amber-100 hover:bg-amber-200 px-3.5 py-2 rounded-xl border border-amber-300/80 transition-colors shrink-0 self-start sm:self-center flex items-center gap-1.5 shadow-sm"
              >
                <span>{activeOccasion.emoji}</span>
                <span>Open Festive Manager</span>
              </button>
            </div>
          )}

          <div>
            <h3 className="text-xs font-bold text-gray-700 uppercase tracking-wider mb-3">Layout</h3>
            <SectionTemplatePicker
              labels={ANNOUNCEMENT_TEMPLATE_LABELS}
              activeTemplate={announcementTemplate}
              onSelect={handleAnnouncementTemplateSelect}
              disabled={!canBannerEdit}
            />
          </div>

          <div className="bg-white border border-gray-200 shadow-sm rounded-xl p-5 relative overflow-hidden">
            <div className="absolute top-0 left-0 right-0 h-[3px] " />
            <div className="flex items-center justify-between gap-4 mb-3">
              <div className="flex items-center gap-2.5">

                <div>
                  <h3 className="font-bold text-gray-900 text-sm">System Visibility</h3>
                  <p className="text-xs text-gray-400">Global global status header toggle</p>
                </div>
              </div>

              {configLoading ? (
                <button
                  disabled
                  className="shrink-0 flex items-center gap-2 px-3.5 py-2 rounded-lg text-xs font-semibold border bg-gray-50 text-gray-400 border-gray-200"
                >
                  <span className="w-2 h-2 rounded-full bg-gray-300 animate-pulse" />
                  Checking...
                </button>
              ) : (
                <button
                  onClick={() => toggleAnnouncement(!announcementEnabled)}
                  disabled={togglingAnnouncement}
                  className={`shrink-0 flex items-center gap-2 px-3.5 py-2 rounded-lg text-xs font-semibold border transition-all duration-200 disabled:opacity-50 ${announcementEnabled
                    ? "bg-emerald-50 text-emerald-700 border-emerald-200 hover:bg-emerald-100"
                    : "bg-gray-50 text-gray-600 border-gray-200 hover:bg-gray-100"
                    }`}
                >
                  <span className={`w-2 h-2 rounded-full ${announcementEnabled ? "bg-emerald-500 animate-pulse" : "bg-gray-400"}`} />
                  {togglingAnnouncement ? "Syncing..." : announcementEnabled ? "Active on Store" : "Deactivated"}
                </button>
              )}
            </div>
            <p className="text-xs text-gray-500 leading-relaxed bg-slate-50 p-3 rounded-lg border border-slate-100">
              This scrolling marquee ticker displays real-time messages at the absolute top point of the frontend client experience.
            </p>
          </div>

          <div className="bg-white border border-gray-200 shadow-sm rounded-xl p-6 space-y-4">
            <div>
              <div className="flex items-center justify-between mb-2">
                <label className="text-xs font-bold text-gray-700 uppercase tracking-wider">
                  Ticker String Sequence Pipeline
                </label>

              </div>

              <textarea
                rows={5}
                value={announcementText}
                onChange={(e) => setAnnouncementText(e.target.value)}
                className="w-full border border-gray-200 rounded-xl px-4 py-3.5 text-sm font-medium text-gray-800 bg-slate-50/30 focus:bg-white focus:outline-none focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500 transition-all duration-200 resize-none font-sans shadow-inner leading-relaxed"
                placeholder="Free shipping on orders above ₹999 | New arrivals every week"
              />

              <div className="flex gap-2 items-start mt-3 text-xs text-gray-400 leading-normal">
                <span className="text-indigo-500 font-bold mt-0.5">💡</span>
                <p>
                  Each sentence broken down by standard pipe character <code className="bg-slate-100 text-slate-700 font-mono px-1 py-0.5 rounded font-bold">|</code> acts as an independent carousel slide entry when rendered.
                </p>
              </div>
            </div>

            <div className="pt-2 border-t border-gray-100 flex justify-end">
              <button
                onClick={() => saveAnnouncement()}
                disabled={savingAnnouncement}
                className="px-6 py-2.5 bg-indigo-600 text-white rounded-xl text-xs font-bold tracking-wide uppercase hover:bg-indigo-700 active:scale-[0.98] transition-all duration-150 shadow-sm disabled:opacity-50 flex items-center gap-2"
              >
                {savingAnnouncement ? (
                  <>
                    <svg className="animate-spin h-3.5 w-3.5 text-white" fill="none" viewBox="0 0 24 24"><circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" /><path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z" /></svg>
                    Committing Changes...
                  </>
                ) : (
                  "Deploy Announcement"
                )}
              </button>
            </div>
          </div>

        </div>
  );
};
