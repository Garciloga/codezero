import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { localeContext } from "../../../lib/localization/server";
import { peopleText } from "../../../lib/people-intelligence/i18n";
import { screeningEnabled, TOKEN_RE } from "../../../lib/screening/feature";
import { createServerSupabase } from "../../../lib/supabase-server";
import { ConsentActions } from "./consent-actions";
import s from "../../desempeno/desempeno.module.css";
import shell from "../../retro/public-shell.module.css";

export const metadata: Metadata = { robots: { index: false, follow: false }, referrer: "no-referrer" };
export const dynamic = "force-dynamic";

type Preview = { organization: string; role: string; purpose: string; consentState: string; status: string; expiresAt: string; warning: string } | null;

export default async function ConsentPage({ params }: { params: Promise<{ token: string }> }) {
  if (!screeningEnabled()) notFound();
  const { token } = await params;
  if (!TOKEN_RE.test(token ?? "")) notFound();
  const { locale } = await localeContext();
  const t = (v: string) => peopleText(locale, v);
  const supabase = await createServerSupabase();
  const { data } = await supabase.rpc("screening_consent_preview", { p_token: token });
  const p = data as Preview;

  return (
    <div className={shell.shell}>
    <main className={`${s.page} ${s.narrow}`}>
      <header className={s.hero}>
        <p className={s.eyebrow}>{t("Consentimiento")}</p>
        <header className="gx-heading"><h1>{p ? `${p.organization} · ${p.role}` : t("Enlace vencido o no disponible")}</h1></header>
        {p ? <p className={s.lead}>{p.purpose}</p> : <p className={s.lead}>{t("Si ya habías autorizado la verificación y quieres retirar tu consentimiento, puedes hacerlo aquí aunque el enlace haya vencido.")}</p>}
      </header>
      <section className={s.panel}>
        {p && (
          <>
            <h2>{t("Qué autorizas")}</h2>
            <ul>
              <li>{t("Que la empresa revise la información y los documentos que tú mismo le entregues para este proceso de selección.")}</li>
              <li>{t("Que contacte a las referencias que tú indiques.")}</li>
              <li>{t("La empresa no realiza consultas automáticas a autoridades ni usa una calificación automática; cada control lo revisa una persona.")}</li>
              <li>{t("Puedes retirar tu consentimiento en cualquier momento desde este mismo enlace.")}</li>
            </ul>
            <p className={s.callout}>{t("No envíes documentos personales por correo ni por formularios sin protección.")}</p>
          </>
        )}
        <ConsentActions token={token} consentState={p?.consentState ?? null} />
      </section>
    </main>
    </div>
  );
}
