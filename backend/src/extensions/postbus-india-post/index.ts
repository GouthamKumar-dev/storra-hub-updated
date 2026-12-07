// backend/src/extensions/postbus-india-post/index.ts
// PostBus India Post Merchant API v1 Extension Module
// Self-contained module: executes ONLY when 'postbus-india-post' is enabled.

import { StorraExtension } from "../../core/types";
import { hooks } from "../../core/hooks";
import { isFeatureEnabled } from "../../config/features";
import logger from "../../utils/logger";
import { getPostBusConfig, POSTBUS_EXTENSION_ID } from "./config";
import { bookOrderOnPostBus, syncOrderToPostBus } from "./service";
import postbusRouter from "./routes";

export const PostBusExtension: StorraExtension = {
  id: POSTBUS_EXTENSION_ID,
  name: "PostBus India Post Shipping",
  version: "1.0.0",
  description: "India Post shipping automation via PostBus Merchant API v1 (orders, async booking, labels, signed tracking webhooks)",
  mountPath: "/api/extensions/postbus",
  router: postbusRouter,

  init: async () => {
    logger.info("[PostBus India Post] Extension initialized.");

    hooks.on("order:confirmed", POSTBUS_EXTENSION_ID, async ({ orderId }) => {
      try {
        const featureActive = await isFeatureEnabled("FEATURE_POSTBUS_SHIPPING");
        const config = await getPostBusConfig();

        if (!featureActive && !config.apiKey) return;
        if (!config.autoSyncOnConfirm || !config.apiKey) return;

        await syncOrderToPostBus(String(orderId));
        if (config.autoBookOnConfirm) {
          await bookOrderOnPostBus(String(orderId));
        }
        logger.info(`[PostBus India Post] Synced order #${orderId} via order:confirmed hook.`);
      } catch (err: any) {
        logger.error(`[PostBus India Post] Failed on order #${orderId}: ${err?.message || err}`);
      }
    });
  },
};

export default PostBusExtension;
