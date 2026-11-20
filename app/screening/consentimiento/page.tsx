import { notFound } from "next/navigation";
import { createServerSupabase } from "../../../lib/supabase-server";
import { localeContext } from "../../../lib/localization/server";
import { consentCopy, externalLocale } from "../../../lib/external-pages-i18n";
import { ConsentDecision } from "./consent-decision";
import s from "../screening.module.css";

export const dynamic = "force-dynamic";
export const metadata = { title: "Screening", robots: { index: false, follow: false }, referrer: "no-referrer" };

type Preview = { organization: string | null; role: string; purpose: string; consentState: string; linkExpired: boolean };

export default async function ScreeningConsentPage({ searchParams }: { searchParams: Promise<{ token?: string }> }) {
  const { token } = await searchParams;
  if (typeof token !== "string" || !/^[a-f0-9]{64}$/.test(token)) notFound();
  const locale = externalLocale((await localeContext()).locale);
  const t = consentCopy(locale);
  const supabase = await createServerSupabase();
  const { data } = await supabase.rpc("screening_consent_preview", { p_token: token });
  const p = data as Preview | null;
  if (!p) return <main className={s.page} lang={locale}><section className={s.panel}><h1>{t.unavailableTitle}</h1><p>{t.unavailable}</p></section></main>;
  return <main className={s.page} lang={locale}>
    <section className={s.panel}>
      <h1>{t.title}</h1>
      <p>{t.ask(p.organization ?? t.company, p.role)}</p>
      <p>{t.purpose}: {p.purpose}.</p>
      <ul>{t.points.map(x => <li key={x}>{x}</li>)}</ul>
      <p className={s.muted}>{t.warning}</p>
      <ConsentDecision token={token} consentState={p.consentState} linkExpired={p.linkExpired}
        copy={{ confirm: t.confirm, grant: t.grant, decline: t.decline, granted: t.granted, withdraw: t.withdraw, declined: t.declined, withdrawn: t.withdrawn, error: t.error }} />
    </section>
  </main>;
}
