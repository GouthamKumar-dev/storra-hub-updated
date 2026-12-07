import { randomUUID } from "node:crypto";
import {
  isPaymentGatewayConfigured, paymentSettingsKey, publicAdminPaymentSettings,
  readPaymentSettings, resolvePaymentSettings, type StoredPaymentSettings,
} from "../services/paymentGatewaySettings.service";
import { Request, Response } from "express";
import { AppSetting, DeliveryPartner } from "../models/mongoose";
import logger from "../utils/logger";
import { createAuditLog } from "../utils/auditLog";
import { env } from "../config/env";
import { getAvailableShippingStrategies } from "../core/strategies/shipping.strategy";
import { activateExtensionRuntime, ensureExtensionInitialized, listRegisteredExtensions } from "../core/extensionLoader";
import { getRecentExtensionEvents, ExtensionEventStatus } from "../core/extensionEvents";
import { isFeatureEnabled, setFeatureState } from "../config/features";
import { getPostBusConfig, maskSecret } from "../extensions/postbus-india-post/config";
import { getB2bTaxInvoiceConfig } from "../extensions/b2b-tax-invoice/config";
import { getAnnouncementBarConfig } from "../extensions/announcement-bar/config";
import { getPincodeCodGuardConfig } from "../extensions/pincode-cod-guard/config";
import { getGiftOrderNotesConfig } from "../extensions/gift-order-notes/config";

export const resolvePartnerTrackingUrl = (partnerName: string): string => {
  const norm = partnerName.trim().toLowerCase().replace(/[^a-z0-9]/g, "");

  // DHL (Express / Global / eCommerce)
  if (norm.includes("dhl")) {
    return "https://www.dhl.com/en/express/tracking.html?AWB={trackingNumber}&brand=DHL";
  }

  // Delhivery
  if (norm.includes("delhivery")) {
    return "https://www.delhivery.com/track/package/{trackingNumber}";
  }

  // DTDC / DTDC Express
  if (norm.includes("dtdc")) {
    return "https://tracking.dtdc.com/ctapp/services?cType=awb&awbNo={trackingNumber}";
  }

  // Blue Dart / Bluedart
  if (norm.includes("bluedart") || (norm.includes("blue") && norm.includes("dart"))) {
    return "https://www.bluedart.com/web/guest/trackdartresult?trackFor=0&trackNo={trackingNumber}";
  }

  // India Post / Speed Post / EMS
  if (norm.includes("indiapost") || norm.includes("speedpost") || norm.includes("post")) {
    return "https://www.indiapost.gov.in/_layouts/15/dpt.cept.tracking/trackconsignment.aspx";
  }

  // Shadowfax
  if (norm.includes("shadowfax")) {
    return "https://tracker.shadowfax.in/#/track/{trackingNumber}";
  }

  // Ekart Logistics
  if (norm.includes("ekart")) {
    return "https://ekartlogistics.com/shipmenttrack/{trackingNumber}";
  }

  // XpressBees
  if (norm.includes("xpress") || norm.includes("xpressbees")) {
    return "https://www.xpressbees.com/track?awb={trackingNumber}";
  }

  // Ecom Express
  if (norm.includes("ecomexpress") || norm.includes("ecom")) {
    return "https://ecomexpress.in/tracking/?awb={trackingNumber}";
  }

  // FedEx
  if (norm.includes("fedex")) {
    return "https://www.fedex.com/fedextrack/?trknbr={trackingNumber}";
  }

  // Amazon Shipping
  if (norm.includes("amazon")) {
    return "https://track.amazon.in/tracking/{trackingNumber}";
  }

  // Aramex
  if (norm.includes("aramex")) {
    return "https://www.aramex.com/track/results?ShipmentNumber={trackingNumber}";
  }

  // UPS
  if (norm.includes("ups")) {
    return "https://www.ups.com/track?tracknum={trackingNumber}";
  }

  // Gati / Gati-KWE / Allcargo Gati
  if (norm.includes("gati")) {
    return "https://www.gati.com/";
  }

  // Professional Couriers / TPC
  if (norm.includes("professional") || norm.includes("tpc")) {
    return "https://www.tpcindia.com/";
  }

  // ST Courier / ST Couriers
  if (norm.includes("stcourier") || (norm.includes("st") && norm.includes("courier"))) {
    return "https://stcourier.com/";
  }

  // Trackon Courier
  if (norm.includes("trackon")) {
    return "https://trackon.in/";
  }

  // VRL Logistics
  if (norm.includes("vrl")) {
    return "https://www.vrlgroup.in/";
  }

  // Maruti Courier / Shree Maruti Courier
  if (norm.includes("maruti")) {
    return "https://shreemaruticourier.com/";
  }

  // Nandan Couriers / Shree Nandan Courier
  if (norm.includes("nandan")) {
    return "https://www.shreenandan.com/";
  }

  // Overnite Express
  if (norm.includes("overnite")) {
    return "https://www.overnite-express.com/";
  }

  // Tirupati Courier / Shree Tirupati Courier
  if (norm.includes("tirupati")) {
    return "https://www.shreetirupaticourier.net/";
  }

  // Anjani Courier / Shree Anjani Courier
  if (norm.includes("anjani")) {
    return "https://shreeanjanicourier.com/";
  }

  // Smartr Logistics
  if (norm.includes("smartr")) {
    return "https://smartr.in/tracking";
  }

  // Safechem
  if (norm.includes("safechem")) {
    return "https://www.safechem.in/";
  }

  // First Flight
  if (norm.includes("firstflight") || (norm.includes("first") && norm.includes("flight"))) {
    return "https://www.firstflight.net/";
  }

  return `https://${encodeURIComponent(partnerName.toLowerCase().replace(/\s+/g, ""))}.com`;
};

export const DEFAULT_TRACKING_URL_TEMPLATES: Record<string, string> = {
  "Delhivery": "https://www.delhivery.com/track/package/{trackingNumber}",
  "DTDC": "https://tracking.dtdc.com/ctapp/services?cType=awb&awbNo={trackingNumber}",
  "Blue Dart": "https://www.bluedart.com/web/guest/trackdartresult?trackFor=0&trackNo={trackingNumber}",
  "India Post (Speed Post)": "https://www.indiapost.gov.in/_layouts/15/dpt.cept.tracking/trackconsignment.aspx",
  "Shadowfax": "https://tracker.shadowfax.in/#/track/{trackingNumber}",
  "Ekart Logistics": "https://ekartlogistics.com/shipmenttrack/{trackingNumber}",
  "XpressBees": "https://www.xpressbees.com/track?awb={trackingNumber}",
  "Ecom Express": "https://ecomexpress.in/tracking/?awb={trackingNumber}",
  "FedEx": "https://www.fedex.com/fedextrack/?trknbr={trackingNumber}",
  "DHL": "https://www.dhl.com/en/express/tracking.html?AWB={trackingNumber}&brand=DHL",
  "DHL Express": "https://www.dhl.com/en/express/tracking.html?AWB={trackingNumber}&brand=DHL",
  "Gati-KWE": "https://www.gati.com/",
  "Professional Couriers": "https://www.tpcindia.com/",
  "ST Courier": "https://stcourier.com/",
  "Trackon Courier": "https://trackon.in/",
  "VRL Logistics": "https://www.vrlgroup.in/",
  "Maruti Courier": "https://shreemaruticourier.com/",
  "Nandan Couriers": "https://www.shreenandan.com/",
  "Overnite Express": "https://www.overnite-express.com/",
  "Amazon Shipping": "https://track.amazon.in/tracking/{trackingNumber}",
  "Aramex": "https://www.aramex.com/track/results?ShipmentNumber={trackingNumber}",
  "UPS": "https://www.ups.com/track?tracknum={trackingNumber}",
};

// Default warehouse coords (from .env / hard-coded fallback)
const DEFAULT_WAREHOUSE_LAT = parseFloat(env.WAREHOUSE_LAT) || 9.9312;
const DEFAULT_WAREHOUSE_LNG = parseFloat(env.WAREHOUSE_LNG) || 76.2673;

// ── GET /api/settings/warehouse  (admin / super-admin) ────────────────────────
export const getWarehouseSettings = async (req: Request, res: Response) => {
  try {
    const [latSetting, lngSetting, nameSetting] = await Promise.all([
      prisma.appSetting.findUnique({ where: { key: "WAREHOUSE_LAT" } }),
      prisma.appSetting.findUnique({ where: { key: "WAREHOUSE_LNG" } }),
      prisma.appSetting.findUnique({ where: { key: "WAREHOUSE_NAME" } }),
    ]);

    res.status(200).json({
      lat: latSetting ? parseFloat(latSetting.value) : DEFAULT_WAREHOUSE_LAT,
      lng: lngSetting ? parseFloat(lngSetting.value) : DEFAULT_WAREHOUSE_LNG,
      name: nameSetting?.value ?? "Main Warehouse",
    });
  } catch (err: any) {
    logger.error("getWarehouseSettings error", err);
    res.status(500).json({ message: "Failed to fetch warehouse settings" });
  }
};

// ── PUT /api/settings/warehouse  (super-admin only) ───────────────────────────
export const updateWarehouseSettings = async (req: Request, res: Response) => {
  try {
    const { lat, lng, name } = req.body as { lat?: number; lng?: number; name?: string };

    if (lat === undefined || lng === undefined) {
      return res.status(400).json({ message: "lat and lng are required" });
    }

    const latNum = parseFloat(String(lat));
    const lngNum = parseFloat(String(lng));

    if (isNaN(latNum) || latNum < -90 || latNum > 90) {
      return res.status(400).json({ message: "lat must be a number between -90 and 90" });
    }
    if (isNaN(lngNum) || lngNum < -180 || lngNum > 180) {
      return res.status(400).json({ message: "lng must be a number between -180 and 180" });
    }

    await Promise.all([
      prisma.appSetting.upsert({
        where: { key: "WAREHOUSE_LAT" },
        update: { value: String(latNum) },
        create: { key: "WAREHOUSE_LAT", value: String(latNum) },
      }),
      prisma.appSetting.upsert({
        where: { key: "WAREHOUSE_LNG" },
        update: { value: String(lngNum) },
        create: { key: "WAREHOUSE_LNG", value: String(lngNum) },
      }),
      name !== undefined
        ? prisma.appSetting.upsert({
          where: { key: "WAREHOUSE_NAME" },
          update: { value: name },
          create: { key: "WAREHOUSE_NAME", value: name },
        })
        : Promise.resolve(),
    ]);

    await createAuditLog({
      req,
      action: "UPDATE_WAREHOUSE_SETTINGS",
      entity: "AppSetting",
      details: { lat: latNum, lng: lngNum, name },
    });

    res.status(200).json({
      message: "Warehouse settings updated",
      lat: latNum,
      lng: lngNum,
      name: name ?? "Main Warehouse",
    });
  } catch (err: any) {
    logger.error("updateWarehouseSettings error", err);
    res.status(500).json({ message: "Failed to update warehouse settings" });
  }
};

// ── Shipping Configuration ────────────────────────────────────────────────────────────

const SHIPPING_DEFAULTS: Record<string, string> = {
  SHIPPING_SAME_STATE_PER_KM: "5",
  SHIPPING_SAME_STATE_FREE_KM: "10",
  SHIPPING_NO_LOCATION_FLAT: "50",
  SHIPPING_STATE_RATES: JSON.stringify({ Kerala: 50 }),
  SHIPPING_DISTRICT_RATES: JSON.stringify({}),
  SHIPPING_CALCULATE_COD: "true",
  SHIPPING_CALCULATE_ONLINE: "true",
  SHIPPING_CALCULATE_QR: "true",
};

// GET /api/settings/shipping-config  (admin / super-admin)
export const getShippingConfig = async (req: Request, res: Response) => {
  try {
    const keys = Object.keys(SHIPPING_DEFAULTS);
    const settings = await prisma.appSetting.findMany({ where: { key: { in: keys } } });
    const map: Record<string, any> = {};
    for (const s of settings) map[s.key] = s.value;

    let stateRates: Record<string, number> = { Kerala: 50 };
    if (map["SHIPPING_STATE_RATES"]) {
      try {
        stateRates = typeof map["SHIPPING_STATE_RATES"] === "string"
          ? JSON.parse(map["SHIPPING_STATE_RATES"])
          : map["SHIPPING_STATE_RATES"];
      } catch (e) {
        logger.error("Failed to parse state rates map", e);
      }
    }

    let districtRates: Record<string, Record<string, number>> = {};
    if (map["SHIPPING_DISTRICT_RATES"]) {
      try {
        districtRates = typeof map["SHIPPING_DISTRICT_RATES"] === "string"
          ? JSON.parse(map["SHIPPING_DISTRICT_RATES"])
          : map["SHIPPING_DISTRICT_RATES"];
      } catch (e) {
        logger.error("Failed to parse district rates map", e);
      }
    }

    res.json({
      sameStatePerKmRate: Number(map["SHIPPING_SAME_STATE_PER_KM"] ?? 5),
      sameStateFreeKmThreshold: Number(map["SHIPPING_SAME_STATE_FREE_KM"] ?? 10),
      noLocationFlatRate: Number(map["SHIPPING_NO_LOCATION_FLAT"] ?? 50),
      stateRates,
      districtRates,
      calculateShippingForCOD: map["SHIPPING_CALCULATE_COD"] !== "false" && map["SHIPPING_CALCULATE_COD"] !== false,
      calculateShippingForOnline: map["SHIPPING_CALCULATE_ONLINE"] !== "false" && map["SHIPPING_CALCULATE_ONLINE"] !== false,
      calculateShippingForQR: map["SHIPPING_CALCULATE_QR"] !== "false" && map["SHIPPING_CALCULATE_QR"] !== false,
      shippingStrategy: String(map["SHIPPING_STRATEGY"] ?? "pincode_distance"),
      flatRateAmount: Number(map["SHIPPING_FLAT_RATE"] ?? 50),
      freeShippingThreshold: Number(map["SHIPPING_FREE_THRESHOLD"] ?? 999),
      freeShippingFallbackRate: Number(map["SHIPPING_FREE_FALLBACK_RATE"] ?? 60),
      availableStrategies: getAvailableShippingStrategies(),
    });
  } catch (err: any) {
    logger.error("getShippingConfig error", err);
    res.status(500).json({ message: "Failed to fetch shipping config" });
  }
};

// PUT /api/settings/shipping-config  (admin / super-admin)
export const updateShippingConfig = async (req: Request, res: Response) => {
  try {
    const {
      sameStatePerKmRate,
      sameStateFreeKmThreshold,
      noLocationFlatRate,
      stateRates,
      districtRates,
      calculateShippingForCOD,
      calculateShippingForOnline,
      calculateShippingForQR,
      shippingStrategy,
      flatRateAmount,
      freeShippingThreshold,
      freeShippingFallbackRate,
    } = req.body;
    const entries: Record<string, any> = {};
    if (sameStatePerKmRate !== undefined) entries["SHIPPING_SAME_STATE_PER_KM"] = String(Number(sameStatePerKmRate));
    if (sameStateFreeKmThreshold !== undefined) entries["SHIPPING_SAME_STATE_FREE_KM"] = String(Number(sameStateFreeKmThreshold));
    if (noLocationFlatRate !== undefined) entries["SHIPPING_NO_LOCATION_FLAT"] = String(Number(noLocationFlatRate));
    if (stateRates !== undefined) {
      entries["SHIPPING_STATE_RATES"] = typeof stateRates === "string" ? stateRates : JSON.stringify(stateRates);
    }
    if (districtRates !== undefined) {
      entries["SHIPPING_DISTRICT_RATES"] = typeof districtRates === "string" ? districtRates : JSON.stringify(districtRates);
    }
    if (calculateShippingForCOD !== undefined) {
      entries["SHIPPING_CALCULATE_COD"] = String(Boolean(calculateShippingForCOD));
    }
    if (calculateShippingForOnline !== undefined) {
      entries["SHIPPING_CALCULATE_ONLINE"] = String(Boolean(calculateShippingForOnline));
    }
    if (calculateShippingForQR !== undefined) {
      entries["SHIPPING_CALCULATE_QR"] = String(Boolean(calculateShippingForQR));
    }
    if (shippingStrategy !== undefined) {
      entries["SHIPPING_STRATEGY"] = String(shippingStrategy);
    }
    if (flatRateAmount !== undefined) {
      entries["SHIPPING_FLAT_RATE"] = String(Number(flatRateAmount));
    }
    if (freeShippingThreshold !== undefined) {
      entries["SHIPPING_FREE_THRESHOLD"] = String(Number(freeShippingThreshold));
    }
    if (freeShippingFallbackRate !== undefined) {
      entries["SHIPPING_FREE_FALLBACK_RATE"] = String(Number(freeShippingFallbackRate));
    }

    await Promise.all(
      Object.entries(entries).map(([key, value]) =>
        prisma.appSetting.upsert({
          where: { key },
          update: { value },
          create: { key, value },
        })
      )
    );

    // Clean up/delete old settings keys entirely
    const oldKeys = [
      "SHIPPING_SAME_STATE",
      "SHIPPING_OTHER_STATE_FLAT",
      "SHIPPING_SAME_STATE_BASE",
      "SHIPPING_MANUAL_FLAT",
    ];
    await prisma.appSetting.deleteMany({
      where: { key: { in: oldKeys } }
    });

    await createAuditLog({ req, action: "UPDATE_SHIPPING_CONFIG", entity: "AppSetting", details: req.body });
    res.json({ message: "Shipping configuration updated" });
  } catch (err: any) {
    logger.error("updateShippingConfig error", err);
    res.status(500).json({ message: "Failed to update shipping config" });
  }
};

// ── GET /api/settings/tracking-partners  (public) ─────────────────────────────
export const getTrackingPartnerSettings = async (req: Request, res: Response) => {
  try {
    const [enabledSetting, partnersSetting, urlOverridesSetting, deletedPartnersSetting, dbPartners] = await Promise.all([
      AppSetting.findOne({ key: "TRACKING_NAVBAR_ENABLED" }),
      AppSetting.findOne({ key: "CUSTOMER_TRACKING_PARTNERS" }),
      AppSetting.findOne({ key: "CUSTOMER_TRACKING_URL_OVERRIDES" }),
      AppSetting.findOne({ key: "CUSTOMER_DELETED_TRACKING_PARTNERS" }),
      DeliveryPartner.find({ isActive: true }).sort({ name: 1 }),
    ]);

    const enabled = enabledSetting ? enabledSetting.value === "true" : true;
    let enabledPartners: string[] = ["DTDC", "Delhivery"];
    if (partnersSetting && partnersSetting.value) {
      try {
        const parsed = JSON.parse(partnersSetting.value);
        if (Array.isArray(parsed)) enabledPartners = parsed;
      } catch {
        enabledPartners = partnersSetting.value.split(",").map((s: string) => s.trim()).filter(Boolean);
      }
    }

    let urlOverrides: Record<string, string> = {};
    if (urlOverridesSetting && urlOverridesSetting.value) {
      try {
        const parsed = JSON.parse(urlOverridesSetting.value);
        if (parsed && typeof parsed === "object") urlOverrides = parsed;
      } catch {}
    }

    let deletedPartners: string[] = [];
    if (deletedPartnersSetting && deletedPartnersSetting.value) {
      try {
        const parsed = JSON.parse(deletedPartnersSetting.value);
        if (Array.isArray(parsed)) deletedPartners = parsed.map((s: any) => String(s).trim().toLowerCase());
      } catch {}
    }

    const partnerMap = new Map<string, string>();
    // Seed default URL templates
    Object.entries(DEFAULT_TRACKING_URL_TEMPLATES).forEach(([name, template]) => {
      if (!deletedPartners.includes(name.toLowerCase())) {
        partnerMap.set(name, template);
      }
    });
    // Add DB partners
    dbPartners.forEach((p) => {
      if (!deletedPartners.includes(p.name.toLowerCase()) && !partnerMap.has(p.name)) {
        partnerMap.set(p.name, resolvePartnerTrackingUrl(p.name));
      }
    });

    // Apply custom URL overrides
    Object.entries(urlOverrides).forEach(([name, customUrl]) => {
      if (!deletedPartners.includes(name.toLowerCase()) && customUrl && typeof customUrl === "string") {
        partnerMap.set(name, customUrl.trim());
      }
    });

    const availablePartners = Array.from(partnerMap.entries()).map(([name, trackingUrlTemplate]) => ({
      name,
      trackingUrlTemplate,
    }));

    // Filter enabled partners to ensure deleted ones are excluded
    let activeEnabledPartners = enabledPartners.filter(
      (p) => !deletedPartners.includes(p.toLowerCase()) && partnerMap.has(p)
    );

    if (activeEnabledPartners.length === 0 && availablePartners.length > 0) {
      const defaults = ["DTDC", "Delhivery"].filter(
        (d) => !deletedPartners.includes(d.toLowerCase()) && partnerMap.has(d)
      );
      activeEnabledPartners = defaults.length > 0 ? defaults : [availablePartners[0].name];
    }

    res.status(200).json({
      enabled,
      enabledPartners: activeEnabledPartners,
      availablePartners,
      partnerUrls: urlOverrides,
      deletedPartners,
    });
  } catch (err: any) {
    logger.error("getTrackingPartnerSettings error", err);
    res.status(500).json({ message: "Failed to fetch tracking partner settings" });
  }
};

// ── PUT /api/settings/tracking-partners  (admin / staff) ──────────────────────
export const updateTrackingPartnerSettings = async (req: Request, res: Response) => {
  try {
    const { enabled, enabledPartners, partnerUrls, deletedPartners } = req.body as {
      enabled: boolean;
      enabledPartners: string[];
      partnerUrls?: Record<string, string>;
      deletedPartners?: string[];
    };

    if (typeof enabled !== "boolean") {
      return res.status(400).json({ message: "enabled must be a boolean" });
    }
    if (!Array.isArray(enabledPartners)) {
      return res.status(400).json({ message: "enabledPartners must be an array of partner names" });
    }

    const cleanDeleted = Array.isArray(deletedPartners)
      ? deletedPartners.map((p) => String(p).trim()).filter(Boolean)
      : [];
    const deletedLower = cleanDeleted.map((p) => p.toLowerCase());

    const cleanPartners = enabledPartners
      .map((p) => String(p).trim())
      .filter((p) => Boolean(p) && !deletedLower.includes(p.toLowerCase()));

    const updateOps: Promise<any>[] = [
      AppSetting.findOneAndUpdate(
        { key: "TRACKING_NAVBAR_ENABLED" },
        { key: "TRACKING_NAVBAR_ENABLED", value: String(enabled) },
        { upsert: true, new: true }
      ),
      AppSetting.findOneAndUpdate(
        { key: "CUSTOMER_TRACKING_PARTNERS" },
        { key: "CUSTOMER_TRACKING_PARTNERS", value: JSON.stringify(cleanPartners) },
        { upsert: true, new: true }
      ),
      AppSetting.findOneAndUpdate(
        { key: "CUSTOMER_DELETED_TRACKING_PARTNERS" },
        { key: "CUSTOMER_DELETED_TRACKING_PARTNERS", value: JSON.stringify(cleanDeleted) },
        { upsert: true, new: true }
      ),
    ];

    if (cleanDeleted.length > 0) {
      updateOps.push(
        DeliveryPartner.updateMany(
          { name: { $in: cleanDeleted } },
          { isActive: false }
        )
      );
    }

    if (partnerUrls && typeof partnerUrls === "object") {
      const cleanUrls: Record<string, string> = {};
      Object.entries(partnerUrls).forEach(([k, v]) => {
        if (typeof v === "string" && v.trim() && !deletedLower.includes(k.toLowerCase())) {
          cleanUrls[k.trim()] = v.trim();
        }
      });
      updateOps.push(
        AppSetting.findOneAndUpdate(
          { key: "CUSTOMER_TRACKING_URL_OVERRIDES" },
          { key: "CUSTOMER_TRACKING_URL_OVERRIDES", value: JSON.stringify(cleanUrls) },
          { upsert: true, new: true }
        )
      );
    }

    await Promise.all(updateOps);

    await createAuditLog({
      req,
      action: "UPDATE_TRACKING_PARTNERS",
      entity: "AppSetting",
      details: { enabled, enabledPartners: cleanPartners, partnerUrls, deletedPartners: cleanDeleted },
    });

    res.status(200).json({
      message: "Customer tracking settings updated successfully",
      enabled,
      enabledPartners: cleanPartners,
      partnerUrls: partnerUrls || {},
      deletedPartners: cleanDeleted,
    });
  } catch (err: any) {
    logger.error("updateTrackingPartnerSettings error", err);
    res.status(500).json({ message: "Failed to update tracking partner settings" });
  }
};

// ── DELETE /api/settings/tracking-partners/:partnerName (admin / staff) ────────
export const deleteTrackingPartner = async (req: Request, res: Response) => {
  try {
    const partnerName = String(req.params.partnerName || "").trim();
    if (!partnerName) {
      return res.status(400).json({ message: "partnerName parameter is required" });
    }

    const [deletedPartnersSetting, partnersSetting] = await Promise.all([
      AppSetting.findOne({ key: "CUSTOMER_DELETED_TRACKING_PARTNERS" }),
      AppSetting.findOne({ key: "CUSTOMER_TRACKING_PARTNERS" }),
    ]);

    let deletedPartners: string[] = [];
    if (deletedPartnersSetting?.value) {
      try {
        const parsed = JSON.parse(deletedPartnersSetting.value);
        if (Array.isArray(parsed)) deletedPartners = parsed;
      } catch {}
    }

    if (!deletedPartners.some((p) => p.toLowerCase() === partnerName.toLowerCase())) {
      deletedPartners.push(partnerName);
    }

    let enabledPartners: string[] = [];
    if (partnersSetting?.value) {
      try {
        const parsed = JSON.parse(partnersSetting.value);
        if (Array.isArray(parsed)) {
          enabledPartners = parsed.filter((p) => p.toLowerCase() !== partnerName.toLowerCase());
        }
      } catch {}
    }

    await Promise.all([
      AppSetting.findOneAndUpdate(
        { key: "CUSTOMER_DELETED_TRACKING_PARTNERS" },
        { key: "CUSTOMER_DELETED_TRACKING_PARTNERS", value: JSON.stringify(deletedPartners) },
        { upsert: true, new: true }
      ),
      AppSetting.findOneAndUpdate(
        { key: "CUSTOMER_TRACKING_PARTNERS" },
        { key: "CUSTOMER_TRACKING_PARTNERS", value: JSON.stringify(enabledPartners) },
        { upsert: true, new: true }
      ),
      DeliveryPartner.updateMany({ name: partnerName }, { isActive: false }),
    ]);

    await createAuditLog({
      req,
      action: "DELETE_TRACKING_PARTNER",
      entity: "AppSetting",
      details: { deletedPartner: partnerName },
    });

    res.status(200).json({
      message: `Partner ${partnerName} deleted successfully`,
      deletedPartners,
    });
  } catch (err: any) {
    logger.error("deleteTrackingPartner error", err);
    res.status(500).json({ message: "Failed to delete tracking partner" });
  }
};

// ── Payment Gateway Configuration (Admin & Super Admin) ─────────────────────
export const getPaymentGatewaySettings = async (_req: Request, res: Response) => {
  try {
    const { stored, settings } = await readPaymentSettings();
    const codFeatureEnabled = await isFeatureEnabled("FEATURE_COD");
    res.set("Cache-Control", "no-store").json({
      ...publicAdminPaymentSettings(settings, stored.revision ?? null), codFeatureEnabled,
    });
  } catch (err) {
    logger.error("getPaymentGatewaySettings error", err);
    res.status(500).json({ message: "Failed to fetch payment gateway settings" });
  }
};

export const updatePaymentGatewaySettings = async (req: Request, res: Response) => {
  try {
    const submitted: Omit<StoredPaymentSettings, "revision"> & { revision?: string | null } = req.body;
    const { record, stored, legacyProvider, settings: current } = await readPaymentSettings();
    if (submitted.revision !== undefined && submitted.revision !== (stored.revision ?? null)) {
      return res.status(409).json({ message: "Payment settings changed. Reload them before saving again." });
    }

    const enteredFields = <T extends object>(patch?: T) =>
      Object.fromEntries(Object.entries(patch ?? {}).filter(([, value]) =>
        typeof value !== "string" || (value.length > 0 && !/^•+$/.test(value)),
      )) as Partial<T>;

    const next: StoredPaymentSettings = {
      ...stored,
      provider: submitted.provider ?? current.provider,
      razorpay: { ...stored.razorpay, ...enteredFields(submitted.razorpay) },
      cashfree: { ...stored.cashfree, ...enteredFields(submitted.cashfree) },
      phonepe: { ...stored.phonepe, ...enteredFields(submitted.phonepe) },
      cod: { ...stored.cod, ...submitted.cod },
      revision: randomUUID(),
    };
    const settings = resolvePaymentSettings(next, legacyProvider);
    if (settings.cod.maxOrder !== null && settings.cod.minOrder > settings.cod.maxOrder) {
      return res.status(400).json({ message: "The COD minimum must be at or below the maximum." });
    }
    if (submitted.provider === "mock" && env.NODE_ENV === "production") {
      return res.status(400).json({ message: "Mock checkout is available in development and test environments." });
    }

    const provider = settings.provider;
    if (provider !== "mock") {
      const credentialChange = JSON.stringify(settings[provider]) !== JSON.stringify(current[provider]);
      if ((provider !== current.provider || credentialChange) && !isPaymentGatewayConfigured(settings)) {
        return res.status(400).json({ message: "Enter the selected gateway's required credentials before activating it." });
      }
    }

    if (record) {
      const saved = await AppSetting.updateOne(
        { _id: record._id, "value.revision": stored.revision ?? { $exists: false } },
        { $set: { value: next } },
      );
      if (!saved.matchedCount) {
        return res.status(409).json({ message: "Payment settings changed. Reload them before saving again." });
      }
    } else {
      await AppSetting.create({ key: paymentSettingsKey, value: next });
    }

    await createAuditLog({
      req,
      action: "UPDATE_PAYMENT_GATEWAY_SETTINGS",
      entity: "AppSetting",
      details: { provider, cod: settings.cod },
    });

    const codFeatureEnabled = await isFeatureEnabled("FEATURE_COD");
    res.set("Cache-Control", "no-store").json({
      ...publicAdminPaymentSettings(settings, next.revision!), codFeatureEnabled,
    });
  } catch (err) {
    if (typeof err === "object" && err !== null && "code" in err && err.code === 11000) {
      return res.status(409).json({ message: "Payment settings changed. Reload them before saving again." });
    }
    // A database error may contain the attempted update, including credentials.
    logger.error("updatePaymentGatewaySettings error");
    res.status(500).json({ message: "Failed to update payment gateway settings" });
  }
};

// GET /api/settings/public (public — non-sensitive storefront layout, branding & active extensions)
export const getPublicStoreSettings = async (_req: Request, res: Response) => {
  try {
    const keys = [
      "THEME_LAYOUT_ID",
      "COMPANY_NAME",
      "STORE_NAME",
      "COMPANY_TAGLINE",
      "COMPANY_LOGO",
      "FEATURE_WHATSAPP_CHAT",
      "FEATURE_POSTBUS_SHIPPING",
      "FEATURE_B2B_TAX_INVOICE",
      "FEATURE_ANNOUNCEMENT_BAR",
      "FEATURE_PINCODE_COD_GUARD",
      "FEATURE_GIFT_ORDER_NOTES",
      "ENABLED_EXTENSIONS",
      "WHATSAPP_PHONE",
      "SEO_ORG_PHONE",
    ];
    const rows = await AppSetting.find({ key: { $in: keys } }).lean();
    const map: Record<string, any> = {};
    for (const r of rows) {
      map[r.key] = r.value;
    }

    const themeLayoutId =
      map.THEME_LAYOUT_ID ||
      process.env.STOREFRONT_THEME_LAYOUT ||
      process.env.VITE_THEME_LAYOUT ||
      "classic";

    const rawExtSource =
      map.ENABLED_EXTENSIONS !== undefined
        ? map.ENABLED_EXTENSIONS
        : process.env.ENABLED_EXTENSIONS || "";
    const parsedExt = Array.isArray(rawExtSource)
      ? rawExtSource.map((s) => String(s).trim().toLowerCase()).filter(Boolean)
      : String(rawExtSource)
          .split(",")
          .map((s) => s.trim().toLowerCase())
          .filter(Boolean);

    const resolveFlag = (key: string) =>
      map[key] !== undefined
        ? map[key] === true || map[key] === "true"
        : String(process.env[key] || "").toLowerCase() === "true";

    const whatsappChatEnabled = resolveFlag("FEATURE_WHATSAPP_CHAT");
    const enabledSet = new Set(parsedExt);
    const featureExtPairs: Array<[string, string]> = [
      ["FEATURE_WHATSAPP_CHAT", "whatsapp-business"],
      ["FEATURE_POSTBUS_SHIPPING", "postbus-india-post"],
      ["FEATURE_B2B_TAX_INVOICE", "b2b-tax-invoice"],
      ["FEATURE_ANNOUNCEMENT_BAR", "announcement-bar"],
      ["FEATURE_PINCODE_COD_GUARD", "pincode-cod-guard"],
      ["FEATURE_GIFT_ORDER_NOTES", "gift-order-notes"],
    ];
    for (const [flagKey, extId] of featureExtPairs) {
      if (resolveFlag(flagKey)) enabledSet.add(extId);
    }
    const enabledExtensions = listRegisteredExtensions().filter((extension) => extension.active).map((extension) => extension.id);
    enabledSet.clear();
    enabledExtensions.forEach((id) => enabledSet.add(id));

    const [b2bSeller, announcementBar, pincodeGuardCfg, giftOrderNotes] = await Promise.all([
      enabledSet.has("b2b-tax-invoice") ? getB2bTaxInvoiceConfig() : Promise.resolve(null),
      enabledSet.has("announcement-bar") ? getAnnouncementBarConfig() : Promise.resolve(null),
      enabledSet.has("pincode-cod-guard") ? getPincodeCodGuardConfig() : Promise.resolve(null),
      enabledSet.has("gift-order-notes") ? getGiftOrderNotesConfig() : Promise.resolve(null),
    ]);

    const pincodeGuard = pincodeGuardCfg
      ? {
          standardEtaDays: pincodeGuardCfg.standardEtaDays,
          expressEtaDays: pincodeGuardCfg.expressEtaDays,
          codMinOrderAmount: pincodeGuardCfg.codMinOrderAmount,
          codMaxOrderAmount: pincodeGuardCfg.codMaxOrderAmount,
        }
      : null;

    const whatsappPhone = String(
      map.WHATSAPP_PHONE ||
        process.env.VITE_WHATSAPP_PHONE ||
        process.env.WHATSAPP_PHONE ||
        map.SEO_ORG_PHONE ||
        ""
    ).trim();

    res.status(200).json({
      themeLayoutId,
      storeName: map.COMPANY_NAME || map.STORE_NAME || process.env.STORE_NAME || "Storra Store",
      tagline: map.COMPANY_TAGLINE || process.env.STORE_TAGLINE || "",
      logo: map.COMPANY_LOGO || "",
      enabledExtensions,
      whatsappPhone,
      b2bSeller,
      announcementBar,
      pincodeGuard,
      giftOrderNotes,
      settings: {
        THEME_LAYOUT_ID: themeLayoutId,
        FEATURE_WHATSAPP_CHAT: whatsappChatEnabled,
        ENABLED_EXTENSIONS: enabledExtensions,
        WHATSAPP_PHONE: whatsappPhone,
      },
    });
  } catch (err: any) {
    logger.error("getPublicStoreSettings error", err);
    res.status(500).json({ message: "Failed to load public store settings" });
  }
};

// GET /api/settings/extensions (admin / super-admin)
export const getExtensionSettings = async (_req: Request, res: Response) => {
  try {
    const keys = [
      "ENABLED_EXTENSIONS",
      "WHATSAPP_PHONE",
      "SEO_ORG_PHONE",
      "FEATURE_WHATSAPP_CHAT",
      "FEATURE_WHATSAPP_NOTIFICATIONS",
      "FEATURE_POSTBUS_SHIPPING",
      "FEATURE_B2B_TAX_INVOICE",
      "FEATURE_ANNOUNCEMENT_BAR",
      "FEATURE_PINCODE_COD_GUARD",
      "FEATURE_GIFT_ORDER_NOTES",
    ];
    const rows = await AppSetting.find({ key: { $in: keys } }).lean();
    const map: Record<string, any> = {};
    for (const r of rows) {
      map[r.key] = r.value;
    }

    const rawExtSource =
      map.ENABLED_EXTENSIONS !== undefined
        ? map.ENABLED_EXTENSIONS
        : process.env.ENABLED_EXTENSIONS || "";
    const parsedExt = Array.isArray(rawExtSource)
      ? rawExtSource.map((s) => String(s).trim().toLowerCase()).filter(Boolean)
      : String(rawExtSource)
          .split(",")
          .map((s) => s.trim().toLowerCase())
          .filter(Boolean);

    const [
      waChatEnabled,
      waNotifyEnabled,
      postbusFeatureEnabled,
      b2bFeatureEnabled,
      annFeatureEnabled,
      pinFeatureEnabled,
      giftFeatureEnabled,
      postbusConfig,
      b2bConfig,
      announcementBarConfig,
      pincodeGuardConfig,
      giftOrderNotesConfig,
    ] = await Promise.all([
      isFeatureEnabled("FEATURE_WHATSAPP_CHAT"),
      isFeatureEnabled("FEATURE_WHATSAPP_NOTIFICATIONS"),
      isFeatureEnabled("FEATURE_POSTBUS_SHIPPING"),
      isFeatureEnabled("FEATURE_B2B_TAX_INVOICE"),
      isFeatureEnabled("FEATURE_ANNOUNCEMENT_BAR"),
      isFeatureEnabled("FEATURE_PINCODE_COD_GUARD"),
      isFeatureEnabled("FEATURE_GIFT_ORDER_NOTES"),
      getPostBusConfig(),
      getB2bTaxInvoiceConfig(),
      getAnnouncementBarConfig(),
      getPincodeCodGuardConfig(),
      getGiftOrderNotesConfig(),
    ]);

    const featureActiveMap: Record<string, boolean> = {
      "postbus-india-post": postbusFeatureEnabled,
      "whatsapp-business": waChatEnabled,
      "b2b-tax-invoice": b2bFeatureEnabled,
      "announcement-bar": annFeatureEnabled,
      "pincode-cod-guard": pinFeatureEnabled,
      "gift-order-notes": giftFeatureEnabled,
    };

    const extensions = listRegisteredExtensions().map((ext) => {
      const explicitInList = parsedExt.includes(ext.id);
      return { ...ext, configured: Boolean(featureActiveMap[ext.id] || explicitInList) };
    });

    const whatsappPhone = String(
      map.WHATSAPP_PHONE ||
        process.env.VITE_WHATSAPP_PHONE ||
        process.env.WHATSAPP_PHONE ||
        map.SEO_ORG_PHONE ||
        ""
    ).trim();

    return res.status(200).json({
      extensions,
      whatsapp: {
        phone: whatsappPhone,
        chatEnabled: waChatEnabled,
        notificationsEnabled: waNotifyEnabled,
      },
      postbus: {
        enabled: Boolean(postbusFeatureEnabled || parsedExt.includes("postbus-india-post")),
        configured: Boolean(postbusConfig.apiKey),
        apiUrl: postbusConfig.apiUrl,
        apiKeyMasked: maskSecret(postbusConfig.apiKey),
        webhookSecretConfigured: Boolean(postbusConfig.webhookSecret),
        autoSyncOnConfirm: postbusConfig.autoSyncOnConfirm,
        autoBookOnConfirm: postbusConfig.autoBookOnConfirm,
        defaultWeightGrams: postbusConfig.defaultWeightGrams,
        defaultServiceCode: postbusConfig.defaultServiceCode || "",
      },
      b2bTaxInvoice: {
        enabled: Boolean(b2bFeatureEnabled || parsedExt.includes("b2b-tax-invoice")),
        configured: Boolean(b2bConfig.gstin || b2bConfig.legalName),
        ...b2bConfig,
      },
      announcementBar: {
        enabled: Boolean(annFeatureEnabled || parsedExt.includes("announcement-bar")),
        ...announcementBarConfig,
      },
      pincodeGuard: {
        enabled: Boolean(pinFeatureEnabled || parsedExt.includes("pincode-cod-guard")),
        ...pincodeGuardConfig,
      },
      giftOrderNotes: {
        enabled: Boolean(giftFeatureEnabled || parsedExt.includes("gift-order-notes")),
        ...giftOrderNotesConfig,
      },
    });
  } catch (err: any) {
    logger.error("getExtensionSettings error", err);
    return res.status(500).json({ message: "Failed to load extension settings" });
  }
};

// PUT /api/settings/extensions (admin / super-admin)
let extensionUpdateQueue: Promise<void> = Promise.resolve();
export const updateExtensionSettings = async (req: Request, res: Response) => {
  const previous = extensionUpdateQueue;
  let release!: () => void;
  extensionUpdateQueue = new Promise<void>((resolve) => { release = resolve; });
  await previous;
  try {
    const {
      enabledExtensions,
      extensionId,
      active,
      whatsappPhone,
      featureWhatsappChat,
      featureWhatsappNotifications,
      featurePostbusShipping,
      featureB2bTaxInvoice,
      featureAnnouncementBar,
      featurePincodeCodGuard,
      featureGiftOrderNotes,
    } = req.body || {};

    let currentList: string[] = [];
    const existingRow = await AppSetting.findOne({ key: "ENABLED_EXTENSIONS" }).lean();
    const rawCurrent =
      existingRow?.value !== undefined ? existingRow.value : process.env.ENABLED_EXTENSIONS || "";
    currentList = Array.isArray(rawCurrent)
      ? rawCurrent.map((s) => String(s).trim().toLowerCase()).filter(Boolean)
      : String(rawCurrent)
          .split(",")
          .map((s) => s.trim().toLowerCase())
          .filter(Boolean);

    const registered = listRegisteredExtensions();
    const validIds = new Set(registered.map((e) => e.id));
    const changesWhatsapp = extensionId === "whatsapp-business" ||
      typeof featureWhatsappChat === "boolean" || typeof featureWhatsappNotifications === "boolean";
    const whatsappChat = typeof featureWhatsappChat === "boolean"
      ? featureWhatsappChat
      : extensionId === "whatsapp-business" && active === false ? false : await isFeatureEnabled("FEATURE_WHATSAPP_CHAT");
    const whatsappNotifications = typeof featureWhatsappNotifications === "boolean"
      ? featureWhatsappNotifications
      : extensionId === "whatsapp-business" && active === false ? false : await isFeatureEnabled("FEATURE_WHATSAPP_NOTIFICATIONS");
    if (changesWhatsapp && (whatsappChat || whatsappNotifications) &&
      !await ensureExtensionInitialized("whatsapp-business")) {
      return res.status(500).json({ message: "Could not initialize WhatsApp Business." });
    }
    if (extensionId !== undefined && (typeof extensionId !== "string" || !validIds.has(extensionId) || typeof active !== "boolean")) {
      return res.status(400).json({ message: "Choose a valid extension and activation state." });
    }
    if (enabledExtensions !== undefined && (!Array.isArray(enabledExtensions) ||
      enabledExtensions.some((id: unknown) => typeof id !== "string" || !validIds.has(id.trim().toLowerCase())))) {
      return res.status(400).json({ message: "The extension list contains an unknown extension." });
    }

    if (Array.isArray(enabledExtensions) || (extensionId && active)) {
      for (const id of Array.isArray(enabledExtensions) ? enabledExtensions : [extensionId]) {
        const normalized = id.trim().toLowerCase();
        if (!registered.find((ext) => ext.id === normalized)?.active &&
          !await ensureExtensionInitialized(normalized)) {
          return res.status(500).json({ message: `Could not initialize extension ${normalized}.` });
        }
      }
    }

    let nextSet = new Set([
      ...currentList.filter((id) => validIds.has(id)),
      ...registered.filter((ext) => ext.active).map((ext) => ext.id),
    ]);
    if (extensionId) {
      if (active) nextSet.add(extensionId);
      else nextSet.delete(extensionId);
    }
    if (Array.isArray(enabledExtensions)) {
      nextSet = new Set(
        enabledExtensions.map((s: any) => String(s).trim().toLowerCase()).filter((id) => validIds.has(id))
      );
    }

    const booleanToggleMap: Array<[string, string, unknown]> = [
      ["FEATURE_WHATSAPP_CHAT", "whatsapp-business", featureWhatsappChat],
      ["FEATURE_POSTBUS_SHIPPING", "postbus-india-post", featurePostbusShipping],
      ["FEATURE_B2B_TAX_INVOICE", "b2b-tax-invoice", featureB2bTaxInvoice],
      ["FEATURE_ANNOUNCEMENT_BAR", "announcement-bar", featureAnnouncementBar],
      ["FEATURE_PINCODE_COD_GUARD", "pincode-cod-guard", featurePincodeCodGuard],
      ["FEATURE_GIFT_ORDER_NOTES", "gift-order-notes", featureGiftOrderNotes],
    ];

    for (const [featureKey, extId, val] of booleanToggleMap) {
      if (typeof val === "boolean") {
        await setFeatureState(featureKey, val);
        if (val) nextSet.add(extId);
        else nextSet.delete(extId);
      } else if (Array.isArray(enabledExtensions) || extId === extensionId) {
        await setFeatureState(featureKey, nextSet.has(extId));
      }
    }

    if (typeof featureWhatsappNotifications === "boolean") {
      await setFeatureState("FEATURE_WHATSAPP_NOTIFICATIONS", featureWhatsappNotifications);
    }
    if (changesWhatsapp) {
      if (extensionId === "whatsapp-business" && active === false && featureWhatsappNotifications === undefined) {
        await setFeatureState("FEATURE_WHATSAPP_NOTIFICATIONS", false);
      }
      if (whatsappChat || whatsappNotifications) nextSet.add("whatsapp-business");
      else nextSet.delete("whatsapp-business");
    }

    const nextExtensions = Array.from(nextSet);
    await AppSetting.findOneAndUpdate(
      { key: "ENABLED_EXTENSIONS" },
      { $set: { value: nextExtensions, updatedAt: new Date() } },
      { upsert: true, new: true }
    );

    if (whatsappPhone !== undefined) {
      await AppSetting.findOneAndUpdate(
        { key: "WHATSAPP_PHONE" },
        { $set: { value: String(whatsappPhone).trim(), updatedAt: new Date() } },
        { upsert: true, new: true }
      );
    }

    for (const ext of registered) {
      await activateExtensionRuntime(ext.id, nextSet.has(ext.id));
    }

    await createAuditLog({
      req,
      action: "UPDATE_EXTENSION_SETTINGS",
      entity: "AppSetting",
      details: {
        enabledExtensions: nextExtensions,
        hasWhatsappPhone: whatsappPhone !== undefined ? Boolean(String(whatsappPhone).trim()) : undefined,
      },
    });

    return getExtensionSettings(req, res);
  } catch (err: any) {
    logger.error("updateExtensionSettings error", err);
    return res.status(500).json({ message: "Failed to update extension settings" });
  } finally {
    release();
  }
};

// GET /api/settings/extensions/events (admin / super-admin)
export const getExtensionEvents = async (req: Request, res: Response) => {
  try {
    const extensionId = req.query.extensionId ? String(req.query.extensionId).trim().toLowerCase() : undefined;
    const rawStatus = req.query.status ? String(req.query.status).trim().toUpperCase() : undefined;
    const allowedStatuses = new Set<ExtensionEventStatus>(["SUCCESS", "ERROR", "INFO", "SKIPPED"]);
    const status =
      rawStatus && allowedStatuses.has(rawStatus as ExtensionEventStatus)
        ? (rawStatus as ExtensionEventStatus)
        : undefined;
    const limit = req.query.limit ? Number(req.query.limit) : 40;

    const events = await getRecentExtensionEvents({ extensionId, status, limit });
    return res.status(200).json({ events });
  } catch (err: any) {
    logger.error("getExtensionEvents error", err);
    return res.status(500).json({ message: "Failed to load extension activity logs" });
  }
};
