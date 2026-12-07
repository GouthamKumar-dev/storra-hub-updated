// backend/src/extensions/sample-custom-alerts/index.ts
// Example extension demonstrating zero-blast-radius client customization.
// Only executes when 'sample-custom-alerts' is listed in ENABLED_EXTENSIONS.

import { StorraExtension } from "../../core/types";
import { hooks } from "../../core/hooks";
import logger from "../../utils/logger";

export const SampleAlertsExtension: StorraExtension = {
  id: "sample-custom-alerts",
  name: "Sample Client Custom Notifications",
  version: "1.0.0",
  description: "Example custom client module demonstrating safe hook registration",

  init: async () => {
    // Register to order:confirmed event with safe fault containment
    hooks.on("order:confirmed", "sample-custom-alerts", async ({ orderId, paymentMethod }) => {
      logger.info(`[SampleAlertsExtension] Bespoke client action triggered for order #${orderId} (${paymentMethod})`);
      // Custom client API calls (e.g. ERP sync, WhatsApp, custom courier webhook) go here.
      // Even if this code throws an unhandled error, the customer's core order is NOT affected.
    });
  },
};
