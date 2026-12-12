// src/dashboard/SuperAdminBackup.tsx
// Super-Admin-only database backup and disaster recovery interface.
// Adapted onto @tanstack/react-query while preserving full source parity:
// live status, manual snapshot trigger, 4s active polling, SHA-256 integrity
// verification & copy, manifest inspection modal, and 15-minute presigned R2 downloads.

import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { isAxiosError } from "axios";
import {
  Database,
  ShieldCheck,
  Download,
  RefreshCw,
  Clock,
  HardDrive,
  Lock,
  FileText,
  CheckCircle2,
  AlertTriangle,
  Copy,
  Check,
  Info,
  Cloud,
} from "lucide-react";
import api from "../utils/api";
import toast from "react-hot-toast";

interface BackupItem {
  backupId: string;
  filename: string;
  sizeBytes: number;
  sha256?: string;
  encrypted?: boolean;
  createdAt: string;
  storageLocation: "r2" | "local";
  r2Key?: string;
  totalDocuments?: number;
  collectionsCount?: number;
}

interface BackupRunSummary {
  backupId: string;
  triggerSource: string;
  status: "RUNNING" | "COMPLETED" | "FAILED";
  encrypted: boolean;
  r2Uploaded: boolean;
  sizeBytes?: number;
  durationMs?: number;
  errorMessage?: string;
  startedAt: string;
  finishedAt?: string;
}

interface BackupsResponse {
  success: boolean;
  count: number;
  backups: BackupItem[];
  recentRuns: BackupRunSummary[];
  r2Configured: boolean;
  encryptedEnabled: boolean;
  storePrefix: string;
  retentionMaxCopies: number;
  isRunning: boolean;
}

interface BackupManifest {
  backupId: string;
  filename: string;
  sourceDb: string;
  formatVersion: number;
  createdAt: string;
  fileSizeBytes: number;
  sha256: string;
  totalDocuments: number;
  collectionsCount: number;
  durationMs?: number;
  collections: Array<{
    name: string;
    documentCount: number;
    indexCount: number;
  }>;
}

const BACKUPS_QUERY_KEY = ["super-admin", "backups"];

const formatBytes = (bytes: number): string => {
  if (bytes === 0) return "0 B";
  const k = 1024;
  const sizes = ["B", "KB", "MB", "GB"];
  const i = Math.floor(Math.log(bytes) / Math.log(k));
  return `${(bytes / Math.pow(k, i)).toFixed(2)} ${sizes[i]}`;
};

const formatRelativeTime = (iso: string): string => {
  const diffMs = Date.now() - new Date(iso).getTime();
  const s = Math.floor(diffMs / 1000);
  if (s < 60) return "just now";
  const m = Math.floor(s / 60);
  if (m < 60) return `${m}m ago`;
  const h = Math.floor(m / 60);
  if (h < 24) return `${h}h ago`;
  const d = Math.floor(h / 24);
  return `${d}d ago`;
};

export default function SuperAdminBackup() {
  const queryClient = useQueryClient();
  const [downloadingId, setDownloadingId] = useState<string | null>(null);
  const [selectedManifest, setSelectedManifest] = useState<BackupManifest | null>(null);
  const [loadingManifest, setLoadingManifest] = useState<boolean>(false);
  const [copiedHash, setCopiedHash] = useState<string | null>(null);

  const backupsQuery = useQuery({
    queryKey: BACKUPS_QUERY_KEY,
    queryFn: async ({ signal }) => {
      const resp = await api.get<BackupsResponse>("/super-admin/backups", { signal });
      return resp.data;
    },
    refetchInterval: (query) => (query.state.data?.isRunning ? 4000 : false),
  });

  const triggerMutation = useMutation({
    mutationFn: async () => {
      const resp = await api.post<{ success: boolean; message?: string }>(
        "/super-admin/backups/trigger",
        {},
        { timeout: 30000 },
      );
      return resp.data;
    },
    onSuccess: (data) => {
      toast.success(
        data.message || "Backup started in background. Status updates automatically every few seconds.",
      );
      queryClient.setQueryData<BackupsResponse | undefined>(BACKUPS_QUERY_KEY, (prev) =>
        prev ? { ...prev, isRunning: true } : prev,
      );
      void queryClient.invalidateQueries({ queryKey: BACKUPS_QUERY_KEY });
    },
    onError: (err) => {
      const msg = isAxiosError(err) ? err.response?.data?.message : undefined;
      toast.error(msg || "Failed to start database backup.");
    },
  });

  const data = backupsQuery.data;
  const backups = data?.backups ?? [];
  const recentRuns = data?.recentRuns ?? [];
  const r2Configured = Boolean(data?.r2Configured);
  const encryptedEnabled = Boolean(data?.encryptedEnabled);
  const retentionMaxCopies = typeof data?.retentionMaxCopies === "number" ? data.retentionMaxCopies : 7;
  const isRunning = Boolean(data?.isRunning);
  const triggering = triggerMutation.isPending;
  const loading = backupsQuery.isLoading || backupsQuery.isFetching;

  const handleTriggerBackup = () => {
    if (triggering || isRunning) return;
    triggerMutation.mutate();
  };

  const handleDownload = async (backupId: string) => {
    setDownloadingId(backupId);
    try {
      const resp = await api.get(`/super-admin/backups/${backupId}/download`);
      if (resp.data.success && resp.data.downloadUrl) {
        toast.success("Presigned download link generated (valid for 15 minutes).");
        const link = document.createElement("a");
        link.href = resp.data.downloadUrl;
        link.download = resp.data.filename || `${backupId}.ndjson.gz`;
        document.body.appendChild(link);
        link.click();
        document.body.removeChild(link);
      } else {
        toast.error(resp.data.message || "Could not generate download URL.");
      }
    } catch (err: unknown) {
      const msg = isAxiosError(err) ? err.response?.data?.message : undefined;
      toast.error(msg || "Download request failed.");
    } finally {
      setDownloadingId(null);
    }
  };

  const handleInspectManifest = async (backupId: string) => {
    setLoadingManifest(true);
    try {
      const resp = await api.get(`/super-admin/backups/${backupId}`);
      if (resp.data.success && resp.data.details) {
        setSelectedManifest(resp.data.details);
      }
    } catch (err: unknown) {
      const msg = isAxiosError(err) ? err.response?.data?.message : undefined;
      toast.error(msg || "Failed to load backup manifest.");
    } finally {
      setLoadingManifest(false);
    }
  };

  const copyToClipboard = (text: string) => {
    navigator.clipboard.writeText(text);
    setCopiedHash(text);
    toast.success("SHA-256 checksum copied to clipboard");
    setTimeout(() => setCopiedHash(null), 2500);
  };

  const latestBackup = backups[0];

  return (
    <div className="p-6 max-w-7xl mx-auto space-y-6">
      {/* ── Top Header ────────────────────────────────────────────────────────── */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4 border-b border-gray-200 dark:border-gray-800 pb-5">
        <div>
          <div className="flex items-center gap-2">
            <h1 className="text-2xl font-bold text-gray-900 dark:text-white">
              Database Backups & Disaster Recovery
            </h1>
            <span className="px-2.5 py-0.5 text-xs font-semibold rounded-full bg-indigo-100 text-indigo-800 dark:bg-indigo-900/50 dark:text-indigo-300">
              Super Admin Only
            </span>
          </div>
          <p className="mt-1 text-sm text-gray-500 dark:text-gray-400">
            Automated production database dumps, SHA-256 integrity digests, and private Cloudflare R2 offsite archival.
          </p>
        </div>

        <div className="flex items-center gap-3">
          <button
            onClick={() => backupsQuery.refetch()}
            disabled={loading}
            className="inline-flex items-center gap-2 px-3.5 py-2 text-sm font-medium rounded-lg border border-gray-300 dark:border-gray-700 bg-white dark:bg-gray-800 text-gray-700 dark:text-gray-200 hover:bg-gray-50 dark:hover:bg-gray-700 disabled:opacity-50 transition shadow-sm"
          >
            <RefreshCw className={`w-4 h-4 ${loading ? "animate-spin" : ""}`} />
            Refresh
          </button>

          <button
            onClick={handleTriggerBackup}
            disabled={triggering || isRunning}
            className="inline-flex items-center gap-2 px-4 py-2 text-sm font-semibold rounded-lg bg-indigo-600 hover:bg-indigo-700 text-white disabled:opacity-50 transition shadow-sm"
          >
            <Database className="w-4 h-4" />
            {triggering || isRunning ? "Running Backup..." : "Create Backup Now"}
          </button>
        </div>
      </div>

      {/* ── Fetch Error Banner ───────────────────────────────────────────────── */}
      {backupsQuery.isError && (
        <div role="alert" className="p-4 rounded-xl bg-red-50 dark:bg-red-950/40 border border-red-200 dark:border-red-900 flex items-center justify-between gap-3 text-sm text-red-900 dark:text-red-200">
          <span>
            {isAxiosError(backupsQuery.error)
              ? backupsQuery.error.response?.data?.message || "Failed to load database backups."
              : "Failed to load database backups."}
          </span>
          <button
            onClick={() => backupsQuery.refetch()}
            className="px-3 py-1 rounded-md bg-red-100 dark:bg-red-900/50 font-medium hover:bg-red-200 dark:hover:bg-red-900 transition"
          >
            Try again
          </button>
        </div>
      )}

      {/* ── Security Notice Banner ───────────────────────────────────────────── */}
      <div className="p-4 rounded-xl bg-blue-50 dark:bg-blue-950/40 border border-blue-200 dark:border-blue-900 flex items-start gap-3">
        <ShieldCheck className="w-5 h-5 text-blue-600 dark:text-blue-400 flex-shrink-0 mt-0.5" />
        <div className="text-sm text-blue-900 dark:text-blue-200 space-y-1">
          <p className="font-semibold">Confidential Data & Access Controls</p>
          <p className="text-blue-700 dark:text-blue-300">
            Backups contain complete production collections including customer records, orders, and credentials.
            All downloads generate ephemeral 15-minute presigned URLs and are recorded in the security Audit Log.
          </p>
        </div>
      </div>

      {/* ── Status KPI Cards ─────────────────────────────────────────────────── */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        {/* Storage Provider */}
        <div className="bg-white dark:bg-gray-800 rounded-xl p-5 border border-gray-200 dark:border-gray-700 shadow-sm flex items-center justify-between">
          <div>
            <p className="text-xs font-medium text-gray-500 dark:text-gray-400 uppercase tracking-wider">
              Storage Engine
            </p>
            <p className="mt-1 text-lg font-semibold text-gray-900 dark:text-white flex items-center gap-1.5">
              {r2Configured ? "Cloudflare R2" : "Local Disk Only"}
            </p>
            <span
              className={`inline-block mt-2 text-xs font-medium px-2 py-0.5 rounded-full ${
                r2Configured
                  ? "bg-green-100 text-green-800 dark:bg-green-900/40 dark:text-green-300"
                  : "bg-amber-100 text-amber-800 dark:bg-amber-900/40 dark:text-amber-300"
              }`}
            >
              {r2Configured ? "Private Bucket (Isolated)" : "Warning: No Offsite Backup"}
            </span>
          </div>
          <div className="p-3 bg-gray-50 dark:bg-gray-700/50 rounded-lg">
            {r2Configured ? (
              <Cloud className="w-6 h-6 text-indigo-600 dark:text-indigo-400" />
            ) : (
              <HardDrive className="w-6 h-6 text-amber-600 dark:text-amber-400" />
            )}
          </div>
        </div>

        {/* Total Backups */}
        <div className="bg-white dark:bg-gray-800 rounded-xl p-5 border border-gray-200 dark:border-gray-700 shadow-sm flex items-center justify-between">
          <div>
            <p className="text-xs font-medium text-gray-500 dark:text-gray-400 uppercase tracking-wider">
              Retention Mode
            </p>
            <p className="mt-1 text-lg font-semibold text-gray-900 dark:text-white">
              Last {retentionMaxCopies} {retentionMaxCopies === 1 ? "Snapshot" : "Snapshots"}
            </p>
            <p className="mt-2 text-xs text-gray-500 dark:text-gray-400">
              {encryptedEnabled ? "AES-256-GCM encrypted in R2" : "Gzip compressed archive"}
            </p>
          </div>
          <div className="p-3 bg-gray-50 dark:bg-gray-700/50 rounded-lg">
            <Database className="w-6 h-6 text-blue-600 dark:text-blue-400" />
          </div>
        </div>

        {/* Latest Backup */}
        <div className="bg-white dark:bg-gray-800 rounded-xl p-5 border border-gray-200 dark:border-gray-700 shadow-sm flex items-center justify-between">
          <div>
            <p className="text-xs font-medium text-gray-500 dark:text-gray-400 uppercase tracking-wider">
              Latest Snapshot
            </p>
            <p className="mt-1 text-lg font-semibold text-gray-900 dark:text-white">
              {latestBackup ? formatRelativeTime(latestBackup.createdAt) : "None yet"}
            </p>
            <p className="mt-2 text-xs text-gray-500 dark:text-gray-400">
              {latestBackup ? formatBytes(latestBackup.sizeBytes) : "--"}
            </p>
          </div>
          <div className="p-3 bg-gray-50 dark:bg-gray-700/50 rounded-lg">
            <Clock className="w-6 h-6 text-purple-600 dark:text-purple-400" />
          </div>
        </div>

        {/* Backup State */}
        <div className="bg-white dark:bg-gray-800 rounded-xl p-5 border border-gray-200 dark:border-gray-700 shadow-sm flex items-center justify-between">
          <div>
            <p className="text-xs font-medium text-gray-500 dark:text-gray-400 uppercase tracking-wider">
              Engine Status
            </p>
            <p className="mt-1 text-lg font-semibold text-gray-900 dark:text-white flex items-center gap-1.5">
              {isRunning || triggering ? "In Progress" : "Ready / Idle"}
            </p>
            <span
              className={`inline-block mt-2 text-xs font-medium px-2 py-0.5 rounded-full ${
                isRunning || triggering
                  ? "bg-amber-100 text-amber-800 dark:bg-amber-900/40 dark:text-amber-300 animate-pulse"
                  : "bg-green-100 text-green-800 dark:bg-green-900/40 dark:text-green-300"
              }`}
            >
              {isRunning || triggering ? "Lock Active" : "Operational"}
            </span>
          </div>
          <div className="p-3 bg-gray-50 dark:bg-gray-700/50 rounded-lg">
            <CheckCircle2 className="w-6 h-6 text-green-600 dark:text-green-400" />
          </div>
        </div>
      </div>

      {/* ── Recent Failure Alert ─────────────────────────────────────────────── */}
      {recentRuns[0]?.status === "FAILED" && (
        <div className="p-4 rounded-xl bg-red-50 dark:bg-red-950/40 border border-red-200 dark:border-red-900 flex items-start gap-3">
          <AlertTriangle className="w-5 h-5 text-red-600 dark:text-red-400 flex-shrink-0 mt-0.5" />
          <div className="text-sm text-red-900 dark:text-red-200">
            <p className="font-semibold">Latest backup run failed ({recentRuns[0].triggerSource})</p>
            <p className="text-red-700 dark:text-red-300 mt-0.5">{recentRuns[0].errorMessage}</p>
          </div>
        </div>
      )}

      {/* ── Backups Table ────────────────────────────────────────────────────── */}
      <div className="bg-white dark:bg-gray-800 rounded-xl border border-gray-200 dark:border-gray-700 shadow-sm overflow-hidden">
        <div className="px-6 py-4 border-b border-gray-200 dark:border-gray-700 flex items-center justify-between">
          <h2 className="text-base font-semibold text-gray-900 dark:text-white">
            Production Backup Archive History
          </h2>
          <span className="text-xs text-gray-500 dark:text-gray-400">
            Showing {backups.length} snapshots
          </span>
        </div>

        {backupsQuery.isLoading ? (
          <div className="p-12 text-center text-gray-500 dark:text-gray-400">
            <RefreshCw className="w-8 h-8 animate-spin mx-auto mb-3 text-indigo-600" />
            <p>Loading database backups...</p>
          </div>
        ) : backups.length === 0 ? (
          <div className="p-12 text-center text-gray-500 dark:text-gray-400">
            <Database className="w-10 h-10 mx-auto mb-3 text-gray-400" />
            <p className="font-semibold text-gray-700 dark:text-gray-300">No backups found</p>
            <p className="text-sm mt-1">Click &quot;Create Backup Now&quot; to generate the first snapshot.</p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="bg-gray-50 dark:bg-gray-900/50 text-gray-500 dark:text-gray-400 text-xs uppercase tracking-wider border-b border-gray-200 dark:border-gray-700">
                <tr>
                  <th className="px-6 py-3">Snapshot Name</th>
                  <th className="px-6 py-3">Created</th>
                  <th className="px-6 py-3">Size</th>
                  <th className="px-6 py-3">Storage Location</th>
                  <th className="px-6 py-3">SHA-256 Checksum</th>
                  <th className="px-6 py-3 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-200 dark:divide-gray-700">
                {backups.map((b) => (
                  <tr key={b.backupId} className="hover:bg-gray-50 dark:hover:bg-gray-750/50 transition">
                    <td className="px-6 py-4 font-medium text-gray-900 dark:text-white">
                      <div className="flex items-center gap-2">
                        <FileText className="w-4 h-4 text-indigo-500 flex-shrink-0" />
                        <span className="truncate max-w-xs" title={b.filename}>
                          {b.filename}
                        </span>
                      </div>
                      {b.totalDocuments !== undefined && (
                        <p className="text-xs text-gray-500 dark:text-gray-400 mt-0.5">
                          {b.totalDocuments.toLocaleString()} docs across {b.collectionsCount ?? 0} collections
                        </p>
                      )}
                    </td>
                    <td className="px-6 py-4 text-gray-600 dark:text-gray-300">
                      <p>{formatRelativeTime(b.createdAt)}</p>
                      <p className="text-xs text-gray-400" title={b.createdAt}>
                        {new Date(b.createdAt).toLocaleString()}
                      </p>
                    </td>
                    <td className="px-6 py-4 font-mono text-gray-700 dark:text-gray-300">
                      {formatBytes(b.sizeBytes)}
                    </td>
                    <td className="px-6 py-4">
                      {b.storageLocation === "r2" ? (
                        <span className="inline-flex items-center gap-1.5 px-2.5 py-1 text-xs font-semibold rounded-full bg-indigo-50 text-indigo-700 dark:bg-indigo-950/60 dark:text-indigo-300 border border-indigo-200 dark:border-indigo-800">
                          <Lock className="w-3 h-3 text-indigo-500" />
                          Cloudflare R2
                        </span>
                      ) : (
                        <span className="inline-flex items-center gap-1.5 px-2.5 py-1 text-xs font-semibold rounded-full bg-gray-100 text-gray-700 dark:bg-gray-700 dark:text-gray-300">
                          <HardDrive className="w-3 h-3 text-gray-500" />
                          Local Disk
                        </span>
                      )}
                    </td>
                    <td className="px-6 py-4">
                      {b.sha256 ? (
                        <div className="flex items-center gap-1.5">
                          <span
                            className="font-mono text-xs text-gray-600 dark:text-gray-400 bg-gray-100 dark:bg-gray-700 px-2 py-0.5 rounded cursor-pointer"
                            title={b.sha256}
                            onClick={() => copyToClipboard(b.sha256!)}
                          >
                            {b.sha256.substring(0, 10)}...{b.sha256.substring(b.sha256.length - 6)}
                          </span>
                          <button
                            onClick={() => copyToClipboard(b.sha256!)}
                            className="text-gray-400 hover:text-gray-600 dark:hover:text-gray-200 transition"
                            title="Copy SHA-256 checksum"
                          >
                            {copiedHash === b.sha256 ? (
                              <Check className="w-3.5 h-3.5 text-green-500" />
                            ) : (
                              <Copy className="w-3.5 h-3.5" />
                            )}
                          </button>
                        </div>
                      ) : (
                        <span className="text-xs text-gray-400">Unavailable</span>
                      )}
                    </td>
                    <td className="px-6 py-4 text-right space-x-2">
                      <button
                        onClick={() => handleInspectManifest(b.backupId)}
                        disabled={loadingManifest}
                        className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium rounded border border-gray-300 dark:border-gray-600 bg-white dark:bg-gray-700 text-gray-700 dark:text-gray-200 hover:bg-gray-50 dark:hover:bg-gray-600 disabled:opacity-50 transition"
                      >
                        <Info className="w-3.5 h-3.5" />
                        Manifest
                      </button>

                      {b.storageLocation === "r2" && (
                        <button
                          onClick={() => handleDownload(b.backupId)}
                          disabled={downloadingId === b.backupId}
                          className="inline-flex items-center gap-1 px-3 py-1.5 text-xs font-semibold rounded bg-indigo-600 hover:bg-indigo-700 text-white disabled:opacity-50 transition shadow-sm"
                        >
                          <Download className={`w-3.5 h-3.5 ${downloadingId === b.backupId ? "animate-bounce" : ""}`} />
                          {downloadingId === b.backupId ? "Generating URL..." : "Download"}
                        </button>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* ── Manifest Modal / Dialog ────────────────────────────────────────── */}
      {selectedManifest && (
        <div className="fixed inset-0 z-50 bg-black/50 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="bg-white dark:bg-gray-800 rounded-2xl max-w-2xl w-full max-h-[85vh] flex flex-col shadow-2xl border border-gray-200 dark:border-gray-700">
            <div className="p-5 border-b border-gray-200 dark:border-gray-700 flex items-center justify-between">
              <div>
                <h3 className="text-lg font-bold text-gray-900 dark:text-white">
                  Backup Manifest Details
                </h3>
                <p className="text-xs text-gray-500 font-mono mt-0.5">
                  {selectedManifest.filename}
                </p>
              </div>
              <button
                onClick={() => setSelectedManifest(null)}
                className="text-gray-400 hover:text-gray-600 dark:hover:text-gray-200 p-1"
              >
                ✕
              </button>
            </div>

            <div className="p-6 overflow-y-auto space-y-4 text-sm">
              <div className="grid grid-cols-2 gap-4 bg-gray-50 dark:bg-gray-900/50 p-4 rounded-xl">
                <div>
                  <span className="text-xs text-gray-400 uppercase">Source Database</span>
                  <p className="font-semibold text-gray-900 dark:text-white">{selectedManifest.sourceDb}</p>
                </div>
                <div>
                  <span className="text-xs text-gray-400 uppercase">Format Version</span>
                  <p className="font-semibold text-gray-900 dark:text-white">v{selectedManifest.formatVersion}</p>
                </div>
                <div>
                  <span className="text-xs text-gray-400 uppercase">Total Documents</span>
                  <p className="font-semibold text-gray-900 dark:text-white">{selectedManifest.totalDocuments.toLocaleString()}</p>
                </div>
                <div>
                  <span className="text-xs text-gray-400 uppercase">Archive Size</span>
                  <p className="font-semibold text-gray-900 dark:text-white">{formatBytes(selectedManifest.fileSizeBytes)}</p>
                </div>
              </div>

              <div>
                <span className="text-xs text-gray-400 uppercase block mb-1">SHA-256 Digest</span>
                <p className="font-mono text-xs bg-gray-100 dark:bg-gray-900 p-2.5 rounded-lg break-all text-gray-700 dark:text-gray-300">
                  {selectedManifest.sha256}
                </p>
              </div>

              <div>
                <span className="text-xs text-gray-400 uppercase block mb-2">Captured Collections & Indexes</span>
                <div className="border border-gray-200 dark:border-gray-700 rounded-lg overflow-hidden max-h-56 overflow-y-auto">
                  <table className="w-full text-left text-xs">
                    <thead className="bg-gray-50 dark:bg-gray-900 text-gray-500">
                      <tr>
                        <th className="px-4 py-2">Collection</th>
                        <th className="px-4 py-2">Documents</th>
                        <th className="px-4 py-2">Indexes</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-gray-200 dark:divide-gray-800">
                      {selectedManifest.collections?.map((col) => (
                        <tr key={col.name}>
                          <td className="px-4 py-1.5 font-medium">{col.name}</td>
                          <td className="px-4 py-1.5 text-gray-600 dark:text-gray-300">{col.documentCount.toLocaleString()}</td>
                          <td className="px-4 py-1.5 text-indigo-600 dark:text-indigo-400 font-semibold">{col.indexCount}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            </div>

            <div className="p-4 border-t border-gray-200 dark:border-gray-700 flex justify-end">
              <button
                onClick={() => setSelectedManifest(null)}
                className="px-4 py-2 text-sm font-semibold rounded-lg bg-gray-200 dark:bg-gray-700 text-gray-800 dark:text-gray-200 hover:bg-gray-300 dark:hover:bg-gray-600 transition"
              >
                Close
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
