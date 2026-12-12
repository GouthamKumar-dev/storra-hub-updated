// scripts/backupAndUpload.ts
//
// Automated backup orchestration script (CLI / Hosting-level OS Cron entrypoint):
// 1. Connects to store MongoDB and acquires the distributed BackupLock lease.
// 2. Streams compressed (and optionally AES-256-GCM encrypted) backup with SHA-256 & index capture.
// 3. Uploads backup & manifest via multipart stream to the store's isolated Cloudflare R2 bucket/prefix.
// 4. Applies remote (default 7 copies) and local (default 0 once uploaded) retention policies.
//
// Usage:
//   npm run backup:upload
//   npx tsx scripts/backupAndUpload.ts --require-r2 --skip-if-completed

import "dotenv/config";
import { connectDB, disconnectDB } from "../src/config/database";
import { BackupService } from "../src/services/backup.service";
import { isBackupStorageConfigured } from "../src/config/backupStorage";

export async function backupAndUpload(): Promise<void> {
  const requireR2 = process.argv.includes("--require-r2");
  const skipIfCompleted = process.argv.includes("--skip-if-completed");

  console.log("===============================================================");
  console.log("       STORRA DATABASE BACKUP & R2 UPLOAD PIPELINE             ");
  console.log("===============================================================\n");

  if (requireR2 && !isBackupStorageConfigured()) {
    throw new Error(
      "Dedicated Cloudflare R2 backup storage is not configured (--require-r2 is set). " +
        "Ensure BACKUP_R2_* variables are set and BACKUP_R2_BUCKET_NAME differs from R2_BUCKET_NAME.",
    );
  }

  await connectDB();
  try {
    if (skipIfCompleted && (await BackupService.hasCompletedForWindow())) {
      console.log("✅ Backup already completed for today's window (--skip-if-completed). Exiting cleanly.");
      return;
    }

    if (await BackupService.isRunningAsync()) {
      console.warn("⚠ Another backup process currently holds the distributed lock. Skipping cleanly.");
      return;
    }

    const result = await BackupService.triggerBackup("host_cron", "127.0.0.1", "host_cron");
    console.log("\n===============================================================");
    console.log("✅ BACKUP & OFFSITE REPLICATION COMPLETE");
    console.log(`   Filename:  ${result.filename}`);
    console.log(`   Encrypted: ${result.encrypted ? "Yes (AES-256-GCM)" : "No"}`);
    console.log(`   Prefix:    ${result.storePrefix}`);
    console.log(`   SHA-256:   ${result.sha256}`);
    console.log(`   R2 Active: ${isBackupStorageConfigured() ? "Yes" : "No (Local Disk Only)"}`);
    console.log(`   Size:      ${(result.fileSizeBytes / 1024 / 1024).toFixed(2)} MB`);
    console.log("===============================================================\n");
  } finally {
    await disconnectDB();
  }
}

if (require.main === module) {
  backupAndUpload().catch((err) => {
    console.error("\n❌ Backup pipeline failed:", err.message ?? err);
    process.exit(1);
  });
}
