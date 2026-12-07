import { useEffect, useState, type FormEvent } from "react";
import { ArrowPathIcon, CheckCircleIcon } from "@heroicons/react/24/outline";
import toast from "react-hot-toast";
import api from "../utils/api";
import { paymentProviderNames as labels, type CheckoutPaymentSettings, type PaymentProvider } from "../types/paymentGateway";

interface SavedSettings {
  provider: PaymentProvider;
  revision: string | null;
  configured: Record<PaymentProvider, boolean>;
  mockAllowed: boolean;
  codFeatureEnabled: boolean;
  razorpay: { keyId: string; hasSecret: boolean; hasWebhookSecret: boolean };
  cashfree: { appId: string; hasSecret: boolean; env: "sandbox" | "production" };
  phonepe: { clientId: string; clientVersion: number; hasSecret: boolean; env: "UAT" | "production" };
  cod: CheckoutPaymentSettings["cod"];
}

const fieldClass = "mt-1 w-full rounded-lg border border-gray-300 bg-white px-3 py-2.5 text-sm text-gray-900 shadow-sm outline-none focus:border-indigo-600 focus:ring-1 focus:ring-indigo-600";
const panelClass = "rounded-xl border border-gray-200 bg-white p-5 shadow-sm sm:p-6";

function field(label: string, input: React.ReactNode) {
  return <label className="block text-sm font-medium text-gray-700">{label}{input}</label>;
}

function errorMessage(error: unknown, fallback: string) {
  const response = (error as { response?: { data?: { message?: string; errors?: Record<string, string[]> } } })?.response;
  return Object.values(response?.data?.errors ?? {}).flat()[0] || response?.data?.message || fallback;
}

export default function PaymentGatewaySettings() {
  const [saved, setSaved] = useState<SavedSettings | null>(null);
  const [draft, setDraft] = useState<SavedSettings | null>(null);
  const [secrets, setSecrets] = useState({ keySecret: "", webhookSecret: "", secretKey: "", clientSecret: "" });
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");

  function reset(settings: SavedSettings) {
    setSaved(settings);
    setDraft(settings);
    setSecrets({ keySecret: "", webhookSecret: "", secretKey: "", clientSecret: "" });
  }

  async function load() {
    setLoading(true);
    setError("");
    try {
      const { data } = await api.get<SavedSettings>("/settings/payment-gateway");
      reset(data);
    } catch (err) {
      setError(errorMessage(err, "Could not load payment settings."));
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => { void load(); }, []);

  const changed = draft !== null && (JSON.stringify(draft) !== JSON.stringify(saved) || Object.values(secrets).some(Boolean));

  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!draft || !saved || saving || !changed) return;
    setError("");
    if (draft.cod.maxOrder !== null && draft.cod.minOrder > draft.cod.maxOrder) {
      setError("The COD minimum must be at or below the maximum.");
      return;
    }

    setSaving(true);
    try {
      const { data } = await api.put<SavedSettings>("/settings/payment-gateway", {
        revision: saved.revision,
        provider: draft.provider === saved.provider ? undefined : draft.provider,
        razorpay: {
          keyId: draft.razorpay.keyId === saved.razorpay.keyId ? undefined : draft.razorpay.keyId,
          keySecret: secrets.keySecret || undefined,
          webhookSecret: secrets.webhookSecret || undefined,
        },
        cashfree: {
          appId: draft.cashfree.appId === saved.cashfree.appId ? undefined : draft.cashfree.appId,
          env: draft.cashfree.env === saved.cashfree.env ? undefined : draft.cashfree.env,
          secretKey: secrets.secretKey || undefined,
        },
        phonepe: {
          clientId: draft.phonepe.clientId === saved.phonepe.clientId ? undefined : draft.phonepe.clientId,
          clientVersion: draft.phonepe.clientVersion === saved.phonepe.clientVersion ? undefined : draft.phonepe.clientVersion,
          env: draft.phonepe.env === saved.phonepe.env ? undefined : draft.phonepe.env,
          clientSecret: secrets.clientSecret || undefined,
        },
        cod: draft.cod,
      });
      reset(data);
      toast.success("Payment settings saved");
    } catch (err) {
      setError(errorMessage(err, "Could not save payment settings."));
    } finally {
      setSaving(false);
    }
  }

  function secretInput(key: keyof typeof secrets, configured: boolean) {
    return (
      <input
        className={fieldClass} type="password" autoComplete="new-password" maxLength={512}
        value={secrets[key]} placeholder={configured ? "Saved. Enter a new value to replace it." : "Enter a secret"}
        onChange={(event) => setSecrets({ ...secrets, [key]: event.target.value })}
      />
    );
  }

  return (
    <main className="mx-auto max-w-5xl space-y-6 p-4 sm:p-6">
      <header>
        <h1 className="text-2xl font-bold tracking-tight text-gray-900 sm:text-3xl">Payment Gateway Settings</h1>
        <p className="mt-1 text-sm text-gray-600">Choose the online gateway and set Cash on Delivery rules for checkout.</p>
      </header>
      {error && <p role="alert" className="rounded-lg border border-red-200 bg-red-50 p-3 text-sm text-red-800">{error}</p>}
      {loading ? (
        <p role="status" className="flex items-center gap-2 text-sm text-gray-600">
          <ArrowPathIcon className="size-5 animate-spin" aria-hidden="true" /> Loading payment settings
        </p>
      ) : draft && saved ? (
        <form className="space-y-5" onSubmit={save}>
          <fieldset disabled={saving} className={panelClass}>
            <legend className="sr-only">Online payment gateway</legend>
            <h2 className="text-lg font-semibold">Online payment gateway</h2>
            <p className="mt-1 text-sm text-gray-600">
              {saved.configured[saved.provider] ? "Active" : "Requires setup"} · {labels[saved.provider]}
            </p>
            <p className="mt-1 text-sm text-gray-600">Changes take effect at checkout when you save.</p>
            <div className="mt-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
              {(Object.keys(labels) as PaymentProvider[]).map((provider) => {
                const disabled = provider === "mock" && !saved.mockAllowed;
                return (
                  <label key={provider} className="flex items-start gap-2 rounded-lg border border-gray-200 p-3 has-[:checked]:border-indigo-600 has-[:checked]:bg-indigo-50 has-[:disabled]:opacity-55">
                    <input
                      className="mt-1 accent-indigo-600" type="radio" name="gateway" value={provider}
                      checked={provider === draft.provider} disabled={disabled}
                      onChange={() => setDraft({ ...draft, provider })}
                    />
                    <span>
                      <span className="block text-sm font-semibold">{labels[provider]}</span>
                      <span className="block text-xs text-gray-600">
                        {disabled ? "Development only" : provider === "mock" ? "Simulated payments" : saved.configured[provider] ? "Credentials saved" : "Setup required"}
                      </span>
                    </span>
                  </label>
                );
              })}
            </div>

            {draft.provider === "razorpay" && (
              <div className="mt-5 grid gap-4 sm:grid-cols-2">
                {field("Key ID", <input className={fieldClass} value={draft.razorpay.keyId} onChange={(e) => setDraft({ ...draft, razorpay: { ...draft.razorpay, keyId: e.target.value } })} />)}
                {field("Key secret", secretInput("keySecret", draft.razorpay.hasSecret))}
                {field("Webhook secret", secretInput("webhookSecret", draft.razorpay.hasWebhookSecret))}
                <p className="self-end text-sm text-gray-600">Webhook endpoint <code className="break-all">/api/order/razorpay-webhook</code></p>
              </div>
            )}
            {draft.provider === "cashfree" && (
              <div className="mt-5 grid gap-4 sm:grid-cols-2">
                {field("App ID", <input className={fieldClass} value={draft.cashfree.appId} onChange={(e) => setDraft({ ...draft, cashfree: { ...draft.cashfree, appId: e.target.value } })} />)}
                {field("Secret key", secretInput("secretKey", draft.cashfree.hasSecret))}
                {field("Environment", <select className={fieldClass} value={draft.cashfree.env} onChange={(e) => setDraft({ ...draft, cashfree: { ...draft.cashfree, env: e.target.value as SavedSettings["cashfree"]["env"] } })}>
                  <option value="sandbox">Sandbox</option><option value="production">Production</option>
                </select>)}
              </div>
            )}
            {draft.provider === "phonepe" && (
              <div className="mt-5 grid gap-4 sm:grid-cols-2">
                {field("Client ID", <input className={fieldClass} value={draft.phonepe.clientId} onChange={(e) => setDraft({ ...draft, phonepe: { ...draft.phonepe, clientId: e.target.value } })} />)}
                {field("Client secret", secretInput("clientSecret", draft.phonepe.hasSecret))}
                {field("Client version", <input className={fieldClass} type="number" min="1" step="1" required value={draft.phonepe.clientVersion || ""} onChange={(e) => setDraft({ ...draft, phonepe: { ...draft.phonepe, clientVersion: Number(e.target.value) } })} />)}
                {field("Environment", <select className={fieldClass} value={draft.phonepe.env} onChange={(e) => setDraft({ ...draft, phonepe: { ...draft.phonepe, env: e.target.value as SavedSettings["phonepe"]["env"] } })}>
                  <option value="UAT">Sandbox (UAT)</option><option value="production">Production</option>
                </select>)}
                <p className="text-sm text-gray-600 sm:col-span-2">Use Standard Checkout V2 credentials from PhonePe Developer Settings.</p>
              </div>
            )}
          </fieldset>

          <fieldset disabled={saving} className={panelClass}>
            <legend className="sr-only">Cash on Delivery</legend>
            <div className="flex flex-wrap items-center justify-between gap-3">
              <h2 className="text-lg font-semibold">Cash on Delivery</h2>
              <label className="flex items-center gap-2 text-sm font-medium">
                <input className="size-4 accent-indigo-600" type="checkbox" checked={draft.cod.enabled}
                  onChange={(e) => setDraft({ ...draft, cod: { ...draft.cod, enabled: e.target.checked } })} />
                Offer Cash on Delivery
              </label>
            </div>
            {!saved.codFeatureEnabled && <p className="mt-2 text-sm text-amber-800">Enable Cash on Delivery in Feature Matrix to offer it at checkout.</p>}
            {draft.cod.enabled && (
              <>
                <p className="mt-2 text-sm text-gray-600">Limits apply to merchandise after discounts, before shipping and fees.</p>
                <div className="mt-4 grid gap-4 sm:grid-cols-3">
                  {field("Handling fee (₹)", <input className={fieldClass} type="number" min="0" step="0.01" value={draft.cod.extraFee} onChange={(e) => setDraft({ ...draft, cod: { ...draft.cod, extraFee: Number(e.target.value) } })} />)}
                  {field("Minimum order (₹)", <input className={fieldClass} type="number" min="0" step="0.01" value={draft.cod.minOrder} onChange={(e) => setDraft({ ...draft, cod: { ...draft.cod, minOrder: Number(e.target.value) } })} />)}
                  {field("Maximum order (₹)", <input className={fieldClass} type="number" min="0" step="0.01" value={draft.cod.maxOrder ?? ""} placeholder="No maximum" onChange={(e) => setDraft({ ...draft, cod: { ...draft.cod, maxOrder: e.target.value === "" ? null : Number(e.target.value) } })} />)}
                </div>
              </>
            )}
          </fieldset>

          <div className="flex flex-wrap items-center justify-end gap-3">
            {changed && <button type="button" disabled={saving} className="rounded-lg border px-4 py-2 text-sm font-medium" onClick={() => { reset(saved); setError(""); }}>Discard changes</button>}
            <button type="submit" disabled={saving || !changed} className="inline-flex items-center gap-2 rounded-lg bg-indigo-700 px-5 py-2.5 text-sm font-semibold text-white hover:bg-indigo-600 disabled:opacity-50">
              {saving ? <ArrowPathIcon className="size-4 animate-spin" aria-hidden="true" /> : <CheckCircleIcon className="size-4" aria-hidden="true" />}
              {saving ? "Saving…" : "Save payment settings"}
            </button>
          </div>
        </form>
      ) : <button type="button" className="rounded-lg border bg-white px-4 py-2 text-sm" onClick={() => void load()}>Try again</button>}
    </main>
  );
}
