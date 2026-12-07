// backend/src/middleware/featureGate.middleware.ts
// Route protection middleware driven by Storra's Feature Matrix.
// Blocks access to endpoints if the corresponding feature is disabled for this store.

import { Request, Response, NextFunction } from "express";
import { FEATURE_REGISTRY, FeatureKey, isFeatureEnabled } from "../config/features";

export const requireFeature = (featureKey: FeatureKey) => {
  return async (_req: Request, res: Response, next: NextFunction): Promise<void> => {
    const meta = FEATURE_REGISTRY[featureKey];
    const isEnabled = await isFeatureEnabled(featureKey);

    if (!isEnabled) {
      res.status(403).json({
        error: "FEATURE_DISABLED",
        feature: featureKey,
        message: `The feature '${meta ? meta.name : featureKey}' is currently disabled for this store.`,
      });
      return;
    }

    next();
  };
};
