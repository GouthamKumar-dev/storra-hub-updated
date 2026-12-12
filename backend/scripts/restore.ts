// scripts/restore.ts
// CLI wrapper for database restore engine
import "dotenv/config";
import { runRestore, calculateFileSha256 } from "../src/services/databaseBackup.service";

export { runRestore, calculateFileSha256 };

const getArg = (name: string): string | undefined => {
  const prefix = `--${name}=`;
  const arg = process.argv.find((a) => a.startsWith(prefix));
  return arg ? arg.slice(prefix.length) : undefined;
};

if (require.main === module) {
  const archivePath = getArg("archive");
  const targetUri = getArg("uri");
  const checksum = getArg("checksum");
  const encryptionKey = getArg("encryption-key");
  const confirmProduction = process.argv.includes("--confirm-production");

  if (getArg("source-db")) {
    console.warn("⚠ --source-db is no longer needed (no namespace remap in this format) — ignored.");
  }

  if (!archivePath) {
    console.error("❌ --archive=<path> is required.");
    process.exit(1);
  }

  if (!targetUri) {
    console.error("❌ --uri=<mongo_connection_string> is required.");
    process.exit(1);
  }

  runRestore(archivePath, targetUri, {
    allowProduction: confirmProduction,
    expectedSha256: checksum,
    encryptionKey,
  }).catch((err) => {
    console.error("❌ Restore failed:", err.message ?? err);
    process.exit(1);
  });
}
