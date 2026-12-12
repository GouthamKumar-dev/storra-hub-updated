// scripts/backup.ts
// CLI wrapper for database backup engine
import "dotenv/config";
import { runBackupDetailed, runBackup } from "../src/services/databaseBackup.service";

export { runBackupDetailed, runBackup };

if (require.main === module) {
  runBackupDetailed()
    .then((res) => {
      console.log(
        `\n⚠ This backup is on local disk (${res.archivePath}). ` +
          `\n  Run "npm run backup:upload" to store in private off-box cloud storage (Cloudflare R2).`,
      );
    })
    .catch((err) => {
      console.error("❌ Backup failed:", err.message ?? err);
      process.exit(1);
    });
}
