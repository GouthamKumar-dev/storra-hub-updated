// backend/src/core/types.ts
// Core extension and plugin system interfaces

import { Router } from "express";

export interface ExtensionContext {
  storeId?: string;
  config?: Record<string, any>;
}

export type HookHandler<T = any> = (payload: T) => Promise<void> | void;

export interface StorraExtension {
  readonly id: string;
  readonly name: string;
  readonly version: string;
  readonly description?: string;
  /** Optional Express router auto-mounted under `/api/extensions/${id}` (or `mountPath`). */
  readonly mountPath?: string;
  readonly router?: Router;
  init: (ctx: ExtensionContext) => Promise<void> | void;
}
