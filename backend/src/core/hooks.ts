// backend/src/core/hooks.ts
// Fault-isolated lifecycle event hook registry with timeout circuit breakers.
// Guarantees zero blast radius: an extension hook failure logs an error but NEVER
// aborts a core user transaction or crashes the server.

import logger from "../utils/logger";
import { HookHandler } from "./types";

interface RegisteredHook {
  extensionId: string;
  handler: HookHandler;
}

export class SafeHookRegistry {
  private listeners: Map<string, RegisteredHook[]> = new Map();
  private activeExtensions: Set<string> = new Set();

  /**
   * Sets the currently active extension IDs for this store instance.
   * Called during server boot by extensionLoader.
   */
  setActiveExtensions(extensionIds: string[]): void {
    this.activeExtensions = new Set(extensionIds.map((id) => id.trim().toLowerCase()).filter(Boolean));
  }

  /**
   * Returns true if the given extension is active on this store instance.
   */
  isExtensionActive(extensionId: string): boolean {
    return this.activeExtensions.has(extensionId.trim().toLowerCase());
  }

  /**
   * Dynamically activates or deactivates a runtime extension (e.g., toggled in settings).
   */
  setExtensionActive(extensionId: string, active: boolean): void {
    const normalized = extensionId.trim().toLowerCase();
    if (!normalized) return;
    if (active) this.activeExtensions.add(normalized);
    else this.activeExtensions.delete(normalized);
  }

  /**
   * Register a listener for a lifecycle event.
   * Scoped to a specific extensionId so it only executes when that extension is active.
   */
  on<T = any>(event: string, extensionId: string, handler: HookHandler<T>): void {
    const list = this.listeners.get(event) ?? [];
    list.push({ extensionId, handler });
    this.listeners.set(event, list);
  }

  /**
   * Fires hooks asynchronously with isolated fault containment.
   * - Only executes if the client's store has this extension active.
   * - Enforces an 8-second timeout circuit breaker per hook.
   * - Catches all unhandled exceptions so core execution is NEVER blocked or aborted.
   */
  async triggerSafe<T = any>(event: string, payload: T): Promise<void> {
    const handlers = this.listeners.get(event) ?? [];
    if (handlers.length === 0) return;

    for (const { extensionId, handler } of handlers) {
      // Inactive extensions cost 0 execution time
      if (!this.activeExtensions.has(extensionId) && extensionId !== "core") {
        continue;
      }

      // Execute safely without blocking core response
      void (async () => {
        let timerId: NodeJS.Timeout | undefined;
        try {
          await Promise.race([
            Promise.resolve(handler(payload)),
            new Promise((_, reject) => {
              timerId = setTimeout(
                () => reject(new Error(`Timeout: Hook [${event}] in extension [${extensionId}] exceeded 8000ms`)),
                8000
              );
            }),
          ]);
        } catch (err: any) {
          logger.error(`[SafeHook Error] Failed executing hook '${event}' in extension '${extensionId}':`, {
            error: err?.message || err,
            stack: err?.stack,
          });
          // Deliberately contained — never bubble up to abort core order/payment!
        } finally {
          if (timerId) clearTimeout(timerId);
        }
      })();
    }
  }

  /**
   * Synchronous hook trigger when caller explicitly needs to await all results (e.g., pre-validation).
   * Still fault-isolated so an individual extension error doesn't tear down the node process.
   */
  async triggerSync<T = any>(event: string, payload: T): Promise<void> {
    const handlers = this.listeners.get(event) ?? [];
    for (const { extensionId, handler } of handlers) {
      if (!this.activeExtensions.has(extensionId) && extensionId !== "core") {
        continue;
      }
      let timerId: NodeJS.Timeout | undefined;
      try {
        await Promise.race([
          Promise.resolve(handler(payload)),
          new Promise((_, reject) => {
            timerId = setTimeout(
              () => reject(new Error(`Timeout: Sync hook [${event}] in extension [${extensionId}] exceeded 5000ms`)),
              5000
            );
          }),
        ]);
      } catch (err: any) {
        logger.error(`[SafeHook Sync Error] in extension '${extensionId}' on '${event}':`, err);
      } finally {
        if (timerId) clearTimeout(timerId);
      }
    }
  }
}

export const hooks = new SafeHookRegistry();
