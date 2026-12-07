import type { CustomBannerContent } from "../../types/homepageStudio";

interface Props {
  blockId: string;
  content: CustomBannerContent;
  onChange: (fields: Partial<CustomBannerContent>) => void;
  onUpload: (file: File) => void;
  uploading: boolean;
}

const fields = [
  { key: "heading", label: "Headline" },
  { key: "subheading", label: "Supporting text" },
  { key: "badge", label: "Badge" },
  { key: "ctaLabel", label: "Button label" },
  { key: "ctaHref", label: "Button destination" },
] as const;

export default function ThemeBannerEditor({ blockId, content, onChange, onUpload, uploading }: Props) {
  return (
    <div data-uiux-settings="theme-banner" data-uiux-settings-item={blockId} tabIndex={-1} className="space-y-3">
      {fields.map(({ key, label }) => (
        <label key={key} className="block space-y-1 text-xs font-medium">
          <span>{label}</span>
          {key === "subheading" ? (
            <textarea className="w-full rounded-lg border border-slate-200 px-2.5 py-1.5" rows={3} value={content[key] ?? ""} onChange={(event) => onChange({ [key]: event.target.value })} />
          ) : (
            <input className="w-full rounded-lg border border-slate-200 px-2.5 py-1.5" value={content[key] ?? ""} onChange={(event) => onChange({ [key]: event.target.value })} />
          )}
        </label>
      ))}
      <label className="block space-y-1 text-xs font-medium">
        <span>{uploading ? "Uploading…" : "Background image"}</span>
        <input className="block w-full" type="file" accept="image/*" disabled={uploading} onChange={(event) => {
          const file = event.target.files?.[0];
          event.target.value = "";
          if (file) onUpload(file);
        }} />
      </label>
      {content.imageUrl && (
        <button type="button" className="studio-button studio-button-secondary" onClick={() => onChange({ imageUrl: "" })}>
          Remove background image
        </button>
      )}
    </div>
  );
}
