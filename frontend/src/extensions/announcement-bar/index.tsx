// frontend/src/extensions/announcement-bar/index.tsx
import React from "react";
import { ExtensionFrontendDefinition } from "../registry";
import AnnouncementBarBanner from "./AnnouncementBarBanner";

export const AnnouncementBarExtensionFrontend: ExtensionFrontendDefinition = {
  id: "announcement-bar",
  name: "Announcement & Promo Bar",
  getSlots: () => ({
    "storefront:top-bar": <AnnouncementBarBanner />,
  }),
};

export default AnnouncementBarExtensionFrontend;
