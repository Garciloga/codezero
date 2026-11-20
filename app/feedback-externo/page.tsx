import { notFound } from "next/navigation";
import { performanceReviewsEnabled } from "../../lib/perf/feature";
import { createServerSupabase } from "../../lib/supabase-server";
import { localeContext } from "../../lib/localization/server";
import { dateLocale, externalLocale, feedbackCopy } from "../../lib/external-pages-i18n";
import { ExternalFeedbackForm } from "./form";
import s from "../desempeno/desempeno.module.css";

export const dynamic = "force-dynamic";
export const metadata = { title: "Feedback", robots: { index: false, follow: false }, referrer: "no-referrer" };

type Preview = { campaign: string; subject: string; type: string; expiresAt: string };

export default async function ExternalFeedbackPage({ searchParams }: { searchParams: Promise<{ token?: string }> }) {
  if (!performanceReviewsEnabled()) notFound();
  const { token } = await searchParams;
  if (typeof token !== "string" || !/^[a-f0-9]{64}$/.test(token)) notFound();
  const locale = externalLocale((await localeContext()).locale);
  const t = feedbackCopy(locale);
  const supabase = await createServerSupabase();
  const { data } = await supabase.rpc("perf_external_invitation_preview", { p_token: token });
  const p = data as Preview | null;
  return <main className={s.page} lang={locale}>
    <section className={s.panel}>
      {!p ? <>
        <h1>{t.unavailableTitle}</h1>
        <p>{t.unavailable}</p>
      </> : <>
        <h1>{t.title(p.subject)}</h1>
        <p className={s.muted}>{p.campaign} · {t.expires} {new Date(p.expiresAt).toLocaleDateString(dateLocale[locale])}</p>
        <p>{t.intro}</p>
        <ExternalFeedbackForm token={token} copy={{ q: t.q, scale: t.scale, comment: t.comment, submit: t.submit, thanks: t.thanks, error: t.error }} />
      </>}
    </section>
  </main>;
}
