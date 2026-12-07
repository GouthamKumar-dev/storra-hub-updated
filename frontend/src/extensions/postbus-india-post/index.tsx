// frontend/src/extensions/postbus-india-post/index.tsx
// PostBus India Post Frontend Extension Definition

import React from "react";
import { ExtensionFrontendDefinition } from "../registry";
import PostBusCheckoutBanner from "./PostBusCheckoutBanner";
import PostBusOrderActions from "./PostBusOrderActions";

export const PostBusExtensionFrontend: ExtensionFrontendDefinition = {
  id: "postbus-india-post",
  name: "PostBus India Post Shipping",
  getSlots: () => ({
    "checkout:custom-fields": <PostBusCheckoutBanner />,
    "admin:order-actions": <PostBusOrderActions />,
  }),
};

export default PostBusExtensionFrontend;
