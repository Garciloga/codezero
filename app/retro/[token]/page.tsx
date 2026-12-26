import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { localeContext } from "../../../lib/localization/server";
import { peopleText } from "../../../lib/people-intelligence/i18n";
import { externalFeedbackEnabled } from "../../../lib/perf/feature";
import { createServerSupabase } from "../../../lib/supabase-server";
import { GuestFeedbackForm } from "./feedback-form";
import s from "../../desempeno/desempeno.module.css";
import shell from "../public-shell.module.css";

// Private bearer link: never indexed, never leaked through the Referer header.
export const metadata: Metadata = { robots: { index: false, follow: false }, referrer: "no-referrer" };
export const dynamic = "force-dynamic";

type Preview = { campaign: string; subject: string; type: string; expiresAt: string; privacy: string; questions: { key: string; label: string }[] } | null;

export default async function GuestFeedbackPage({ params }: { params: Promise<{ token: string }> }) {
  if (!externalFeedbackEnabled()) notFound();
  const { token } = await params;
  const { locale } = await localeContext();
  const t = (v: string) => peopleText(locale, v);
  const valid = /^[a-f0-9]{64}$/.test(token ?? "");
  const supabase = await createServerSupabase();
  const { data } = valid ? await supabase.rpc("perf_external_invitation_preview", { p_token: token }) : { data: null };
  const preview = data as Preview;

  return (
    <div className={shell.shell}>
    <main className={`${s.page} ${s.narrow}`}>
      <header className={s.hero}>
        <p className={s.eyebrow}>{t("Retroalimentación externa")}</p>
        <header className="gx-heading"><h1>{preview ? `${t("Tu opinión sobre")} ${preview.subject}` : t("Enlace no disponible")}</h1></header>
        {preview ? (
          <p className={s.lead}>{preview.campaign} · {t("Respuestas confidenciales; la empresa solo ve promedios de 3 o más personas al cerrar el periodo.")}</p>
        ) : (
          <p className={s.lead}>{t("Este enlace ya se usó, venció o fue revocado. Si crees que es un error, pide una nueva invitación a quien te escribió.")}</p>
        )}
      </header>
      {preview && <section className={s.panel}><GuestFeedbackForm token={token} questions={preview.questions} /></section>}
    </main>
    </div>
  );
}
