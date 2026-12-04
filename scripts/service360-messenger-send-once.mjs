import { createClient } from "@supabase/supabase-js";
import { parseMessengerConfig, sendNextMessengerReply } from "../lib/service360/messenger.ts";

try {
  const [pageKey, send] = process.argv.slice(2);
  if (send !== "--send") throw new Error("USAGE");
  const page = parseMessengerConfig(process.env.SERVICE360_MESSENGER_CONFIG).get(pageKey);
  const version = process.env.SERVICE360_MESSENGER_GRAPH_VERSION;
  if (!page || !version || !process.env.NEXT_PUBLIC_SUPABASE_URL || !process.env.SUPABASE_SECRET_KEY) throw new Error("CONFIG");
  const db = createClient(process.env.NEXT_PUBLIC_SUPABASE_URL, process.env.SUPABASE_SECRET_KEY, {
    auth: { autoRefreshToken: false, persistSession: false },
  });
  const result = await sendNextMessengerReply(page, version, async (name, args) => {
    const { data, error } = await db.rpc(name, args);
    if (error) throw new Error("DATABASE");
    return data;
  });
  console.log(result);
  if (result === "unavailable") process.exitCode = 1;
} catch {
  console.error("Service 360° Messenger worker stopped. Check its configuration and database connection.");
  process.exitCode = 1;
}
