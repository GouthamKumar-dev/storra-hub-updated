// backend/src/extensions/announcement-bar/index.ts
import { StorraExtension } from "../../core/types";
import logger from "../../utils/logger";
import { ANNOUNCEMENT_EXTENSION_ID } from "./config";
import announcementRouter from "./routes";

export const AnnouncementBarExtension: StorraExtension = {
  id: ANNOUNCEMENT_EXTENSION_ID,
  name: "Announcement & Promo Bar",
  version: "1.0.0",
  description: "Storefront top promo strip with optional countdown timer, copyable coupon code, and CTA link",
  mountPath: "/api/extensions/announcement-bar",
  router: announcementRouter,

  init: async () => {
    logger.info("[Announcement Bar] Extension initialized.");
  },
};

export default AnnouncementBarExtension;
