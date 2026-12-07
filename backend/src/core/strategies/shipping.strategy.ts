// backend/src/core/strategies/shipping.strategy.ts
// Strategy pattern adapter interface for divergent client shipping calculations.
// Allows custom shipping algorithms (Distance, Flat Rate, Free over Threshold, Third-party Carrier)
// to plug in without modifying order.controller.ts or address.controller.ts.

import { calculateShippingWithConfig, ShippingConfig } from "../../services/shipping.service";
import { getWarehouseCoords, getShippingConfigFromDB } from "../../utils/warehouseSettings";
import { AppSetting } from "../../models/mongoose";
import logger from "../../utils/logger";

export interface ShippingCalculationParams {
  latitude?: number | null;
  longitude?: number | null;
  country?: string;
  state?: string;
  city?: string;
  zipCode?: string;
  orderSubtotal?: number;
  paymentMethod?: "ONLINE" | "COD" | "QR";
  shippingConfig?: ShippingConfig;
  warehouseLat?: number;
  warehouseLng?: number;
}

export interface ShippingCalculationResult {
  shippingCharge: number;
  distanceKm?: number;
  providerName: string;
  strategyId: string;
  label?: string;
  type?: string;
}

export interface IShippingStrategy {
  readonly id: string;
  readonly name: string;
  readonly description: string;
  calculateShipping(params: ShippingCalculationParams): Promise<ShippingCalculationResult>;
}

/**
 * 1. Standard Pincode & Warehouse Distance Strategy (Default Core Strategy)
 * Uses warehouse GPS coords, state flat rates, district overrides, and pincode centroids.
 */
export class StandardPincodeShippingStrategy implements IShippingStrategy {
  readonly id = "pincode_distance";
  readonly name = "Pincode & Distance Based Shipping";
  readonly description = "Calculates shipping fees based on customer pincode, state/district rates, and warehouse GPS distance.";

  async calculateShipping(params: ShippingCalculationParams): Promise<ShippingCalculationResult> {
    const warehouseLat = params.warehouseLat ?? 9.9312;
    const warehouseLng = params.warehouseLng ?? 76.2673;
    const config = params.shippingConfig!;

    const result = await calculateShippingWithConfig(
      params.latitude ?? 0,
      params.longitude ?? 0,
      params.country || "India",
      params.state || "",
      params.city || "",
      params.zipCode || "",
      config,
      warehouseLat,
      warehouseLng
    );

    return {
      shippingCharge: result.shippingCharge,
      distanceKm: result.distanceKm,
      providerName: "Standard Logistics",
      strategyId: this.id,
      label: result.label,
      type: result.type,
    };
  }
}

/**
 * 2. Flat-Rate Shipping Strategy
 * Charges a uniform flat delivery fee across all orders, regardless of distance or state.
 */
export class FlatRateShippingStrategy implements IShippingStrategy {
  readonly id = "flat_rate";
  readonly name = "Flat Rate Delivery";
  readonly description = "Uniform fixed flat-rate shipping fee across all domestic orders.";

  async calculateShipping(params: ShippingCalculationParams): Promise<ShippingCalculationResult> {
    const flatFee = Number(params.shippingConfig?.flatRateAmount ?? 50);

    return {
      shippingCharge: flatFee,
      distanceKm: 0,
      providerName: "Flat Rate Delivery",
      strategyId: this.id,
      label: `Flat Rate Delivery — ₹${flatFee}`,
      type: "manual",
    };
  }
}

/**
 * 3. Free Over Threshold Shipping Strategy
 * Free delivery when order subtotal meets or exceeds a configured threshold (e.g. ₹999),
 * otherwise charges a fallback flat fee (e.g. ₹60).
 */
export class FreeOverThresholdShippingStrategy implements IShippingStrategy {
  readonly id = "free_over_threshold";
  readonly name = "Free Delivery Above Threshold";
  readonly description = "Free shipping for orders above a specified threshold; flat fee otherwise.";

  async calculateShipping(params: ShippingCalculationParams): Promise<ShippingCalculationResult> {
    const threshold = Number(params.shippingConfig?.freeShippingThreshold ?? 999);
    const fallbackRate = Number(params.shippingConfig?.freeShippingFallbackRate ?? 60);
    const subtotal = params.orderSubtotal ?? 0;

    if (subtotal >= threshold) {
      return {
        shippingCharge: 0,
        distanceKm: 0,
        providerName: "Free Delivery",
        strategyId: this.id,
        label: `Free shipping on orders over ₹${threshold}`,
        type: "free",
      };
    }

    return {
      shippingCharge: fallbackRate,
      distanceKm: 0,
      providerName: "Standard Delivery",
      strategyId: this.id,
      label: `Standard shipping fee — ₹${fallbackRate} (Free above ₹${threshold})`,
      type: "manual",
    };
  }
}

// ── Registry of available shipping strategies ───────────────────────────────
const shippingStrategies = new Map<string, IShippingStrategy>([
  ["pincode_distance", new StandardPincodeShippingStrategy()],
  ["flat_rate", new FlatRateShippingStrategy()],
  ["free_over_threshold", new FreeOverThresholdShippingStrategy()],
]);

export const registerShippingStrategy = (strategy: IShippingStrategy): void => {
  shippingStrategies.set(strategy.id, strategy);
  logger.info(`📦 Registered custom shipping strategy: [${strategy.id}] ${strategy.name}`);
};

export const getAvailableShippingStrategies = () => {
  return Array.from(shippingStrategies.values()).map((s) => ({
    id: s.id,
    name: s.name,
    description: s.description,
  }));
};

/**
 * Resolves the appropriate shipping strategy for the store with bulletproof fallback.
 */
export const resolveShippingStrategy = (strategyId?: string): IShippingStrategy => {
  if (strategyId && shippingStrategies.has(strategyId)) {
    return shippingStrategies.get(strategyId)!;
  }
  // Bulletproof fallback to core default
  return shippingStrategies.get("pincode_distance")!;
};

// ── Unified Store Shipping Calculator ──────────────────────────────────────
/**
 * Single, bulletproof gateway to compute shipping for any order or address preview.
 * Evaluates store strategy, payment method toggles, and feature flags.
 */
export const calculateStoreShipping = async (
  params: ShippingCalculationParams
): Promise<ShippingCalculationResult> => {
  try {
    // 1. Check feature toggle: if Warehouse Settings / Shipping is disabled -> Free Shipping
    const warehouseFlag = await AppSetting.findOne({ key: "WAREHOUSE_SETTINGS_ENABLED" });
    const isWarehouseEnabled = !warehouseFlag || (warehouseFlag.value !== false && warehouseFlag.value !== "false");

    if (!isWarehouseEnabled) {
      return {
        shippingCharge: 0,
        distanceKm: 0,
        providerName: "Free Delivery",
        strategyId: "disabled",
        label: "Shipping disabled by store admin — Free Delivery",
        type: "free",
      };
    }

    // 2. Load warehouse coordinates and DB shipping config if not provided
    const [warehouse, config] = await Promise.all([
      params.warehouseLat !== undefined && params.warehouseLng !== undefined
        ? { lat: params.warehouseLat, lng: params.warehouseLng }
        : getWarehouseCoords(),
      params.shippingConfig ? params.shippingConfig : getShippingConfigFromDB(),
    ]);

    // 3. Payment-method specific zero-shipping overrides
    if (params.paymentMethod === "ONLINE" && config.calculateShippingForOnline === false) {
      return {
        shippingCharge: 0,
        distanceKm: 0,
        providerName: "Free Online Delivery",
        strategyId: "online_free",
        label: "Free shipping for online payments",
        type: "free",
      };
    }
    if (params.paymentMethod === "COD" && config.calculateShippingForCOD === false) {
      return {
        shippingCharge: 0,
        distanceKm: 0,
        providerName: "Free COD Delivery",
        strategyId: "cod_free",
        label: "Free shipping for cash on delivery",
        type: "free",
      };
    }
    if (params.paymentMethod === "QR" && config.calculateShippingForQR === false) {
      return {
        shippingCharge: 0,
        distanceKm: 0,
        providerName: "Free UPI Delivery",
        strategyId: "qr_free",
        label: "Free shipping for UPI QR payments",
        type: "free",
      };
    }

    // 4. Resolve the active strategy
    const activeStrategyId = config.shippingStrategy || "pincode_distance";
    const strategy = resolveShippingStrategy(activeStrategyId);

    // 5. Execute strategy
    return await strategy.calculateShipping({
      ...params,
      shippingConfig: config,
      warehouseLat: warehouse.lat,
      warehouseLng: warehouse.lng,
    });
  } catch (err) {
    logger.error("calculateStoreShipping failed, applying safe fallback", err);
    return {
      shippingCharge: 50,
      distanceKm: 0,
      providerName: "Standard Delivery",
      strategyId: "fallback",
      label: "Standard Delivery Flat Fee",
      type: "manual",
    };
  }
};
