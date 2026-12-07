// backend/src/extensions/b2b-tax-invoice/types.ts
// Custom types and metadata schema for B2B Tax Invoice extension.

export interface B2bTaxInvoiceMetadata {
  requestTaxInvoice?: boolean;
  buyerGstin?: string;
  buyerLegalName?: string;
  poNumber?: string;
  notes?: string;
  customData?: Record<string, any>;
}

export interface B2bTaxInvoiceConfig {
  legalName: string;
  gstin: string;
  stateCode: string;
  defaultHsnCode: string;
  gstRatePercent: number;
  invoicePrefix: string;
  includeTaxBreakdown: boolean;
}

