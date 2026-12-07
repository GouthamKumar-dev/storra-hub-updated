import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { isAxiosError } from "axios";
import { AlertCircle, CheckCircle2, Clock3, Cloud, DatabaseBackup, Download, Loader2, RefreshCw } from "lucide-react";
import toast from "react-hot-toast";
import api from "../utils/api";
import { domainUrl } from "../utils/constant";

const path = "/super-admin/backup";
const queryKey = ["super-admin", "manual-backup"];
type JobStatus = "idle" | "running" | "completed" | "failed";
interface BackupStatus {
  status: JobStatus;
  completedAt: string | null;
  downloadAvailable: boolean;
  r2Uploaded: boolean;
  r2Configuration: "ready" | "not_configured" | "invalid";
  schedule: { enabled: boolean; timezone: string; status: JobStatus; completedAt: string | null };
}
const formatDate = (value: string | null) => value ? new Date(value).toLocaleString("en-IN", { dateStyle: "medium", timeStyle: "short" }) : "No successful backup yet";
const labels: Record<JobStatus, string> = { idle: "Not run yet", running: "In progress", completed: "Completed", failed: "Failed" };

export default function SuperAdminBackup() {
  const queryClient = useQueryClient();
  const backup = useQuery({
    queryKey,
    queryFn: async ({ signal }) => (await api.get<BackupStatus>(path, { signal })).data,
    refetchInterval: (query) => query.state.data?.status === "running" || query.state.data?.schedule?.status === "running" ? 2000 : 30000,
  });
  const start = useMutation({
    mutationFn: () => api.post(path),
    onSuccess: () => toast.success("Backup started"),
    onError: (error) => toast.error(isAxiosError(error) ? error.response?.data?.message || "Could not start backup." : "Could not start backup."),
    onSettled: () => queryClient.invalidateQueries({ queryKey }),
  });
  const data = backup.data;
  const running = start.isPending || data?.status === "running";
  return (
    <main className="mx-auto max-w-5xl space-y-6 p-4 sm:p-6 lg:p-8">
      <div>
        <p className="text-xs font-semibold uppercase tracking-widest text-indigo-600">Super Admin</p>
        <h1 className="mt-2 text-2xl font-bold tracking-tight text-slate-900 sm:text-3xl">Database backups</h1>
        <p className="mt-2 text-sm text-slate-500">Create and monitor backups of this store’s database.</p>
      </div>
      {backup.isError && <div role="alert" className="rounded-xl border border-red-200 bg-red-50 p-4 text-sm text-red-700">Could not load backup status. <button className="underline" onClick={() => backup.refetch()}>Try again</button></div>}
      {data?.r2Configuration === "invalid" && <div role="alert" className="rounded-xl border border-red-200 bg-red-50 p-4 text-sm text-red-700">R2 backup settings are incomplete or invalid. Correct the server configuration before creating a backup.</div>}
      {data?.r2Configuration === "not_configured" && <div className="rounded-xl border border-amber-200 bg-amber-50 p-4 text-sm text-amber-900">R2 backup storage is not configured. Manual backups are available for local download only.</div>}
      <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm sm:p-6">
        <div className="flex flex-col gap-5 sm:flex-row sm:items-start sm:justify-between">
          <div className="flex gap-4">
            <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-indigo-50 text-indigo-600"><DatabaseBackup className="h-5 w-5" /></div>
            <div>
              <h2 className="font-semibold text-slate-900">Manual backup</h2>
              <p className="mt-1 text-sm text-slate-500">{data?.r2Configuration === "ready" ? "Create a backup and upload it to R2." : "Create a downloadable database archive."}</p>
              <p role="status" className="mt-3 text-sm text-slate-700">Status: <span className="font-medium">{running ? "In progress" : data ? labels[data.status] : "Loading…"}</span></p>
              {running && <p className="mt-1 text-xs text-slate-500">You can leave this page and return to check progress.</p>}
              {data?.status === "failed" && !running && <p className="mt-1 text-xs text-red-700">The last attempt failed or was interrupted. Check the server logs and try again.</p>}
            </div>
          </div>
          <button onClick={() => start.mutate()} disabled={running || backup.isPending || backup.isError || data?.r2Configuration === "invalid"} className="inline-flex items-center justify-center gap-2 rounded-xl bg-indigo-600 px-4 py-2.5 text-sm font-semibold text-white hover:bg-indigo-700 disabled:cursor-not-allowed disabled:opacity-50">
            {running ? <Loader2 className="h-4 w-4 animate-spin" /> : <DatabaseBackup className="h-4 w-4" />} {running ? "Backing up…" : "Back up now"}
          </button>
        </div>
        <div className="mt-6 flex flex-wrap items-center justify-between gap-3 border-t border-slate-100 pt-4">
          <div className="text-sm text-slate-500"><span className="font-medium text-slate-700">Last successful manual backup:</span> {formatDate(data?.completedAt ?? null)}{data?.completedAt && (data.r2Uploaded ? " · Uploaded to R2" : " · Local only")}</div>
          {data?.downloadAvailable && <a href={domainUrl.replace(/\/$/, "") + path + "/download"} className="inline-flex items-center gap-2 rounded-xl border border-slate-200 px-3 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50"><Download className="h-4 w-4" />Download latest</a>}
        </div>
        {data?.completedAt && !data.downloadAvailable && <p className="mt-2 text-xs text-slate-500">The local download is no longer available{data.r2Uploaded ? "; the R2 copy is retained according to your bucket policy." : "."}</p>}
      </section>
      <section className="grid gap-4 sm:grid-cols-2">
        <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
          <div className="flex items-center gap-3"><Clock3 className="h-5 w-5 text-indigo-600" /><h2 className="font-semibold text-slate-900">Automatic backup</h2></div>
          <p className="mt-4 text-sm text-slate-700">{data?.schedule.enabled ? `Daily at 2:00 AM · ${data.schedule.timezone}` : "Not enabled"}</p>
          <p className="mt-1 text-sm text-slate-500">Last run: {data ? labels[data.schedule.status] : "Loading…"}</p>
          <p className="mt-1 text-xs text-slate-500">Last successful: {formatDate(data?.schedule.completedAt ?? null)}</p>
        </div>
        <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
          <div className="flex items-center gap-3"><Cloud className="h-5 w-5 text-indigo-600" /><h2 className="font-semibold text-slate-900">R2 storage</h2></div>
          <p className="mt-4 flex items-center gap-2 text-sm text-slate-700">{data?.r2Configuration === "ready" ? <CheckCircle2 className="h-4 w-4 text-emerald-600" /> : <AlertCircle className="h-4 w-4 text-amber-600" />}{data?.r2Configuration === "ready" ? "Configured" : data?.r2Configuration === "invalid" ? "Configuration needs attention" : "Not configured"}</p>
          <p className="mt-1 text-xs text-slate-500">Configuration status does not verify connectivity.</p>
        </div>
      </section>
      <div className="flex items-start gap-2 rounded-xl bg-slate-100 p-4 text-xs leading-5 text-slate-600"><RefreshCw className="mt-0.5 h-4 w-4 shrink-0" /><p>Backups contain database records and indexes. Images and other uploaded files are not included. Automatic backups run only while the server is online; the latest local download may not survive a restart.</p></div>
    </main>
  );
}
