// backend/src/extensions/whatsapp-business/types.ts
// Custom types and metadata schema for Whatsapp Business

export interface WhatsappBusinessMetadata {
  enabled: boolean;
  notes?: string;
  customData?: Record<string, any>;
}

export interface WhatsappBusinessConfig {
  apiKey?: string;
  webhookUrl?: string;
}
