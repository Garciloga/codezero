import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { createServerSupabase } from "../../../lib/supabase-server";
import { SCREENING_CASE_STATUS, SCREENING_CHECK_LABELS, SCREENING_SOURCE_LABELS, SCREENING_STATE_LABELS } from "../../../lib/screening/feature";
import { CheckEditor, FinalizeButton } from "./case-controls";
import s from "../screening.module.css";

export const metadata = { title: "Caso de Screening", robots: { index: false, follow: false } };
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const EVENT: Record<string, string> = {
  case_created: "Caso creado", consent_granted: "Consentimiento otorgado", consent_declined: "Consentimiento rechazado",
  consent_withdrawn: "Consentimiento retirado", check_updated: "Control actualizado", review_finalized: "Revisión finalizada",
};

export default async function ScreeningCasePage({ params }: { params: Promise<{ caseId: string }> }) {
  const { caseId } = await params;
  if (!UUID.test(caseId)) notFound();
  const supabase = await createServerSupabase();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) redirect("/login");
  // RLS returns rows only to licensed owner/admin operators of the case's organization.
  const { data: c } = await supabase.from("screening_cases")
    .select("id,candidate_name,candidate_email,role_name,purpose,status,consent_state,consent_granted_at,consent_withdrawn_at,consent_link_expires_at,reviewed_at")
    .eq("id", caseId).maybeSingle();
  if (!c) notFound();
  const [{ data: checks }, { data: events }] = await Promise.all([
    supabase.from("screening_checks").select("check_type,state,evidence_source,evidence_summary,checked_at").eq("case_id", caseId),
    supabase.from("screening_audit_events").select("event_kind,actor_kind,check_type,summary,occurred_at").eq("case_id", caseId).order("occurred_at"),
  ]);
  const editable = c.consent_state === "granted" && (c.status === "in_review" || c.status === "needs_clarification");
  const order = Object.keys(SCREENING_CHECK_LABELS);
  const sorted = [...(checks ?? [])].sort((a, b) => order.indexOf(a.check_type) - order.indexOf(b.check_type));

  return <main className={s.page}>
    <p><Link href="/screening">Volver a casos</Link></p>
    <header className={s.panel}>
      <h1>{c.candidate_name}</h1>
      <p className={s.muted}>{c.role_name} · {c.candidate_email}</p>
      <p>Estado: <strong>{SCREENING_CASE_STATUS[c.status] ?? c.status}</strong></p>
      <p className={s.muted}>Finalidad: {c.purpose}</p>
      {c.consent_state === "pending" && <p className={s.muted}>Esperando consentimiento. El enlace vence el {new Date(c.consent_link_expires_at).toLocaleDateString("es-MX")}.</p>}
      {c.consent_state === "withdrawn" && <p className={s.err}>La persona candidata retiró su consentimiento. Se borraron los resúmenes de evidencia y el caso no puede continuar.</p>}
      {c.consent_state === "declined" && <p className={s.err}>La persona candidata no otorgó su consentimiento.</p>}
    </header>
    <section className={s.panel} aria-labelledby="checks-h">
      <h2 id="checks-h">Controles</h2>
      <p className={s.muted}>Registra solo lo que la persona candidata aportó o autorizó. Para marcar «Verificado» se requiere fuente y resumen. Nada se califica automáticamente.</p>
      <ul className={s.list}>{sorted.map(k => <li key={k.check_type} className={s.row}>
        <div>
          <strong>{SCREENING_CHECK_LABELS[k.check_type] ?? k.check_type}</strong>
          <p className={s.muted}>{SCREENING_STATE_LABELS[k.state] ?? k.state}{k.evidence_source ? ` · ${SCREENING_SOURCE_LABELS[k.evidence_source]}` : ""}{k.evidence_summary ? ` · ${k.evidence_summary}` : ""}</p>
        </div>
        {editable && <CheckEditor caseId={c.id} type={k.check_type} state={k.state} source={k.evidence_source} summary={k.evidence_summary ?? ""} />}
      </li>)}</ul>
      {editable && <FinalizeButton caseId={c.id} />}
    </section>
    <section className={s.panel} aria-labelledby="audit-h">
      <h2 id="audit-h">Historial</h2>
      <ul className={s.list}>{(events ?? []).map((e, i) => <li key={i} className={s.row}>
        <span>{EVENT[e.event_kind] ?? e.event_kind}{e.check_type ? ` · ${SCREENING_CHECK_LABELS[e.check_type] ?? e.check_type}` : ""}{e.summary ? ` · ${SCREENING_STATE_LABELS[e.summary] ?? ""}` : ""}</span>
        <span className={s.muted}>{e.actor_kind === "candidate" ? "Persona candidata" : "Equipo"} · {new Date(e.occurred_at).toLocaleString("es-MX")}</span>
      </li>)}</ul>
    </section>
  </main>;
}
