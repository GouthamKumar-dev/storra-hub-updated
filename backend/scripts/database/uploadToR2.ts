// scripts/database/uploadToR2.ts
// CLI wrapper for Cloudflare R2 backup archival and retention
import "dotenv/config";
import fs from "fs";
import path from "path";
import {
  uploadBackupToR2,
  pruneR2Backups,
  getBackupDirectory,
  isBackupArchiveFilename,
} from "../../src/services/databaseBackup.service";

export { uploadBackupToR2, pruneR2Backups };

const getArg = (name: string): string | undefined => {
  const prefix = `--${name}=`;
  const arg = process.argv.find((a) => a.startsWith(prefix));
  return arg ? arg.slice(prefix.length) : undefined;
};

if (require.main === module) {
  const archiveArg = getArg("archive");
  const latestFlag = process.argv.includes("--latest");

  let targetPath = archiveArg;

  if (latestFlag || !targetPath) {
    const backupDir = getBackupDirectory();
    if (fs.existsSync(backupDir)) {
      const files = fs
        .readdirSync(backupDir)
        .filter((f) => isBackupArchiveFilename(f))
        .map((f) => ({ name: f, time: fs.statSync(path.join(backupDir, f)).mtimeMs }))
        .sort((a, b) => b.time - a.mtime);

      if (files.length > 0) {
        targetPath = path.join(backupDir, files[0].name);
      }
    }
  }

  if (!targetPath) {
    console.error("❌ No backup archive specified and no local backup found. Use --archive=<path> or --latest.");
    process.exit(1);
  }

  uploadBackupToR2(targetPath)
    .then((res) => {
      console.log(`\n🎉 Backup successfully uploaded to private Cloudflare R2.`);
      console.log(`   R2 Key: ${res.archiveKey}`);
      console.log(`   SHA-256: ${res.sha256}`);
    })
    .catch((err) => {
      console.error("❌ Upload failed:", err.message ?? err);
      process.exit(1);
    });
}
