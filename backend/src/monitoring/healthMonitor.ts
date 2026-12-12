// src/monitoring/healthMonitor.ts
// Polls system health on an interval and alerts Super Admins — in-app notification +
// email — only on a STATUS TRANSITION (healthy → unhealthy/degraded, or back to
// healthy), not on every poll. Edge-triggered so a prolonged outage sends one alert and
// one recovery notice, not a new alert every 5 minutes for as long as it's down.

import { computeSystemHealth, type HealthStatus } from "./health";
import { BackupRun } from "../models/mongoose";
import { getSuperAdminRecipients } from "../utils/notificationRecipients";
import { sendNotification } from "../services/notification.service";
import { sendEmail } from "../services/email.service";
import { healthAlertEmailPayload } from "../config/mailer";
import { env } from "../config/env";
import logger from "../utils/logger";

const CHECK_INTERVAL_MS = 5 * 60 * 1000; // 5 minutes
const MISSED_BACKUP_THRESHOLD_MS = 28 * 60 * 60 * 1000; // 28 hours

let lastStatus: HealthStatus = "healthy";
let lastBackupAlertState: string = "ok";
let intervalHandle: ReturnType<typeof setInterval> | null = null;
let startupHandle: ReturnType<typeof setTimeout> | null = null;
let checking = false;

const alertSuperAdmins = async (subject: string, message: string) => {
  const [notifications, email] = await Promise.allSettled([
    (async () => {
      const recipients = await getSuperAdminRecipients();
      await Promise.all(recipients.map((recipientId) => sendNotification({ message, type: "GENERAL", recipientId })));
    })(),
    sendEmail({
      to: env.EMAIL_USER,
      ...healthAlertEmailPayload(`[System Alert] ${subject}`, message),
    }),
  ]);
  if (notifications.status === "rejected") logger.error("healthMonitor: failed to send in-app alert", notifications.reason);
  if (email.status === "rejected") logger.error("healthMonitor: failed to send email alert", email.reason);
};

const checkOnce = async () => {
  if (checking) return;
  checking = true;
  try {
    const health = await computeSystemHealth();

    if (health.status !== lastStatus) {
      if (health.status !== "healthy") {
        const summary = health.issues.join("; ") || "Unknown issue";
        logger.warn(`System health transitioned to ${health.status}: ${summary}`);
        await alertSuperAdmins(
          `System status is now ${health.status.toUpperCase()}`,
          `Issues detected: ${summary}`,
        );
      } else {
        logger.info(`System health recovered (was ${lastStatus}, now healthy)`);
        await alertSuperAdmins("System recovered", "All systems are healthy again.");
      }
      lastStatus = health.status;
    }

    // Also monitor missed / failed database backups without flagging process HTTP /health unhealthy
    if (health.database.status === "connected") {
      const [latestRun, latestCompleted] = await Promise.all([
        BackupRun.findOne().sort({ startedAt: -1 }).lean(),
        BackupRun.findOne({ status: "COMPLETED" }).sort({ finishedAt: -1, startedAt: -1 }).lean(),
      ]);

      let nextBackupAlertState = "ok";
      if (latestRun?.status === "FAILED") {
        nextBackupAlertState = `failed:${latestRun.backupId}`;
        if (lastBackupAlertState !== nextBackupAlertState) {
          await alertSuperAdmins(
            "Database Backup Failed",
            `Latest database backup (${latestRun.triggerSource}) failed: ${latestRun.errorMessage || "Unknown error"}`,
          );
        }
      } else if (latestCompleted) {
        const lastTime = (latestCompleted.finishedAt ?? latestCompleted.startedAt).getTime();
        const ageMs = Date.now() - lastTime;
        if (ageMs > MISSED_BACKUP_THRESHOLD_MS) {
          const hours = Math.round(ageMs / (60 * 60 * 1000));
          nextBackupAlertState = "missed";
          if (lastBackupAlertState !== "missed") {
            await alertSuperAdmins(
              "Missed Scheduled Database Backup",
              `No completed database backup recorded in the last ${hours} hours (threshold: 28h). Check host cron / backup logs.`,
            );
          }
        }
      }
      lastBackupAlertState = nextBackupAlertState;
    }
  } catch (err) {
    logger.error("healthMonitor: check failed", err);
  } finally {
    checking = false;
  }
};

export const startHealthMonitor = (): void => {
  if (intervalHandle) return;
  intervalHandle = setInterval(checkOnce, CHECK_INTERVAL_MS);
  // Run one check shortly after boot too, so a bad deploy is caught quickly rather than
  // waiting a full interval — not immediately, to give Mongo a moment to settle.
  startupHandle = setTimeout(() => {
    startupHandle = null;
    void checkOnce();
  }, 15_000);
  logger.info(`✅ Health monitor started (checking every ${CHECK_INTERVAL_MS / 60000} min)`);
};

export const stopHealthMonitor = (): void => {
  if (startupHandle) {
    clearTimeout(startupHandle);
    startupHandle = null;
  }
  if (intervalHandle) {
    clearInterval(intervalHandle);
    intervalHandle = null;
  }
};
