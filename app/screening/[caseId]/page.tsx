import Link from "next/link";
import { notFound } from "next/navigation";
import { localeContext } from "../../../lib/localization/server";
import { peopleText } from "../../../lib/people-intelligence/i18n";
import { SCREENING_CHECK_TYPES, UUID_RE } from "../../../lib/screening/feature";
import { CASE_STATUS_LABEL, CHECK_LABEL, CONSENT_LABEL, SOURCE_LABEL, STATE_LABEL } from "../../../lib/screening/labels";
import { createServerSupabase } from "../../../lib/supabase-server";
import { CheckEditor } from "./check-editor";
import { FinalizeButton } from "./finalize-button";
import { EvidenceUpload } from "./evidence-upload";
import { RedactButton } from "./redact-button";
import s from "../../desempeno/desempeno.module.css";

export default async function ScreeningCasePage({ params }: { params: Promise<{ caseId: string }> }) {
  const { caseId } = await params;
  if (!UUID_RE.test(caseId ?? "")) notFound();
  const { locale } = await localeContext();
  const t = (v: string) => peopleText(locale, v);
  const supabase = await createServerSupabase();
  // RLS returns nothing for other organizations or non-admins: same 404 either way.
  const { data: c } = await supabase.from("screening_cases")
    .select("id,candidate_name,candidate_email,role_name,status,consent_state,consent_granted_at,consent_withdrawn_at,consent_link_expires_at,reviewed_at,redacted_at")
    .eq("id", caseId).maybeSingle();
  if (!c) notFound();
  const [{ data: checks }, { data: events }, { data: files }] = await Promise.all([
    supabase.from("screening_checks").select("check_type,state,evidence_source,evidence_summary,checked_at").eq("case_id", caseId),
    supabase.from("screening_audit_events").select("id,event_kind,actor_kind,check_type,summary,occurred_at").eq("case_id", caseId).order("occurred_at", { ascending: false }).limit(50),
    supabase.from("screening_evidence_files").select("id,check_type,file_name,size_bytes,created_at").eq("case_id", caseId).eq("stored", true).is("redacted_at", null).order("created_at"),
  ]);
  const cancelled = c.status === "cancelled" && (c.consent_state === "withdrawn" || c.consent_state === "declined");
  const editable = c.consent_state === "granted" && (c.status === "in_review" || c.status === "needs_clarification");
  const fmt = (d: string) => new Date(d).toLocaleString(locale === "en" ? "en-US" : locale === "pt" ? "pt-BR" : locale === "fr" ? "fr-FR" : "es-MX", { dateStyle: "medium", timeStyle: "short" });
  const ordered = SCREENING_CHECK_TYPES.map(type => checks?.find(k => k.check_type === type)).filter(Boolean) as NonNullable<typeof checks>;
  const EVENT: Record<string, string> = { evidence_added: "Evidencia agregada", evidence_downloaded: "Evidencia descargada", evidence_redacted: "Datos suprimidos", case_created: "Caso creado", consent_granted: "Consentimiento otorgado", consent_declined: "Consentimiento rechazado", consent_withdrawn: "Consentimiento retirado", check_updated: "Control actualizado", review_finalized: "Revisión cerrada" };

  return (
    <main className={s.page}>
      <header className={s.hero}>
        <p className={s.eyebrow}>{t("Verificación de antecedentes")}</p>
        <header className="gx-heading"><h1>{c.candidate_name}</h1></header>
        <p className={s.lead}>{c.role_name} · {c.candidate_email}</p>
        <p className={s.rowActions}>
          <span className={s.badge}>{t(CASE_STATUS_LABEL[c.status] ?? c.status)}</span>
          <span className={s.muted}>{t("Consentimiento")}: {t(CONSENT_LABEL[c.consent_state] ?? c.consent_state)}</span>
        </p>
        <p><Link className={s.link} href="/screening">{t("← Volver a casos")}</Link></p>
      </header>

      {c.consent_state === "pending" && <p className={s.callout}>{t("Esperando el consentimiento de la persona candidata. No inicies ninguna verificación antes de recibirlo.")}</p>}
      {(c.consent_state === "withdrawn" || c.consent_state === "declined") && <p className={s.callout} role="status">{t("La persona candidata no autorizó o retiró su consentimiento: el caso está cancelado y no admite más verificaciones.")}</p>}
      {cancelled && !c.redacted_at && (
        <section className={s.panel}>
          <h2>{t("Supresión de datos")}</h2>
          <p className={s.muted}>{t("Aplica la política de retención de tu empresa. Al suprimir se borran el nombre, el correo, los resúmenes y los archivos; la bitácora conserva solo qué ocurrió y cuándo.")}</p>
          <RedactButton caseId={c.id} />
        </section>
      )}
      {c.redacted_at && <p className={s.callout} role="status">{t("Los datos personales y las evidencias de este caso fueron suprimidos.")}</p>}

      {c.consent_state === "granted" && !c.redacted_at && (
        <section className={s.panel} aria-labelledby="screening-official-sources">
          <h2 id="screening-official-sources">{t("Fuentes oficiales de consulta")}</h2>
          <p className={s.muted}>{t("Abre estos sitios oficiales y documenta manualmente la fuente y la evidencia autorizada. Garciloga no consulta ni verifica datos automáticamente. Nunca compartas credenciales de autoridades.")}</p>
          <nav className={s.rowActions} aria-label={t("Fuentes oficiales de consulta")}>
            <a className={s.link} href="https://www.gob.mx/curp/" target="_blank" rel="noopener noreferrer" referrerPolicy="no-referrer">{t("Consultar CURP")}</a>
            <a className={s.link} href="https://serviciosdigitales.imss.gob.mx/semanascotizadas-web/" target="_blank" rel="noopener noreferrer" referrerPolicy="no-referrer">{t("Semanas cotizadas IMSS")}</a>
            <a className={s.link} href="https://siurp.sep.gob.mx/mvc/cedulaElectronica" target="_blank" rel="noopener noreferrer" referrerPolicy="no-referrer">{t("Cédula profesional SEP")}</a>
            <a className={s.link} href="https://www.google.com/maps" target="_blank" rel="noopener noreferrer" referrerPolicy="no-referrer">{t("Google Maps (búsqueda manual)")}</a>
          </nav>
          <p className={s.muted}>{t("La dirección debe ser proporcionada voluntariamente; visualizarla en un mapa no demuestra residencia ni confiabilidad. La constancia de antecedentes penales no es una comprobación general: exige fundamento legal específico.")}</p>
        </section>
      )}

      <section className={s.panel}>
        <h2>{t("Controles")}</h2>
        <ul className={s.list}>
          {ordered.map(k => (
            <li key={k.check_type}>
              <div>
                <p className={s.name}>{t(CHECK_LABEL[k.check_type] ?? k.check_type)}</p>
                <p className={s.muted}>{t(STATE_LABEL[k.state] ?? k.state)}{k.evidence_source ? ` · ${t(SOURCE_LABEL[k.evidence_source] ?? k.evidence_source)}` : ""}{k.evidence_summary ? ` · ${k.evidence_summary}` : ""}</p>
              </div>
              <div className={s.rowActions}>
                {(files ?? []).filter(f => f.check_type === k.check_type).map(f => (
                  <a key={f.id} className={s.link} href={`/api/screening/evidence?fileId=${f.id}`} rel="noreferrer">{f.file_name} ({Math.max(1, Math.round(f.size_bytes / 1024))} KB)</a>
                ))}
                {editable && <EvidenceUpload caseId={c.id} checkType={k.check_type} />}
                {editable && <CheckEditor caseId={c.id} type={k.check_type} state={k.state} source={k.evidence_source ?? ""} summary={k.evidence_summary ?? ""} />}
              </div>
            </li>
          ))}
        </ul>
        {editable && <div className={s.actions}><FinalizeButton caseId={c.id} /></div>}
      </section>

      <section className={s.panel}>
        <h2>{t("Bitácora")}</h2>
        <p className={s.muted}>{t("Registro permanente; nadie puede editarlo ni borrarlo.")}</p>
        <ul className={s.list}>
          {(events ?? []).map(e => (
            <li key={e.id}><span>{t(EVENT[e.event_kind] ?? e.event_kind)}{e.check_type ? ` · ${t(CHECK_LABEL[e.check_type] ?? e.check_type)}` : ""}{e.summary ? ` → ${t(STATE_LABEL[e.summary] ?? e.summary)}` : ""}</span>
              <span className={s.muted}>{e.actor_kind === "candidate" ? t("Persona candidata") : t("Revisor")} · {fmt(e.occurred_at)}</span></li>
          ))}
        </ul>
      </section>
    </main>
  );
}
