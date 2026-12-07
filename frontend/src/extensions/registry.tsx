// frontend/src/extensions/registry.tsx
// Central frontend extension registry.
// Aggregates pluggable UI slot components based on VITE_ENABLED_EXTENSIONS.

import React, { ReactNode } from "react";
import { B2bTaxInvoiceExtensionFrontend } from "./b2b-tax-invoice";
import { WhatsappBusinessExtensionFrontend } from "./whatsapp-business";
import { PostBusExtensionFrontend } from "./postbus-india-post";
import { AnnouncementBarExtensionFrontend } from "./announcement-bar";
import { PincodeCodGuardExtensionFrontend } from "./pincode-cod-guard";
import { GiftOrderNotesExtensionFrontend } from "./gift-order-notes";

export type SlotMap = Record<string, ReactNode>;

export interface ExtensionFrontendDefinition {
  id: string;
  name: string;
  getSlots: () => SlotMap;
}

/**
 * Registry of all available frontend extensions in the codebase.
 * The `make:extension` scaffolding tool registers new extensions here automatically.
 */
export const FRONTEND_EXTENSION_REGISTRY: Record<string, ExtensionFrontendDefinition> = {};

/**
 * Helper to register a frontend extension module dynamically.
 */
export const registerFrontendExtension = (ext: ExtensionFrontendDefinition): void => {
  FRONTEND_EXTENSION_REGISTRY[ext.id] = ext;
};

/**
 * Parses comma-separated or array extension lists cleanly.
 */
export const parseExtensionIds = (raw?: string | string[] | null): string[] => {
  if (!raw) return [];
  const items = Array.isArray(raw) ? raw : String(raw).split(",");
  return items.map((s) => String(s).trim().toLowerCase()).filter(Boolean);
};

/**
 * Returns the merged slots of active extensions from runtime server settings.
 * Build-time settings are used only when no runtime list is available.
 * Supports multiple extensions injecting into the same slot concurrently.
 */
export const getActiveExtensionSlots = (
  runtimeEnabledIds?: string[]
): Record<string, ReactNode[]> => {
  const buildIds = parseExtensionIds((import.meta as any).env?.VITE_ENABLED_EXTENSIONS as string);
  const activeIds = Array.from(new Set(runtimeEnabledIds === undefined ? buildIds : parseExtensionIds(runtimeEnabledIds)));

  const merged: Record<string, ReactNode[]> = {};
  for (const id of activeIds) {
    const ext = FRONTEND_EXTENSION_REGISTRY[id];
    if (ext) {
      try {
        const slots = ext.getSlots();
        for (const [slotName, node] of Object.entries(slots)) {
          if (!merged[slotName]) merged[slotName] = [];
          merged[slotName].push(
            <React.Fragment key={`${id}-${slotName}`}>{node}</React.Fragment>
          );
        }
      } catch (err) {
        console.error(`Failed to load slots for extension [${id}]:`, err);
      }
    }
  }
  return merged;
};

registerFrontendExtension(B2bTaxInvoiceExtensionFrontend);

registerFrontendExtension(WhatsappBusinessExtensionFrontend);

registerFrontendExtension(PostBusExtensionFrontend);

registerFrontendExtension(AnnouncementBarExtensionFrontend);

registerFrontendExtension(PincodeCodGuardExtensionFrontend);

registerFrontendExtension(GiftOrderNotesExtensionFrontend);
