// Drains Service 360° outbound queues (Resend, WhatsApp, Telegram, Messenger, SMS) in bounded batches.
// Every send goes through the claim/ack queue, so a run never sends a reply twice.
import { parseResendConfig } from "./resend.ts";
import { sendNextResendReply } from "./resend-send.ts";
import { parseWhatsAppConfig } from "./whatsapp.ts";
import { sendNextWhatsAppReply } from "./whatsapp-send.ts";
import { parseTelegramConfig, sendNextTelegramReply } from "./telegram.ts";
import { parseMessengerConfig, sendNextMessengerReply } from "./messenger.ts";
import { parseSmsConfig, sendNextSmsReply } from "./twilio-sms.ts";

export type Rpc = (name: string, parameters: Record<string, unknown>) => Promise<unknown>;
type Sender = { provider: "resend" | "whatsapp" | "telegram" | "messenger" | "sms"; next: () => Promise<string> };
export type DrainSummary = Record<Sender["provider"], { sent: number; retry: number; failed: number; unavailable: number }>;

export const OUTBOUND_PER_CHANNEL = 20;

export function outboundSenders(env: Record<string, string | undefined>, rpc: Rpc, fetcher: typeof fetch = fetch): Sender[] {
  const senders: Sender[] = [];
  const resend = env.SERVICE360_RESEND_CONFIG ? parseResendConfig(env.SERVICE360_RESEND_CONFIG) : null;
  if (resend && env.SERVICE360_RESEND_SENDING_KEY) {
    for (const account of resend.accounts)
      senders.push({ provider: "resend", next: () => sendNextResendReply(account, resend.routingKey, env.SERVICE360_RESEND_SENDING_KEY!, rpc) });
  }
  const version = env.SERVICE360_WHATSAPP_GRAPH_VERSION, accessToken = env.SERVICE360_WHATSAPP_ACCESS_TOKEN;
  if (env.SERVICE360_WHATSAPP_CONFIG && version && /^v\d{1,3}\.\d{1,2}$/.test(version) && accessToken) {
    for (const app of parseWhatsAppConfig(env.SERVICE360_WHATSAPP_CONFIG).values())
      for (const account of app.accounts)
        senders.push({ provider: "whatsapp", next: () => sendNextWhatsAppReply(account, app.routingKey, { version, accessToken }, rpc) });
  }
  for (const bot of parseTelegramConfig(env.SERVICE360_TELEGRAM_CONFIG).values())
    senders.push({ provider: "telegram", next: () => sendNextTelegramReply(bot, rpc, fetcher) });
  const messengerVersion = env.SERVICE360_MESSENGER_GRAPH_VERSION;
  if (messengerVersion) {
    for (const page of parseMessengerConfig(env.SERVICE360_MESSENGER_CONFIG).values())
      senders.push({ provider: "messenger", next: () => sendNextMessengerReply(page, messengerVersion, rpc, fetcher) });
  }
  for (const account of parseSmsConfig(env.SERVICE360_TWILIO_SMS_CONFIG).values())
    senders.push({ provider: "sms", next: () => sendNextSmsReply(account, rpc, fetcher) });
  return senders;
}

// Each channel sends until its queue is empty, it fails to reach the database, or it hits the per-run cap.
export async function drainOutbound(senders: readonly Sender[], deadline: number, perChannel = OUTBOUND_PER_CHANNEL, now = Date.now) {
  const blank = () => ({ sent: 0, retry: 0, failed: 0, unavailable: 0 });
  const summary: DrainSummary = { resend: blank(), whatsapp: blank(), telegram: blank(), messenger: blank(), sms: blank() };
  for (const sender of senders) {
    for (let i = 0; i < perChannel && now() < deadline; i += 1) {
      let outcome: string;
      try { outcome = await sender.next(); } catch { outcome = "unavailable"; }
      if (outcome === "empty") break;
      const bucket = summary[sender.provider];
      if (outcome === "sent" || outcome === "retry" || outcome === "failed") bucket[outcome] += 1;
      else { bucket.unavailable += 1; break; }
      if (outcome === "retry") break;
    }
  }
  return summary;
}
