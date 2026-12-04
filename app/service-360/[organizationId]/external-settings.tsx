import Link from "next/link";
import type { COPY } from "../../../lib/service360/copy";
import type { Service360Locale } from "../../../lib/service360/values";
import { PHONE_COPY } from "../../../lib/service360/phone-copy";
import { WEB_COPY } from "../../../lib/service360/web-copy";
import { configureAttachmentRetention, configureExternalChannel, configureWebEmbed, createWebChannel, enablePhoneChannel, purgeExpiredAttachments } from "./actions";
import { ATTACHMENTS_COPY, RETENTION_OPTIONS } from "../../../lib/service360/attachments-copy";
import { embedSnippet } from "../../../lib/service360/web-embed";
import styles from "../workspace.module.css";

type Channel = { id: string; name: string; brand_id: string; active: boolean; web_kind: "chat" | "form" | null; phone_enabled: boolean; web_embed_origins?: string[] | null };
type Brand = { id: string; name: string };
const ORIGIN_EXAMPLE = ["https:/", "www.example.com"].join("/");

export default function ExternalSettings({ organizationId, language, copy: t, channels, brands, appOrigin, retentionDays }: {
  organizationId: string;
  language: Service360Locale;
  copy: (typeof COPY)[Service360Locale];
  channels: Channel[];
  brands: Brand[];
  appOrigin: string;
  retentionDays: number | null;
}) {
  const attachments = ATTACHMENTS_COPY[language];
  const embed = configureWebEmbed.bind(null, organizationId, language);
  const configure = configureExternalChannel.bind(null, organizationId, language);
  const createWeb = createWebChannel.bind(null, organizationId, language);
  const web = WEB_COPY[language];
  const phone = PHONE_COPY[language];
  return <section>
    <h3>{t.channels}</h3>
    <p><Link href="/guias/garciloga-service-360-canales-externos">{t.channelHelp}</Link></p>
    <p><Link href="/guias/garciloga-service-360-correo">{t.emailHelp}</Link></p>
    <form className={styles.form} action={configure}>
      <input type="hidden" name="operation" value="create" />
      <label>{t.name}<input name="name" required maxLength={120} /></label>
      <label>{t.brand}<select name="brand" defaultValue="" required>
        <option value="" disabled>{t.brand}</option>
        {brands.map(({ id, name }) => <option key={id} value={id}>{name}</option>)}
      </select></label>
      <label>{t.credentialDigest}<input name="digest" required pattern="[a-fA-F0-9]{64}" maxLength={64}
        autoComplete="off" spellCheck={false} /></label>
      <button type="submit" disabled={brands.length === 0}>{t.addChannel}</button>
    </form>
    {channels.filter((channel) => !channel.web_kind).map((channel) => <details key={channel.id}>
      <summary>{channel.name} · {brands.find(({ id }) => id === channel.brand_id)?.name} · {channel.active ? t.channelActive : t.channelRevoked}</summary>
      {channel.phone_enabled ? <p>{phone.phoneChannel}</p> : <>
        <p><code translate="no">/api/service-360/channels/{channel.id}/events</code></p>
        <p><code translate="no">/api/service-360/channels/{channel.id}/deliveries</code></p>
        {channel.active && <form action={enablePhoneChannel.bind(null, organizationId, language, channel.id)}>
          <button type="submit">{phone.enablePhone}</button>
        </form>}
      </>}
      <form className={styles.form} action={configure}>
        <input type="hidden" name="operation" value="rotate" />
        <input type="hidden" name="channel" value={channel.id} />
        <label>{t.credentialDigest}<input name="digest" required pattern="[a-fA-F0-9]{64}" maxLength={64}
          autoComplete="off" spellCheck={false} /></label>
        <button type="submit">{t.rotateChannel}</button>
      </form>
      {channel.active && <form className={styles.form} action={configure}>
        <input type="hidden" name="operation" value="revoke" />
        <input type="hidden" name="channel" value={channel.id} />
        <button type="submit">{t.revokeChannel}</button>
      </form>}
    </details>)}
    <h3>{web.channels}</h3>
    <p><Link href="/guias/garciloga-service-360-chat-formularios">{web.guide}</Link></p>
    <form className={styles.form} action={createWeb}>
      <label>{t.name}<input name="name" required maxLength={120} /></label>
      <label>{t.brand}<select name="brand" defaultValue="" required>
        <option value="" disabled>{t.brand}</option>
        {brands.map(({ id, name }) => <option key={id} value={id}>{name}</option>)}
      </select></label>
      <label>{web.kind}<select name="kind"><option value="chat">{web.chat}</option><option value="form">{web.form}</option></select></label>
      <button type="submit" disabled={brands.length === 0}>{web.create}</button>
    </form>
    {channels.map((channel) => channel.web_kind && <details key={channel.id}>
      <summary>{channel.name} · {web[channel.web_kind]} · {channel.active ? t.channelActive : t.channelRevoked}</summary>
      {channel.active && <>
        <p><Link href={`/service-360/web/${channel.id}?lang=${language}`}>{web.open}</Link></p>
        <form className={styles.form} action={configure}>
          <input type="hidden" name="operation" value="revoke" />
          <input type="hidden" name="channel" value={channel.id} />
          <button type="submit">{web.pause}</button>
        </form>
        {channel.web_kind === "chat" && <section aria-label={web.embedTitle}>
          <h4>{web.embedTitle}</h4>
          <form className={styles.form} action={embed}>
            <input type="hidden" name="channel" value={channel.id} />
            <label>{web.embedOrigins}<textarea name="origins" rows={3} maxLength={1200} spellCheck={false}
              defaultValue={(channel.web_embed_origins ?? []).join("\n")} placeholder={ORIGIN_EXAMPLE} /></label>
            <button type="submit">{web.embedSave}</button>
          </form>
          {channel.web_embed_origins?.length
            ? <label>{web.embedSnippet}<textarea readOnly rows={3} spellCheck={false}
                value={embedSnippet(appOrigin, channel.id, language)} /></label>
            : <p>{web.embedNone}</p>}
        </section>}
      </>}
    </details>)}
    <h3>{attachments.retentionTitle}</h3>
    <p>{attachments.retentionHint}</p>
    <form className={styles.form} action={configureAttachmentRetention.bind(null, organizationId, language)}>
      <label>{attachments.retentionLabel}<select name="days" defaultValue={retentionDays === null ? "keep" : String(retentionDays)}>
        <option value="keep">{attachments.keep}</option>
        {RETENTION_OPTIONS.map((days) => <option key={days} value={days}>{days} {attachments.days}</option>)}
      </select></label>
      <button type="submit">{attachments.retentionSave}</button>
    </form>
    {retentionDays !== null && <form action={purgeExpiredAttachments.bind(null, organizationId, language)}>
      <button type="submit">{attachments.purge}</button>
    </form>}
  </section>;
}
