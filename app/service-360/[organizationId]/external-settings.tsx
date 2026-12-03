import Link from "next/link";
import type { COPY } from "../../../lib/service360/copy";
import type { Service360Locale } from "../../../lib/service360/values";
import { configureExternalChannel } from "./actions";
import styles from "../workspace.module.css";

type Channel = { id: string; name: string; brand_id: string; active: boolean };
type Brand = { id: string; name: string };

export default function ExternalSettings({ organizationId, language, copy: t, channels, brands }: {
  organizationId: string;
  language: Service360Locale;
  copy: (typeof COPY)[Service360Locale];
  channels: Channel[];
  brands: Brand[];
}) {
  const configure = configureExternalChannel.bind(null, organizationId, language);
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
    {channels.map((channel) => <details key={channel.id}>
      <summary>{channel.name} · {brands.find(({ id }) => id === channel.brand_id)?.name} · {channel.active ? t.channelActive : t.channelRevoked}</summary>
      <p><code translate="no">/api/service-360/channels/{channel.id}/events</code></p>
      <p><code translate="no">/api/service-360/channels/{channel.id}/deliveries</code></p>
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
  </section>;
}
