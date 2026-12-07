import { useEffect, useState, type FormEvent } from "react";
import toast from "react-hot-toast";
import api from "../../utils/api";
import { triggerExtensionRuntimeRefresh, type AnnouncementBarPublicConfig } from "../../utils/publicSettings";

interface Props {
  active: boolean;
  canView: boolean;
  canEdit: boolean;
  onPreview: (config: AnnouncementBarPublicConfig) => void;
}

const endpoint = "/extensions/announcement-bar/config";
const textFields = [
  { key: "badgeText", label: "Badge" },
  { key: "ctaLabel", label: "Button label" },
  { key: "ctaHref", label: "Button destination" },
  { key: "couponCode", label: "Coupon code" },
] as const;

const fieldClass = "w-full rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs";

function localDateTime(value: string): string {
  const date = new Date(value);
  if (!Number.isFinite(date.getTime())) return "";
  return new Date(date.getTime() - date.getTimezoneOffset() * 60000).toISOString().slice(0, 16);
}

export default function VisiblePromoEditor({ active, canView, canEdit, onPreview }: Props) {
  const [config, setConfig] = useState<AnnouncementBarPublicConfig | null>(null);
  const [saved, setSaved] = useState("");
  const [loadFailed, setLoadFailed] = useState(false);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!active || !canView || config || loadFailed) return;
    let cancelled = false;
    api.get<AnnouncementBarPublicConfig>(endpoint).then(({ data }) => {
      if (cancelled) return;
      setConfig(data);
      setSaved(JSON.stringify(data));
    }).catch(() => {
      if (!cancelled) setLoadFailed(true);
    });
    return () => { cancelled = true; };
  }, [active, canView, config, loadFailed]);

  if (!active) return null;
  if (!canView) return <p className="text-sm text-slate-600">Ask a store admin for access to promo bar settings.</p>;
  if (loadFailed) return (
    <div className="space-y-2">
      <p role="alert" className="text-sm text-slate-600">The promo bar settings couldn’t be loaded.</p>
      <button type="button" className="studio-button studio-button-secondary" onClick={() => setLoadFailed(false)}>Try again</button>
    </div>
  );
  if (!config) return <p role="status" className="text-sm text-slate-600">Loading promo bar settings…</p>;

  const patch = (fields: Partial<AnnouncementBarPublicConfig>) => {
    const next = { ...config, ...fields };
    setConfig(next);
    onPreview(next);
  };

  const save = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!canEdit || saving || !config.message.trim()) return;
    try {
      setSaving(true);
      const { data } = await api.put<AnnouncementBarPublicConfig>(endpoint, config);
      setConfig(data);
      setSaved(JSON.stringify(data));
      onPreview(data);
      triggerExtensionRuntimeRefresh();
      toast.success("Promo bar saved to the storefront");
    } catch {
      toast.error("Couldn’t save the promo bar");
    } finally {
      setSaving(false);
    }
  };

  return (
    <form onSubmit={(event) => void save(event)} data-uiux-settings="store-promo" tabIndex={-1}>
      <fieldset disabled={!canEdit || saving} className="space-y-3">
        <label className="block space-y-1 text-xs font-medium">
          <span>Message</span>
          <textarea className={fieldClass} rows={3} required value={config.message} onChange={(event) => patch({ message: event.target.value })} />
        </label>
        {textFields.map(({ key, label }) => (
          <label key={key} className="block space-y-1 text-xs font-medium">
            <span>{label}</span>
            <input className={fieldClass} value={config[key]} onChange={(event) => patch({ [key]: event.target.value })} />
          </label>
        ))}
        <details className="studio-section-card">
          <summary>Colors and countdown</summary>
          <div className="studio-section-card-body space-y-3">
            {(["backgroundColor", "textColor"] as const).map((key) => (
              <label key={key} className="flex items-center justify-between text-xs">
                {key === "backgroundColor" ? "Background" : "Text"}
                <input type="color" value={config[key]} onChange={(event) => patch({ [key]: event.target.value })} />
              </label>
            ))}
            <label className="block space-y-1 text-xs">
              <span>Countdown ends</span>
              <input className={fieldClass} type="datetime-local" value={localDateTime(config.endsAt)} onChange={(event) => {
                const date = new Date(event.target.value);
                patch({ endsAt: Number.isFinite(date.getTime()) ? date.toISOString() : "" });
              }} />
            </label>
            <label className="flex items-center gap-2 text-xs">
              <input type="checkbox" checked={config.dismissible} onChange={(event) => patch({ dismissible: event.target.checked })} />
              Allow shoppers to dismiss the bar
            </label>
          </div>
        </details>
        {canEdit && (
          <div className="studio-promo-footer">
            <button type="submit" className="studio-button studio-button-primary w-full" disabled={saving || !config.message.trim() || JSON.stringify(config) === saved}>
              {saving ? "Saving…" : "Save promo bar to storefront"}
            </button>
          </div>
        )}
      </fieldset>
    </form>
  );
}
