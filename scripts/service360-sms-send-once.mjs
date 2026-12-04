import { createClient } from "@supabase/supabase-js";
import { parseSmsConfig, sendNextSmsReply } from "../lib/service360/twilio-sms.ts";

try {
  const [accountKey, send] = process.argv.slice(2);
  if (send !== "--send") throw new Error("USAGE");
  const account = parseSmsConfig(process.env.SERVICE360_TWILIO_SMS_CONFIG).get(accountKey);
  if (!account || !process.env.NEXT_PUBLIC_SUPABASE_URL || !process.env.SUPABASE_SECRET_KEY) throw new Error("CONFIG");
  const db = createClient(process.env.NEXT_PUBLIC_SUPABASE_URL, process.env.SUPABASE_SECRET_KEY, {
    auth: { autoRefreshToken: false, persistSession: false },
  });
  const result = await sendNextSmsReply(account, async (name, args) => {
    const { data, error } = await db.rpc(name, args);
    if (error) throw new Error("DATABASE");
    return data;
  });
  console.log(result);
  if (result === "unavailable") process.exitCode = 1;
} catch {
  console.error("Service 360° SMS worker stopped. Check its configuration and database connection.");
  process.exitCode = 1;
}
