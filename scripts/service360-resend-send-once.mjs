import { createClient } from "@supabase/supabase-js";
import { parseResendConfig } from "../lib/service360/resend.ts";
import { sendNextResendReply } from "../lib/service360/resend-send.ts";

try {
  const [channelId, send] = process.argv.slice(2);
  if (send !== "--send") throw new Error("USAGE");
  const config = parseResendConfig(process.env.SERVICE360_RESEND_CONFIG);
  const account = config?.accounts.find((item) => item.channelId === channelId?.toLowerCase());
  const apiKey = process.env.SERVICE360_RESEND_SENDING_KEY;
  if (!config || !account || !apiKey || !process.env.NEXT_PUBLIC_SUPABASE_URL || !process.env.SUPABASE_SECRET_KEY) {
    throw new Error("CONFIG");
  }
  const db = createClient(process.env.NEXT_PUBLIC_SUPABASE_URL, process.env.SUPABASE_SECRET_KEY, {
    auth: { autoRefreshToken: false, persistSession: false },
  });
  const result = await sendNextResendReply(account, config.routingKey, apiKey, async (name, args) => {
    const { data, error } = await db.rpc(name, args);
    if (error) throw new Error("DATABASE");
    return data;
  });
  console.log(result);
  if (result === "unavailable") process.exitCode = 1;
} catch {
  console.error("Service 360° Resend worker stopped. Check its configuration and database connection.");
  process.exitCode = 1;
}
