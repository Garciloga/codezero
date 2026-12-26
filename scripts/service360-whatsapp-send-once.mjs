import { createClient } from "@supabase/supabase-js";
import { parseWhatsAppConfig } from "../lib/service360/whatsapp.ts";
import { sendNextWhatsAppReply } from "../lib/service360/whatsapp-send.ts";

try {
  const [appKey, channelId, send] = process.argv.slice(2);
  if (send !== "--send") throw new Error("USAGE");
  const app = parseWhatsAppConfig(process.env.SERVICE360_WHATSAPP_CONFIG).get(appKey);
  const account = app?.accounts.find((item) => item.channelId === channelId?.toLowerCase());
  const version = process.env.SERVICE360_WHATSAPP_GRAPH_VERSION;
  const accessToken = process.env.SERVICE360_WHATSAPP_ACCESS_TOKEN;
  if (!app || !account || !version || !/^v\d{1,3}\.\d{1,2}$/.test(version) || !accessToken ||
      !process.env.NEXT_PUBLIC_SUPABASE_URL || !process.env.SUPABASE_SECRET_KEY) throw new Error("CONFIG");

  const db = createClient(process.env.NEXT_PUBLIC_SUPABASE_URL, process.env.SUPABASE_SECRET_KEY, {
    auth: { autoRefreshToken: false, persistSession: false },
  });
  const result = await sendNextWhatsAppReply(account, app.routingKey, { version, accessToken }, async (name, args) => {
    const { data, error } = await db.rpc(name, args);
    if (error) throw new Error("DATABASE");
    return data;
  });
  console.log(result);
  if (result === "unavailable") process.exitCode = 1;
} catch {
  console.error("Service 360° WhatsApp worker stopped. Check its configuration and database connection.");
  process.exitCode = 1;
}
