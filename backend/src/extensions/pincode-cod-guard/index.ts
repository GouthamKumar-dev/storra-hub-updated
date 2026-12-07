// backend/src/extensions/pincode-cod-guard/index.ts
import { StorraExtension } from "../../core/types";
import { hooks } from "../../core/hooks";
import { recordExtensionEvent } from "../../core/extensionEvents";
import logger from "../../utils/logger";
import {
  evaluatePincodeServiceability,
  getPincodeCodGuardConfig,
  PINCODE_GUARD_EXTENSION_ID,
} from "./config";
import pincodeGuardRouter from "./routes";

export const PincodeCodGuardExtension: StorraExtension = {
  id: PINCODE_GUARD_EXTENSION_ID,
  name: "Pincode SLA & COD Guard",
  version: "1.0.0",
  description: "Displays delivery ETA estimator on product pages and enforces pincode serviceability / COD rules",
  mountPath: "/api/extensions/pincode-cod-guard",
  router: pincodeGuardRouter,

  init: async () => {
    logger.info("[Pincode SLA & COD Guard] Extension initialized.");

    hooks.on("checkout:validate", PINCODE_GUARD_EXTENSION_ID, async ({ shippingAddress, paymentMethod, finalAmount }) => {
      const zip = String(shippingAddress?.zipCode || shippingAddress?.pincode || "").trim();
      if (!zip) return;
      const config = await getPincodeCodGuardConfig();
      const check = evaluatePincodeServiceability(zip, config, finalAmount);

      if (!check.serviceable) {
        await recordExtensionEvent({
          extensionId: PINCODE_GUARD_EXTENSION_ID,
          eventType: "PINCODE_BLOCKED",
          status: "ERROR",
          summary: check.reason || `Blocked pincode ${zip} at checkout`,
          externalRef: zip,
        });
      } else if (String(paymentMethod || "").toUpperCase() === "POD" && !check.codAvailable) {
        await recordExtensionEvent({
          extensionId: PINCODE_GUARD_EXTENSION_ID,
          eventType: "COD_RULE_TRIGGERED",
          status: "SKIPPED",
          summary: check.reason || `COD restricted for pincode ${zip}`,
          externalRef: zip,
        });
      }
    });
  },
};

export default PincodeCodGuardExtension;
