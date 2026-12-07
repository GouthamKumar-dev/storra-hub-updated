import { useEffect, useId, useState } from "react";
import toast from "react-hot-toast";
import { useAuth } from "../../context/AuthContext";
import {
  DEFAULT_FEATURED_CATEGORIES_CONFIG,
  type FeaturedCategoriesConfig,
  type FeaturedCategorySlot,
} from "../../components/AlternatingShowcase";
import {
  DEFAULT_PRE_FOOTER_CONFIG,
  type PreFooterBannerItem,
  type PreFooterConfig,
} from "../../components/PreFooterBannerSlider";
import api from "../../utils/api";
import { compressImage } from "../../utils/compressImage";
import type { HomepageStudioDocument } from "../../types/homepageStudio";
import {
  ANNOUNCEMENT_TEMPLATE_LABELS,
  CAROUSEL_TEMPLATE_LABELS,
  DISCOUNT_TEMPLATE_LABELS,
  FEATURED_TEMPLATE_LABELS,
} from "../homepage/homepageShared";

const TEMPLATE_SECTIONS = [
  { key: "announcementTemplate", path: "announcement-template", name: "Announcement bar", labels: ANNOUNCEMENT_TEMPLATE_LABELS, settingsSection: "announcement" },
  { key: "carouselTemplate", path: "carousel-template", name: "Banner carousel", labels: CAROUSEL_TEMPLATE_LABELS, settingsSection: "carousel" },
  { key: "discountTemplate", path: "discount-template", name: "Discount panels", labels: DISCOUNT_TEMPLATE_LABELS, settingsSection: "discounts" },
  { key: "featuredTemplate", path: "featured-template", name: "Featured collections", labels: FEATURED_TEMPLATE_LABELS, settingsSection: "featured" },
] as const;

type TemplateKey = (typeof TEMPLATE_SECTIONS)[number]["key"];

export type HomepageSettings = Partial<Record<TemplateKey, number>> & {
  preFooterConfig?: PreFooterConfig;
  featuredCategoriesConfig?: FeaturedCategoriesConfig;
  themeLayoutId?: string;
  studioConfig?: { draft?: HomepageStudioDocument | null; published?: HomepageStudioDocument | null };
};

interface Props {
  initialSettings: HomepageSettings;
  categories: Array<{ id: string; name: string }>;
  canEdit: boolean;
  focusedSection?: string;
  announcementRevision: number;
  onSaved: () => void;
}

interface AnnouncementSettings {
  text: string;
  enabled: boolean;
}

const fieldClass = "w-full rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs";
const saveClass = "w-full rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-semibold text-slate-800 hover:bg-slate-50 disabled:opacity-50";
const emptyBanner: PreFooterBannerItem = { id: "", image: "", title: "", link: "", isActive: true };
const productLimits = [4, 8, 12, 16];

function TemplateSelect({
  label,
  value,
  labels,
  settingsSection,
  onChange,
}: {
  label: string;
  value: number;
  labels: Record<string, { name: string; desc: string }>;
  settingsSection?: string;
  onChange: (value: number) => void;
}) {
  const id = useId();
  const description = labels[value]?.desc;
  return (
    <div className="space-y-1 text-xs font-medium text-slate-700">
      <label htmlFor={id} className="block">{label}</label>
      <select
        id={id}
        aria-describedby={description ? `${id}-description` : undefined}
        data-uiux-settings={settingsSection}
        className={fieldClass}
        value={value}
        onChange={(event) => onChange(Number(event.target.value))}
      >
        {!labels[value] && <option value={value}>Template {value}</option>}
        {Object.entries(labels).map(([id, template]) => (
          <option key={id} value={id}>{template.name}</option>
        ))}
      </select>
      {description && <p id={`${id}-description`} className="text-[11px] font-normal text-slate-500">{description}</p>}
    </div>
  );
}

export default function HomepageSettingsPanel({ initialSettings, categories, canEdit, focusedSection, announcementRevision, onSaved }: Props) {
  const { user } = useAuth();
  const canEditAnnouncement = canEdit && (user.role === "ADMIN" || user.role === "SUPER_ADMIN");
  const showSection = (section: string) => !focusedSection || focusedSection === section;
  const visibleTemplates = TEMPLATE_SECTIONS.filter(({ settingsSection }) => showSection(settingsSection));
  const [busy, setBusy] = useState<string | null>(null);
  const [announcement, setAnnouncement] = useState<AnnouncementSettings | null>(null);
  const [announcementFailed, setAnnouncementFailed] = useState(false);
  const [templates, setTemplates] = useState<Partial<Record<TemplateKey, number>>>({});
  const [preFooter, setPreFooter] = useState<PreFooterConfig>(() => ({
    ...DEFAULT_PRE_FOOTER_CONFIG,
    ...initialSettings.preFooterConfig,
    banners: Array.isArray(initialSettings.preFooterConfig?.banners) ? initialSettings.preFooterConfig.banners : [],
  }));
  const [uploadingBanner, setUploadingBanner] = useState<number | null>(null);
  const [featuredSlots, setFeaturedSlots] = useState(() =>
    DEFAULT_FEATURED_CATEGORIES_CONFIG.slots.map((slot, index) => ({
      ...slot,
      ...initialSettings.featuredCategoriesConfig?.slots?.[index],
    }))
  );

  useEffect(() => {
    let current = true;
    setAnnouncement(null);
    setAnnouncementFailed(false);
    api.get<{ settings?: { ANNOUNCEMENT_BAR?: string; ANNOUNCEMENT_BAR_ENABLED?: string } }>("/admin/company-settings")
      .then(({ data }) => {
        if (!current) return;
        setAnnouncement({
          text: data.settings?.ANNOUNCEMENT_BAR ?? "",
          enabled: data.settings?.ANNOUNCEMENT_BAR_ENABLED !== "false",
        });
      })
      .catch(() => {
        if (current) setAnnouncementFailed(true);
      });
    return () => { current = false; };
  }, [announcementRevision]);

  const save = async (label: string, request: () => Promise<unknown>, onSuccess: () => void) => {
    if (!canEdit || busy) return;
    setBusy(label);
    try {
      await request();
      onSuccess();
      onSaved();
      toast.success(`${label} saved`);
    } catch {
      toast.error(`Couldn’t save ${label.toLowerCase()}`);
    } finally {
      setBusy(null);
    }
  };

  const updateBanner = (index: number, patch: Partial<PreFooterBannerItem>) => {
    setPreFooter((previous) => {
      const banners = [...previous.banners];
      banners[index] = { ...emptyBanner, ...banners[index], ...patch };
      return { ...previous, banners };
    });
  };

  const uploadBanner = async (index: number, file: File) => {
    if (!canEdit || busy || uploadingBanner !== null) return;
    setUploadingBanner(index);
    try {
      const image = await compressImage(file);
      if (image.size >= 1024 * 1024) {
        toast.error("Choose an image smaller than 1 MB");
        return;
      }
      const form = new FormData();
      form.append("image", image);
      form.append("folder", "pre-footer");
      const { data } = await api.post<{ url?: string }>("/admin/upload-image", form);
      if (!data.url) throw new Error("The upload response did not include an image URL");
      updateBanner(index, { image: data.url });
      toast.success("Image uploaded. Save the banners to publish it.");
    } catch {
      toast.error("Couldn’t upload the banner image");
    } finally {
      setUploadingBanner(null);
    }
  };

  const saveBanners = () => {
    const banners = preFooter.banners
      .filter((banner) => banner?.image?.trim())
      .map((banner, index) => ({
        ...banner,
        id: banner.id || `pf-${Date.now()}-${index}`,
        image: banner.image.trim(),
        title: banner.title?.trim() ?? "",
        link: banner.link?.trim() ?? "",
      }));
    const config = { ...preFooter, banners };
    return save(
      "Pre-footer banners",
      () => api.put("/admin/homepage-config/pre-footer", config),
      () => setPreFooter(config)
    );
  };

  const updateFeaturedSlot = (index: number, patch: Partial<FeaturedCategorySlot>) => {
    setFeaturedSlots((previous) =>
      previous.map((slot, slotIndex) => slotIndex === index ? { ...slot, ...patch } : slot)
    );
  };

  const saveFeaturedCategories = () => {
    const slots = featuredSlots.map((slot) => ({
      ...slot,
      customTitle: slot.customTitle?.trim() ?? "",
      customSubtitle: slot.customSubtitle?.trim() ?? "",
    }));
    return save(
      "Featured categories",
      () => api.put("/admin/homepage-config/featured-categories", {
        slots: [...slots, ...(initialSettings.featuredCategoriesConfig?.slots?.slice(slots.length) ?? [])],
      }),
      () => setFeaturedSlots(slots)
    );
  };

  return (
    <div className="space-y-4">
      <section hidden={!showSection("announcement")} data-uiux-settings="announcement" tabIndex={-1} className="space-y-2 border-t border-slate-100 pt-3">
        <h2 className="text-xs font-bold text-slate-800">Announcement bar</h2>
        {initialSettings.themeLayoutId && initialSettings.themeLayoutId !== "classic" && (
          <p className="text-xs leading-relaxed text-slate-600">This announcement bar appears in the Classic theme.</p>
        )}
        {announcement ? (
          <fieldset disabled={!canEditAnnouncement || busy !== null} className="space-y-2 disabled:opacity-60">
            <label className="flex items-center gap-2 text-xs text-slate-700">
              <input
                type="checkbox"
                checked={announcement.enabled}
                onChange={(event) => {
                  if (!canEditAnnouncement) return;
                  const enabled = event.target.checked;
                  void save(
                    "Announcement visibility",
                    () => api.patch("/admin/announcement-toggle", { enabled }),
                    () => setAnnouncement((previous) => previous && { ...previous, enabled })
                  );
                }}
              />
              Show announcement bar
            </label>
            <label className="block space-y-1 text-xs font-medium text-slate-700">
              <span>Announcement messages</span>
              <textarea
                className={fieldClass}
                rows={3}
                value={announcement.text}
                onChange={(event) => setAnnouncement({ ...announcement, text: event.target.value })}
              />
              <span className="block text-[11px] font-normal text-slate-500">Separate messages with |.</span>
            </label>
            {canEditAnnouncement && (
              <button
                type="button"
                className={saveClass}
                onClick={() => {
                  const text = announcement.text.trim();
                  void save(
                    "Announcement messages",
                    () => api.put("/admin/company-settings", { announcementBar: text }),
                    () => setAnnouncement((previous) => previous && { ...previous, text })
                  );
                }}
              >
                {busy === "Announcement messages" ? "Saving…" : "Save announcement messages"}
              </button>
            )}
          </fieldset>
        ) : (
          <p role={announcementFailed ? "alert" : "status"} className="text-xs text-slate-500">
            {announcementFailed ? "Couldn’t load the announcement settings." : "Loading announcement settings…"}
          </p>
        )}
        {!canEditAnnouncement && <p className="text-[11px] text-slate-500">An admin can edit messages and visibility.</p>}
      </section>

      <fieldset hidden={visibleTemplates.length === 0} disabled={!canEdit || busy !== null} className="space-y-3 border-t border-slate-100 pt-3 disabled:opacity-60">
        <legend className="text-xs font-bold text-slate-800">Section templates</legend>
        <p className="text-xs leading-relaxed text-slate-600">Template choices take effect immediately.</p>
        {visibleTemplates.map(({ key, path, name, labels, settingsSection }) => (
          <TemplateSelect
            key={key}
            label={`${name} template`}
            value={templates[key] ?? initialSettings[key] ?? 1}
            labels={labels}
            settingsSection={settingsSection}
            onChange={(activeTemplate) => void save(
              `${name} template`,
              () => api.put(`/admin/homepage-config/${path}`, { activeTemplate }),
              () => setTemplates((previous) => ({ ...previous, [key]: activeTemplate }))
            )}
          />
        ))}
      </fieldset>

      <fieldset
        data-uiux-settings="pre-footer"
        hidden={!showSection("pre-footer")}
        tabIndex={-1}
        disabled={!canEdit || busy !== null || uploadingBanner !== null}
        className="space-y-2 border-t border-slate-100 pt-3 disabled:opacity-60"
      >
        <legend className="text-xs font-bold text-slate-800">Pre-footer banners</legend>
        {initialSettings.themeLayoutId && initialSettings.themeLayoutId !== "classic" && (
          <p className="text-xs leading-relaxed text-slate-600">These banners appear in the Classic theme.</p>
        )}
        <label className="flex items-center gap-2 text-xs text-slate-700">
          <input
            type="checkbox"
            checked={preFooter.enabled !== false}
            onChange={(event) => setPreFooter({ ...preFooter, enabled: event.target.checked })}
          />
          Show pre-footer banners
        </label>
        {[0, 1, 2].map((index) => {
          const banner = preFooter.banners[index] ?? emptyBanner;
          return (
            <details
              key={index}
              data-uiux-settings="pre-footer"
              data-uiux-settings-item={banner.id || undefined}
              className="rounded-lg border border-slate-200 p-2"
            >
              <summary className="cursor-pointer text-xs font-semibold text-slate-700">
                {banner.title || `Banner ${index + 1}`}
              </summary>
              <div className="mt-2 space-y-2">
                {banner.image && <img src={banner.image} alt={banner.title || `Banner ${index + 1}`} className="w-full rounded object-contain" />}
                <label className="block space-y-1 text-xs text-slate-700">
                  <span>{uploadingBanner === index ? "Uploading…" : "Banner image"}</span>
                  <input
                    type="file"
                    accept="image/*"
                    className="block w-full text-[11px]"
                    onChange={(event) => {
                      const file = event.target.files?.[0];
                      event.target.value = "";
                      if (file) void uploadBanner(index, file);
                    }}
                  />
                </label>
                {banner.image && (
                  <button type="button" className="text-xs font-medium text-rose-700" onClick={() => updateBanner(index, emptyBanner)}>
                    Remove image
                  </button>
                )}
                <label className="block space-y-1 text-xs text-slate-700">
                  <span>Title</span>
                  <input className={fieldClass} value={banner.title ?? ""} onChange={(event) => updateBanner(index, { title: event.target.value })} />
                </label>
                <label className="block space-y-1 text-xs text-slate-700">
                  <span>Destination URL</span>
                  <input className={fieldClass} value={banner.link ?? ""} onChange={(event) => updateBanner(index, { link: event.target.value })} />
                </label>
                <label className="flex items-center gap-2 text-xs text-slate-700">
                  <input type="checkbox" checked={banner.isActive !== false} onChange={(event) => updateBanner(index, { isActive: event.target.checked })} />
                  Show this banner
                </label>
              </div>
            </details>
          );
        })}
        {canEdit && (
          <button type="button" className={saveClass} onClick={() => void saveBanners()}>
            {busy === "Pre-footer banners" ? "Saving…" : "Save pre-footer banners"}
          </button>
        )}
      </fieldset>

      <fieldset
        data-uiux-settings="featured-categories"
        hidden={!showSection("featured-categories")}
        tabIndex={-1}
        disabled={!canEdit || busy !== null}
        className="space-y-2 border-t border-slate-100 pt-3 disabled:opacity-60"
      >
        <legend className="text-xs font-bold text-slate-800">Featured categories</legend>
        {initialSettings.themeLayoutId && initialSettings.themeLayoutId !== "classic" && (
          <p className="text-xs leading-relaxed text-slate-600">These showcases appear in the Classic theme.</p>
        )}
        {featuredSlots.map((slot, index) => (
          <details
            key={index}
            data-uiux-settings="featured-categories"
            data-uiux-settings-item={slot.id}
            className="rounded-lg border border-slate-200 p-2"
          >
            <summary className="cursor-pointer text-xs font-semibold text-slate-700">
              {slot.customTitle || `Category showcase ${index + 1}`}
            </summary>
            <div className="mt-2 space-y-2">
              <label className="block space-y-1 text-xs text-slate-700">
                <span>Category</span>
                <select className={fieldClass} value={slot.categoryId} onChange={(event) => updateFeaturedSlot(index, { categoryId: event.target.value })}>
                  <option value="">Choose a category</option>
                  {slot.categoryId && !categories.some((category) => category.id === slot.categoryId) && (
                    <option value={slot.categoryId}>Saved category (unavailable)</option>
                  )}
                  {categories.map((category) => <option key={category.id} value={category.id}>{category.name}</option>)}
                </select>
              </label>
              <label className="block space-y-1 text-xs text-slate-700">
                <span>Title</span>
                <input className={fieldClass} value={slot.customTitle ?? ""} onChange={(event) => updateFeaturedSlot(index, { customTitle: event.target.value })} />
              </label>
              <label className="block space-y-1 text-xs text-slate-700">
                <span>Subtitle</span>
                <input className={fieldClass} value={slot.customSubtitle ?? ""} onChange={(event) => updateFeaturedSlot(index, { customSubtitle: event.target.value })} />
              </label>
              <label className="block space-y-1 text-xs text-slate-700">
                <span>Product limit</span>
                <select className={fieldClass} value={slot.limit ?? 8} onChange={(event) => updateFeaturedSlot(index, { limit: Number(event.target.value) })}>
                  {slot.limit && !productLimits.includes(slot.limit) && <option value={slot.limit}>{slot.limit}</option>}
                  {productLimits.map((limit) => <option key={limit} value={limit}>{limit}</option>)}
                </select>
              </label>
              <TemplateSelect
                label="Showcase template"
                value={slot.template ?? 1}
                labels={FEATURED_TEMPLATE_LABELS}
                onChange={(template) => updateFeaturedSlot(index, { template })}
              />
              <label className="flex items-center gap-2 text-xs text-slate-700">
                <input type="checkbox" checked={slot.isActive !== false} onChange={(event) => updateFeaturedSlot(index, { isActive: event.target.checked })} />
                Show this category
              </label>
            </div>
          </details>
        ))}
        {canEdit && (
          <button type="button" className={saveClass} onClick={() => void saveFeaturedCategories()}>
            {busy === "Featured categories" ? "Saving…" : "Save featured categories"}
          </button>
        )}
      </fieldset>
    </div>
  );
}
