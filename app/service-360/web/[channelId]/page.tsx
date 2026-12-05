import type { Metadata } from "next";
import Link from "next/link";
import { WEB_THEMES } from "../../../../lib/service360/brand-theme";
import { PORTAL_COPY } from "../../../../lib/service360/portal-copy";
import { createAdminSupabase } from "../../../../lib/admin";
import { isOption, isService360Id, LOCALES } from "../../../../lib/service360/values";
import { WEB_COPY } from "../../../../lib/service360/web-copy";
import Conversation from "./conversation";
import styles from "./web.module.css";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { robots: { index: false, follow: false } };

export default async function WebChannel({ params, searchParams }: {
  params: Promise<{ channelId: string }>;
  searchParams: Promise<{ lang?: string }>;
}) {
  const [{ channelId }, { lang }] = await Promise.all([params, searchParams]);
  const language = isOption(LOCALES, lang) ? lang : "es";
  const copy = WEB_COPY[language];
  let channel: { kind: "chat" | "form"; name: string; theme: typeof WEB_THEMES[number]; welcome: string } | undefined;
  if (isService360Id(channelId)) {
    try {
      const { data } = await createAdminSupabase().rpc("service360_web", {
        p_channel: channelId, p_action: "describe", p_thread: null, p_request: null, p_subject: null, p_body: null,
      });
      if (data?.status === "available" && isOption(["chat", "form"], data.kind) && typeof data.name === "string") {
        channel = { kind: data.kind, name: data.name, theme: isOption(WEB_THEMES, data.theme) ? data.theme : "emerald",
          welcome: typeof data.widget?.welcome === "string" ? data.widget.welcome.slice(0, 280) : "" };
      }
    } catch {
      // An unavailable channel never reveals its configuration to visitors.
    }
  }
  return <main className={styles.page} data-theme={channel?.theme} lang={language}>
    <div className={styles.panel}>
      {channel ? <>
        <p className={styles.kind}>{copy[channel.kind]}</p>
        <h1>{channel.name}</h1>
        {channel.welcome && <p>{channel.welcome}</p>}
        <p><Link href="/service-360/portal">{PORTAL_COPY[language].title}</Link></p>
        <Conversation key={channelId} channelId={channelId.toLowerCase()} kind={channel.kind} language={language} />
      </> : <h1>{copy.unavailable}</h1>}
    </div>
  </main>;
}
