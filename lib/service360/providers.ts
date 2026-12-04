/**
 * Service 360° omnichannel provider registry.
 *
 * Every adapter feeds the same inbox through the external channel API
 * (`/api/service-360/channels/<id>/events` and `/deliveries`). This module
 * declares what each provider can do and reports its configuration status
 * from server environment *presence only*. A provider is never reported as
 * active: "configured" means credentials exist; activation still requires a
 * registered channel account and a verified sandbox run.
 */
export const SERVICE360_PROVIDERS = [
  "whatsapp", "resend", "twilio_voice", "twilio_sms", "instagram", "messenger",
  "telegram", "external_form", "generic_api", "custom_webhook", "web_chat",
] as const;
export type Service360Provider = (typeof SERVICE360_PROVIDERS)[number];

export type ProviderCapabilities = {
  inbound: boolean;
  outbound: boolean;
  media: readonly ("image" | "video" | "audio" | "document" | "location")[];
  deliveryReceipts: boolean;
  readReceipts: boolean;
  /** Hours after the customer's last message during which free-form replies are allowed. */
  replyWindowHours: number | null;
  templatesOutsideWindow: boolean;
  signedWebhooks: boolean;
};

export type ProviderDefinition = {
  id: Service360Provider;
  label: string;
  /** Server environment variables that must be present (names only, never values). */
  env: readonly string[];
  /** Adapter implemented in this repository, or pending an external contract. */
  adapter: "implemented" | "generic_api" | "pending";
  capabilities: ProviderCapabilities;
};

const none: ProviderCapabilities["media"] = [];

export const PROVIDER_DEFINITIONS: Record<Service360Provider, ProviderDefinition> = {
  whatsapp: { id: "whatsapp", label: "WhatsApp Business Cloud API", env: ["SERVICE360_WHATSAPP_CONFIG", "SERVICE360_WHATSAPP_GRAPH_VERSION", "SERVICE360_WHATSAPP_ACCESS_TOKEN"], adapter: "implemented",
    capabilities: { inbound: true, outbound: true, media: ["image", "video", "audio", "document", "location"], deliveryReceipts: true, readReceipts: true, replyWindowHours: 24, templatesOutsideWindow: true, signedWebhooks: true } },
  resend: { id: "resend", label: "Correo · Resend", env: ["SERVICE360_RESEND_CONFIG", "SERVICE360_RESEND_RECEIVING_KEY", "SERVICE360_RESEND_SENDING_KEY"], adapter: "implemented",
    capabilities: { inbound: true, outbound: true, media: ["document", "image"], deliveryReceipts: true, readReceipts: false, replyWindowHours: null, templatesOutsideWindow: false, signedWebhooks: true } },
  twilio_voice: { id: "twilio_voice", label: "Telefonía · Twilio Voice", env: ["SERVICE360_TWILIO_CONFIG"], adapter: "implemented",
    capabilities: { inbound: true, outbound: false, media: ["audio"], deliveryReceipts: false, readReceipts: false, replyWindowHours: null, templatesOutsideWindow: false, signedWebhooks: true } },
  twilio_sms: { id: "twilio_sms", label: "SMS · Twilio", env: ["SERVICE360_TWILIO_SMS_CONFIG"], adapter: "generic_api",
    capabilities: { inbound: true, outbound: true, media: none, deliveryReceipts: true, readReceipts: false, replyWindowHours: null, templatesOutsideWindow: false, signedWebhooks: true } },
  instagram: { id: "instagram", label: "Instagram Messaging", env: ["SERVICE360_INSTAGRAM_CONFIG"], adapter: "pending",
    capabilities: { inbound: true, outbound: true, media: ["image", "video", "audio"], deliveryReceipts: false, readReceipts: true, replyWindowHours: 24, templatesOutsideWindow: false, signedWebhooks: true } },
  messenger: { id: "messenger", label: "Facebook Messenger", env: ["SERVICE360_MESSENGER_CONFIG"], adapter: "pending",
    capabilities: { inbound: true, outbound: true, media: ["image", "video", "audio", "document"], deliveryReceipts: true, readReceipts: true, replyWindowHours: 24, templatesOutsideWindow: false, signedWebhooks: true } },
  telegram: { id: "telegram", label: "Telegram", env: ["SERVICE360_TELEGRAM_CONFIG"], adapter: "pending",
    capabilities: { inbound: true, outbound: true, media: ["image", "video", "audio", "document", "location"], deliveryReceipts: false, readReceipts: false, replyWindowHours: null, templatesOutsideWindow: false, signedWebhooks: true } },
  external_form: { id: "external_form", label: "Formularios externos", env: [], adapter: "generic_api",
    capabilities: { inbound: true, outbound: false, media: none, deliveryReceipts: false, readReceipts: false, replyWindowHours: null, templatesOutsideWindow: false, signedWebhooks: false } },
  generic_api: { id: "generic_api", label: "API genérica", env: [], adapter: "implemented",
    capabilities: { inbound: true, outbound: true, media: none, deliveryReceipts: true, readReceipts: false, replyWindowHours: null, templatesOutsideWindow: false, signedWebhooks: false } },
  custom_webhook: { id: "custom_webhook", label: "Webhooks personalizados", env: [], adapter: "generic_api",
    capabilities: { inbound: true, outbound: true, media: none, deliveryReceipts: true, readReceipts: false, replyWindowHours: null, templatesOutsideWindow: false, signedWebhooks: false } },
  web_chat: { id: "web_chat", label: "Chat web", env: [], adapter: "implemented",
    capabilities: { inbound: true, outbound: true, media: ["document"], deliveryReceipts: false, readReceipts: false, replyWindowHours: null, templatesOutsideWindow: false, signedWebhooks: false } },
};

export type ProviderStatus = "pending_adapter" | "not_configured" | "configured";

/** Status from env presence. Never returns "active": that requires a registered account and sandbox evidence. */
export function providerStatus(id: Service360Provider, env: Record<string, string | undefined> = process.env): ProviderStatus {
  const definition = PROVIDER_DEFINITIONS[id];
  if (definition.adapter === "pending") return "pending_adapter";
  return definition.env.every((name) => typeof env[name] === "string" && env[name]!.trim() !== "") ? "configured" : "not_configured";
}

export function providerSupports(id: Service360Provider, media: ProviderCapabilities["media"][number]) {
  return PROVIDER_DEFINITIONS[id].capabilities.media.includes(media);
}

/** Decides whether an outbound reply can be free text, needs a template, or is blocked. */
export function outboundMode(id: Service360Provider, lastCustomerMessageAt: Date | null, now = new Date()): "free_text" | "template_required" | "blocked" {
  const { outbound, replyWindowHours, templatesOutsideWindow } = PROVIDER_DEFINITIONS[id].capabilities;
  if (!outbound) return "blocked";
  if (replyWindowHours === null) return "free_text";
  const age = lastCustomerMessageAt ? now.getTime() - lastCustomerMessageAt.getTime() : Infinity;
  if (age >= 0 && age < replyWindowHours * 3_600_000) return "free_text";
  return templatesOutsideWindow ? "template_required" : "blocked";
}
