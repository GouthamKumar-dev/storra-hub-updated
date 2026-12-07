// frontend/src/extensions/pincode-cod-guard/index.tsx
import React from "react";
import { ExtensionFrontendDefinition } from "../registry";
import { CheckoutPincodeNoticeWidget, ProductPincodeCheckerWidget } from "./PincodeCheckerWidget";

export const PincodeCodGuardExtensionFrontend: ExtensionFrontendDefinition = {
  id: "pincode-cod-guard",
  name: "Pincode SLA & COD Guard",
  getSlots: () => ({
    "product:details:extra": <ProductPincodeCheckerWidget />,
    "checkout:custom-fields": <CheckoutPincodeNoticeWidget />,
  }),
};

export default PincodeCodGuardExtensionFrontend;
