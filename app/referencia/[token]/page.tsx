import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { localeContext } from "../../../lib/localization/server";
import { st } from "../../../lib/screening/i18n";
import { screeningEnabled, TOKEN_RE } from "../../../lib/screening/feature";
import { createServerSupabase } from "../../../lib/supabase-server";
import { ActionForm } from "../../screening/ui";
import { submitReferenceAction } from "./actions";
import s from "../../desempeno/desempeno.module.css";
import shell from "../../retro/public-shell.module.css";

export const metadata: Metadata = { robots: { index: false, follow: false }, referrer: "no-referrer" };
export const dynamic = "force-dynamic";

type Preview = { organization: string; candidate: string; company: string; refereeName: string; declaredPosition: string | null; declaredStart: string | null; declaredEnd: string | null; declaredResponsibilities: string | null; alreadyResponded: boolean } | null;

export default async function ReferencePage({ params }: { params: Promise<{ token: string }> }) {
  if (!screeningEnabled()) notFound();
  const { token } = await params;
  if (!TOKEN_RE.test(token ?? "")) notFound();
  const { locale } = await localeContext();
  const t = (v: string) => st(locale, v);
  const supabase = await createServerSupabase();
  const { data } = await supabase.rpc("screening_reference_preview", { p_token: token });
  const p = data as Preview;
  const yn = [{ id: "yes", label: "Sí" }, { id: "partially", label: "Parcialmente" }, { id: "no", label: "No" }];
  return (
    <div className={shell.shell}>
      <main className={`${s.page} ${s.narrow}`}>
        <header className={s.hero}>
          <p className={s.eyebrow}>{t("Referencia laboral")}</p>
          <header className="gx-heading"><h1>{p ? p.organization : t("Enlace vencido o no disponible")}</h1></header>
          {p && <p className={s.lead}>{t("Hola")} {p.refereeName}. {p.candidate} {t("te indicó como referencia laboral en")} {p.company} {t("y autorizó esta verificación.")}</p>}
        </header>
        {p && (p.alreadyResponded ? <p className={s.callout}>{t("Ya registramos tu respuesta. Gracias.")}</p> : (
          <section className={s.panel}>
            <h2>{t("Información declarada por la persona candidata")}</h2>
            <ul>
              <li>{t("Puesto")}: {p.declaredPosition ?? "—"}</li>
              <li>{t("Periodo")}: {p.declaredStart ?? "—"} → {p.declaredEnd ?? "—"}</li>
              {p.declaredResponsibilities && <li>{t("Responsabilidades")}: {p.declaredResponsibilities}</li>}
            </ul>
            <p className={s.muted}>{t("Solo confirmamos hechos laborales. No respondas sobre salud, vida personal, familia, religión, origen, opiniones políticas ni otros datos sensibles, y evita valoraciones subjetivas.")}</p>
            <ActionForm action={submitReferenceAction} submit="Enviar respuesta" hidden={{ token }} fields={[
              { name: "referee_role", label: "Tu puesto en esa época", max: 160 },
              { name: "worked_together", label: "Relación laboral (jefe directo, colega, RR. HH.…)", max: 160 },
              { name: "position_confirmed", label: "¿Confirmas el puesto?", type: "select", options: yn },
              { name: "position_actual", label: "Si no coincide, ¿cuál era el puesto?", max: 160 },
              { name: "dates_confirmed", label: "¿Confirmas el periodo?", type: "select", options: yn },
              { name: "start_date", label: "Fecha de inicio que tienes registrada", type: "date" },
              { name: "end_date", label: "Fecha de término que tienes registrada", type: "date" },
              { name: "responsibilities_confirmed", label: "¿Confirmas las responsabilidades?", type: "select", options: yn },
              { name: "responsibilities_notes", label: "Precisiones sobre responsabilidades", type: "textarea", max: 600 },
              { name: "comments", label: "Comentarios factuales adicionales", type: "textarea", max: 600 },
              { name: "declined", label: "Prefiero no responder", type: "checkbox" },
            ]} />
          </section>
        ))}
      </main>
    </div>
  );
}
