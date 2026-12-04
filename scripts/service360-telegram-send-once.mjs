import { createClient } from "@supabase/supabase-js";
import { parseTelegramConfig, sendNextTelegramReply } from "../lib/service360/telegram.ts";

try {
  const [botKey, send] = process.argv.slice(2);
  if (send !== "--send") throw new Error("USAGE");
  const bot = parseTelegramConfig(process.env.SERVICE360_TELEGRAM_CONFIG).get(botKey);
  if (!bot || !process.env.NEXT_PUBLIC_SUPABASE_URL || !process.env.SUPABASE_SECRET_KEY) throw new Error("CONFIG");
  const db = createClient(process.env.NEXT_PUBLIC_SUPABASE_URL, process.env.SUPABASE_SECRET_KEY, {
    auth: { autoRefreshToken: false, persistSession: false },
  });
  const result = await sendNextTelegramReply(bot, async (name, args) => {
    const { data, error } = await db.rpc(name, args);
    if (error) throw new Error("DATABASE");
    return data;
  });
  console.log(result);
  if (result === "unavailable") process.exitCode = 1;
} catch {
  console.error("Service 360° Telegram worker stopped. Check its configuration and database connection.");
  process.exitCode = 1;
}
