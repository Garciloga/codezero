import Link from "next/link";
import { notFound } from "next/navigation";
import { localeContext } from "../../../lib/localization/server";
import { st } from "../../../lib/screening/i18n";
import { SCREENING_CHECK_STATES, SCREENING_CHECK_TYPES, SCREENING_EVIDENCE_SOURCES, UUID_RE } from "../../../lib/screening/feature";
import { CHECK_LABEL, CONSENT_LABEL, SOURCE_LABEL, STATE_LABEL } from "../../../lib/screening/labels";
import {
  CLOSED_STATUSES, DECLARATION_FIELDS, DECLARATION_LABEL, DOC_TYPES, DOC_TYPE_LABEL, MANUAL_STATUSES, PRIORITIES, PRIORITY_LABEL,
  PRIVACY_LABEL, RESULT_CLASS, RESULT_LABEL, REVIEW_LABEL, ROLE_LABEL, SLA_LABEL, WORKFLOW_LABEL, caseProgress, money, slaState,
  type Person,
} from "../../../lib/screening/model";
import { IDENTITY_DOC_TYPES } from "../../../lib/screening/identity";
import { dateLocale, screeningContext } from "../../../lib/screening/server";
import { ActionButton, ActionForm } from "../ui";
import * as A from "../ops-actions";
import { FinalizeButton } from "./finalize-button";
import { EvidenceUpload } from "./evidence-upload";
import { RedactButton } from "./redact-button";
import { ScreeningNav } from "../nav";
import s from "../../desempeno/desempeno.module.css";

const EVENT: Record<string, string> = {
  evidence_added: "Evidencia agregada", evidence_downloaded: "Evidencia descargada", evidence_redacted: "Datos suprimidos", case_created: "Caso creado",
  consent_granted: "Consentimiento otorgado", consent_declined: "Consentimiento rechazado", consent_withdrawn: "Consentimiento retirado",
  check_updated: "Control actualizado", review_finalized: "Revisión cerrada", case_updated: "Expediente actualizado", case_assigned: "Asignación",
  workflow_changed: "Cambio de estado", check_added: "Verificación agregada", check_assigned: "Responsable de verificación", qa_requested: "Enviado a revisión de calidad",
  qa_returned: "Devuelto por calidad", declaration_saved: "Información registrada", declaration_status: "Estado de información", clarification_requested: "Aclaración solicitada",
  clarification_answered: "Aclaración respondida", clarification_closed: "Aclaración cerrada", rectification_requested: "Rectificación solicitada",
  reference_created: "Referencia creada", reference_sent: "Referencia enviada", reference_reminder: "Recordatorio de referencia", reference_responded: "Referencia respondió",
  reference_verified: "Referencia validada", reference_discrepancy: "Discrepancia en referencia", contact_attempt: "Intento de contacto",
  document_reviewed: "Documento revisado", report_issued: "Informe emitido", report_downloaded: "Informe descargado", report_revoked: "Informe revocado",
  privacy_request: "Solicitud de privacidad", billing_refund: "Reembolso / reversión", case_viewed: "Consulta del expediente",
};
const ACTOR: Record<string, string> = { candidate: "Persona candidata", reviewer: "Revisor", system: "Sistema", client: "Cliente", referee: "Referencia" };

export default async function ScreeningCasePage({ params }: { params: Promise<{ caseId: string }> }) {
  const { caseId } = await params;
  if (!UUID_RE.test(caseId ?? "")) notFound();
  const { locale } = await localeContext();
  const t = (v: string) => st(locale, v);
  const { supabase } = await screeningContext();
  // RLS returns nothing for other organizations, unlicensed users or cases outside an investigator's scope.
  const { data: c } = await supabase.from("screening_cases")
    .select("id,organization_id,candidate_name,candidate_email,role_name,status,consent_state,workflow_status,priority,due_at,assigned_to,country,client_id,external_ref,consent_granted_at,consent_link_expires_at,reviewed_at,redacted_at,qa_reviewed_at,is_demo,created_at")
    .eq("id", caseId).maybeSingle();
  if (!c) notFound();
  const ctx = await screeningContext(c.organization_id);
  const can = ctx.can;
  await supabase.rpc("screening_case_viewed", { p_case: caseId });
  const [checks, events, files, decls, refs, attempts, clars, comments, privacy, reports, ledger, directory, client, settings] = await Promise.all([
    supabase.from("screening_checks").select("check_type,state,evidence_source,evidence_summary,checked_at,assigned_to,due_at,source_name,source_consulted_at,valid_until,discrepancy_note,service_code").eq("case_id", caseId).order("created_at"),
    supabase.from("screening_audit_events").select("id,event_kind,actor_kind,check_type,summary,occurred_at").eq("case_id", caseId).order("occurred_at", { ascending: false }).limit(120),
    supabase.from("screening_evidence_files").select("id,check_type,file_name,size_bytes,created_at,doc_type,review_status,review_note,version,sha256,uploaded_by_kind,expires_on,signature_ok").eq("case_id", caseId).eq("stored", true).is("redacted_at", null).order("created_at"),
    supabase.from("screening_declarations").select("id,kind,data,source,status,version,updated_at").eq("case_id", caseId).neq("status", "withdrawn").order("created_at"),
    supabase.from("screening_reference_requests").select("id,referee_name,referee_email,company,status,reminders_sent,last_sent_at,response,responded_at,discrepancy_note,verified_at,expires_at").eq("case_id", caseId).order("created_at"),
    supabase.from("screening_contact_attempts").select("id,reference_id,channel,outcome,notes,attempted_at").eq("case_id", caseId).order("attempted_at", { ascending: false }),
    supabase.from("screening_clarifications").select("id,check_type,requested_by_kind,addressed_to,kind,question,response,status,due_at,created_at").eq("case_id", caseId).order("created_at", { ascending: false }),
    supabase.from("screening_comments").select("id,body,created_at,author_id").eq("case_id", caseId).order("created_at", { ascending: false }),
    supabase.from("screening_privacy_requests").select("id,kind,detail,status,resolution,created_at").eq("case_id", caseId).order("created_at", { ascending: false }),
    supabase.from("screening_reports").select("id,version,authenticity_code,created_at,revoked_at,template").eq("case_id", caseId).order("version", { ascending: false }),
    supabase.from("screening_usage_ledger").select("id,kind,service_code,credits,amount_cents,currency,status,created_at").eq("case_id", caseId).order("created_at"),
    supabase.rpc("screening_people", { p_org: c.organization_id }),
    c.client_id ? supabase.from("screening_clients").select("name").eq("id", c.client_id).maybeSingle() : Promise.resolve({ data: null }),
    supabase.from("screening_org_settings").select("require_qa").eq("organization_id", c.organization_id).maybeSingle(),
  ]);
  const dir = ((directory.data as Person[] | null) ?? []);
  const people = new Map(dir.map(p => [p.userId, p.name]));
  const opOptions = dir.filter(p => (p.operatorActive && p.operatorRole) || ["owner", "admin"].includes(p.memberRole))
    .map(p => ({ id: p.userId, label: `${p.name} · ${t(ROLE_LABEL[p.operatorRole ?? p.memberRole] ?? p.memberRole)} · ${p.openCases} ${t("abiertos")}` }));
  const fmt = (d: string) => new Date(d).toLocaleString(dateLocale(locale), { dateStyle: "medium", timeStyle: "short" });
  const fmtD = (d: string) => new Date(d).toLocaleDateString(dateLocale(locale), { dateStyle: "medium" });
  const closed = CLOSED_STATUSES.includes(c.workflow_status);
  const editable = c.consent_state === "granted" && !closed && c.workflow_status !== "quality_review";
  const cancelled = c.status === "cancelled" && (c.consent_state === "withdrawn" || c.consent_state === "declined");
  const progress = caseProgress((checks.data ?? []).map(k => k.state));
  const sla = slaState(c.due_at, c.workflow_status);
  const checkTypesPresent = new Set((checks.data ?? []).map(k => k.check_type));
  const checkOptions = (checks.data ?? []).map(k => ({ id: k.check_type, label: CHECK_LABEL[k.check_type] ?? k.check_type }));
  const hid = { caseId: c.id };

  return (
    <main className={s.page}>
      <header className={s.hero}>
        <p className={s.eyebrow}>{t("Expediente")} · {c.id.slice(0, 8).toUpperCase()}{c.is_demo ? " · DEMO" : ""}</p>
        <header className="gx-heading"><h1>{c.candidate_name}</h1></header>
        <p className={s.lead}>{c.role_name} · {c.candidate_email} · {c.country}{client.data ? " · " + client.data.name : ""}{c.external_ref ? " · " + c.external_ref : ""}</p>
        <p className={s.rowActions}>
          <span className={s.badge}>{t(WORKFLOW_LABEL[c.workflow_status] ?? c.workflow_status)}</span>
          <span className={s.muted}>{t("Consentimiento")}: {t(CONSENT_LABEL[c.consent_state] ?? c.consent_state)}</span>
          <span className={s.muted}>{t("Prioridad")}: {t(PRIORITY_LABEL[c.priority] ?? c.priority)}</span>
          <span className={sla === "overdue" ? s.tagCritical : s.muted}>{t(SLA_LABEL[sla])}{c.due_at ? " · " + fmtD(c.due_at) : ""}</span>
          <span className={s.muted}>{t("Responsable")}: {c.assigned_to ? people.get(c.assigned_to) ?? "—" : t("Sin asignar")}</span>
        </p>
        <div className={s.progress} role="progressbar" aria-valuenow={progress} aria-valuemin={0} aria-valuemax={100} aria-label={t("Avance")}>
          <div className={s.track}><div className={s.fill} style={{ width: progress + "%" }} /></div><span className={s.num}>{progress}%</span>
        </div>
        <ScreeningNav locale={locale} roles={ctx.roles} current={ctx.current} active="/screening" />
        <p><Link className={s.link} href={"/screening?empresa=" + c.organization_id}>{t("← Volver a casos")}</Link></p>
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

      {/* Operations */}
      {!c.redacted_at && (can("case.write") || can("assign") || can("qa")) && (
        <section className={s.panel}>
          <h2>{t("Gestión del expediente")}</h2>
          <div className={s.grid}>
            {can("case.write") && !closed && (
              <ActionForm action={A.updateCaseAction} submit="Guardar" hidden={hid} reset={false} fields={[
                { name: "priority", label: "Prioridad", type: "select", required: true, defaultValue: c.priority, options: PRIORITIES.map(p => ({ id: p, label: PRIORITY_LABEL[p] })) },
                { name: "dueAt", label: "Fecha límite", type: "date", defaultValue: c.due_at?.slice(0, 10) },
                { name: "externalRef", label: "Referencia externa", max: 80, defaultValue: c.external_ref ?? "" },
              ]} />
            )}
            {can("assign") && !closed && (
              <div>
                <ActionForm action={A.assignCaseAction} submit="Asignar" hidden={hid} reset={false} fields={[
                  { name: "userId", label: "Investigador responsable", type: "select", options: opOptions, defaultValue: c.assigned_to ?? "" },
                ]} />
                <ActionButton action={A.autoAssignAction} hidden={hid} label="Asignación automática" />
              </div>
            )}
            {can("case.write") && (
              <ActionForm action={A.setWorkflowAction} submit="Cambiar estado" hidden={hid} closable="Cambiar estado" fields={[
                { name: "status", label: "Nuevo estado", type: "select", required: true, options: MANUAL_STATUSES.map(w => ({ id: w, label: WORKFLOW_LABEL[w] })) },
                { name: "note", label: "Nota (obligatoria para cancelar o no concluyente)", type: "textarea", max: 300 },
              ]} />
            )}
          </div>
          <div className={s.actions}>
            {editable && can("check.update") && <ActionButton action={A.submitQaAction} hidden={hid} label="Enviar a revisión de calidad" variant="primary" />}
            {editable && !settings.data?.require_qa && <FinalizeButton caseId={c.id} />}
          </div>
          {c.workflow_status === "quality_review" && can("qa") && (
            <ActionForm action={A.qaDecideAction} submit="Registrar decisión de calidad" hidden={hid} fields={[
              { name: "decision", label: "Decisión", type: "select", required: true, options: [{ id: "approve", label: "Aprobar y finalizar" }, { id: "return", label: "Devolver al investigador" }] },
              { name: "note", label: "Observaciones (obligatorias al devolver)", type: "textarea", max: 300 },
            ]} />
          )}
          <p className={s.muted}>{t("Los estados describen el avance de la investigación; no son decisiones de contratación.")}</p>
        </section>
      )}

      {/* Checks */}
      <section className={s.panel}>
        <h2>{t("Verificaciones")}</h2>
        <ul className={s.list}>
          {(checks.data ?? []).map(k => (
            <li key={k.check_type}>
              <div>
                <p className={s.name}>{t(CHECK_LABEL[k.check_type] ?? k.check_type)} <span className={s.tag}>{t(RESULT_LABEL[RESULT_CLASS[k.state] ?? "pending"])}</span></p>
                <p className={s.muted}>
                  {t(STATE_LABEL[k.state] ?? k.state)}
                  {k.evidence_source ? ` · ${t(SOURCE_LABEL[k.evidence_source] ?? k.evidence_source)}` : ""}
                  {k.source_name ? ` · ${k.source_name}` : ""}{k.source_consulted_at ? ` (${fmtD(k.source_consulted_at)})` : ""}
                  {k.valid_until ? ` · ${t("Vigencia")}: ${k.valid_until}` : ""}
                  {k.assigned_to ? ` · ${t("Responsable")}: ${people.get(k.assigned_to) ?? "—"}` : ""}
                  {k.due_at ? ` · ${t("Límite")}: ${fmtD(k.due_at)}` : ""}
                </p>
                {k.evidence_summary && <p>{k.evidence_summary}</p>}
                {k.discrepancy_note && <p className={s.danger}>{t("Discrepancia")}: {k.discrepancy_note}</p>}
              </div>
              <div className={s.rowActions}>
                {(files.data ?? []).filter(f => f.check_type === k.check_type).map(f => (
                  <a key={f.id} className={s.link} href={`/api/screening/evidence?fileId=${f.id}`} rel="noreferrer">{f.file_name} v{f.version}</a>
                ))}
                {editable && can("document.review") && <EvidenceUpload caseId={c.id} checkType={k.check_type} />}
                {editable && can("check.update") && (
                  <ActionForm action={A.recordCheckAction} submit="Guardar" hidden={{ ...hid, checkType: k.check_type }} closable="Registrar resultado" reset={false} fields={[
                    { name: "state", label: "Estado", type: "select", required: true, defaultValue: k.state, options: SCREENING_CHECK_STATES.map(x => ({ id: x, label: STATE_LABEL[x] })) },
                    { name: "source", label: "Fuente de la evidencia", type: "select", defaultValue: k.evidence_source ?? "", options: SCREENING_EVIDENCE_SOURCES.map(x => ({ id: x, label: SOURCE_LABEL[x] })) },
                    { name: "sourceName", label: "Nombre de la fuente (institución, portal, persona)", max: 160, defaultValue: k.source_name ?? "" },
                    { name: "consultedAt", label: "Fecha de consulta", type: "date", defaultValue: k.source_consulted_at?.slice(0, 10) },
                    { name: "validUntil", label: "Vigencia del documento o constancia", type: "date", defaultValue: k.valid_until ?? "" },
                    { name: "summary", label: "Resumen (sin copiar datos sensibles completos)", type: "textarea", max: 400, defaultValue: k.evidence_summary ?? "" },
                    { name: "discrepancy", label: "Discrepancia detectada (si aplica)", type: "textarea", max: 600, defaultValue: k.discrepancy_note ?? "" },
                  ]} />
                )}
                {can("assign") && !closed && (
                  <ActionForm action={A.assignCheckAction} submit="Asignar" hidden={{ ...hid, checkType: k.check_type }} closable="Responsable" reset={false} fields={[
                    { name: "userId", label: "Responsable", type: "select", options: opOptions, defaultValue: k.assigned_to ?? "" },
                    { name: "dueAt", label: "Fecha límite", type: "date", defaultValue: k.due_at?.slice(0, 10) },
                  ]} />
                )}
              </div>
            </li>
          ))}
        </ul>
        {can("case.write") && !closed && !c.redacted_at && (
          <ActionForm action={A.addCheckAction} submit="Agregar verificación" hidden={hid} closable="Agregar verificación" fields={[
            { name: "checkType", label: "Tipo", type: "select", required: true, options: SCREENING_CHECK_TYPES.filter(x => !checkTypesPresent.has(x)).map(x => ({ id: x, label: CHECK_LABEL[x] })) },
            { name: "justification", label: "Justificación por el puesto (obligatoria para antecedentes)", type: "textarea", max: 600 },
          ]} />
        )}
      </section>

      {/* Identity engine */}
      {editable && can("check.update") && (
        <section className={s.panel}>
          <h2>{t("Validación estructural de identidad")}</h2>
          <p className={s.muted}>{t("Comprueba formato, fechas y dígitos verificadores del documento. No es una autenticación oficial: solo se guardan los últimos 4 caracteres y una huella.")}</p>
          <ActionForm action={A.identityCheckAction} submit="Validar estructura" hidden={{ ...hid, country: c.country }} fields={[
            { name: "docType", label: "Tipo de documento", type: "select", required: true, options: IDENTITY_DOC_TYPES.filter(d => !d.country || d.country === c.country).map(d => ({ id: d.id, label: d.label })) },
            { name: "number", label: "Número o línea MRZ", required: true, max: 60 },
            { name: "fullName", label: "Nombre como aparece en el documento (opcional)", max: 160 },
          ]} />
        </section>
      )}

      {/* Official portals (Mexico): plain links for a person to consult by hand. No candidate data travels in the URL. */}
      {editable && can("check.update") && c.country === "MX" && (
        <section className={s.panel} aria-labelledby="screening-official-sources">
          <h2 id="screening-official-sources">{t("Fuentes oficiales de consulta")}</h2>
          <p className={s.muted}>{t("Se abren en otra pestaña. Garciloga no consulta ni verifica estos datos automáticamente: registra tú el resultado, la fuente y la fecha. Nunca pidas contraseñas ni la e.firma de la persona.")}</p>
          <nav className={s.rowActions} aria-label={t("Fuentes oficiales de consulta")}>
            <a className={s.link} href="https://www.gob.mx/curp/" target="_blank" rel="noopener noreferrer" referrerPolicy="no-referrer">{t("Consultar CURP")}</a>
            <a className={s.link} href="https://cedulaprofesional.sep.gob.mx/" target="_blank" rel="noopener noreferrer" referrerPolicy="no-referrer">{t("Cédula profesional (SEP)")}</a>
            <a className={s.link} href="https://www.imss.gob.mx/tramites/imss02025a" target="_blank" rel="noopener noreferrer" referrerPolicy="no-referrer">{t("Semanas cotizadas (IMSS)")}</a>
          </nav>
          <p className={s.muted}>{t("La constancia del IMSS la descarga la propia persona: pídesela como documento en lugar de solicitarla a su nombre.")}</p>
        </section>
      )}

      {/* Dossier */}
      <section className={s.panel}>
        <h2>{t("Información declarada")}</h2>
        {!(decls.data?.length) ? <p className={s.empty}>{t("Sin información registrada todavía.")}</p> : (
          <ul className={s.list}>
            {decls.data!.map(d => (
              <li key={d.id}>
                <div>
                  <p className={s.name}>{t(DECLARATION_LABEL[d.kind] ?? d.kind)} <span className={s.tag}>{t(d.status === "verified" ? "Verificado" : d.status === "discrepant" ? "Discrepante" : "Declarado")}</span></p>
                  <p className={s.muted}>{Object.entries(d.data as Record<string, string>).map(([k, val]) => `${k.replace(/_/g, " ")}: ${val}`).join(" · ")}</p>
                  <p className={s.muted}>{d.source === "candidate" ? t("Aportado por la persona candidata") : t("Capturado por el equipo")} · v{d.version} · {fmt(d.updated_at)}</p>
                </div>
                {editable && can("check.update") && (
                  <div className={s.rowActions}>
                    <ActionButton action={A.declarationStatusAction} hidden={{ ...hid, declarationId: d.id, status: "verified" }} label="Marcar verificado" />
                    <ActionButton action={A.declarationStatusAction} hidden={{ ...hid, declarationId: d.id, status: "discrepant" }} label="Marcar discrepante" />
                  </div>
                )}
              </li>
            ))}
          </ul>
        )}
        {editable && can("case.write") && (
          <div className={s.grid}>
            {Object.entries(DECLARATION_FIELDS).map(([kind, fields]) => (
              <ActionForm key={kind} action={A.saveDeclarationAction} submit="Guardar" hidden={{ ...hid, kind }} closable={"Agregar: " + DECLARATION_LABEL[kind]}
                fields={fields.map(f => ({ name: f.key, label: f.label, type: f.type ?? "text", max: 600 }))} />
            ))}
          </div>
        )}
      </section>

      {/* References */}
      <section className={s.panel}>
        <h2>{t("Referencias laborales")}</h2>
        <p className={s.muted}>{t("El formulario de referencia solo pide hechos verificables (puesto, fechas, responsabilidades). No incluye preguntas sobre vida personal, salud, familia ni calificaciones subjetivas.")}</p>
        <ul className={s.list}>
          {(refs.data ?? []).map(r => {
            const resp = (r.response ?? {}) as Record<string, string>;
            return (
              <li key={r.id}>
                <div>
                  <p className={s.name}>{r.referee_name} · {r.company} <span className={s.tag}>{t(({ draft: "Borrador", sent: "Enviada", responded: "Respondida", verified: "Validada", expired: "Vencida", cancelled: "Cancelada" } as Record<string, string>)[r.status as string] ?? r.status)}</span></p>
                  <p className={s.muted}>{r.referee_email ?? ""}{r.last_sent_at ? ` · ${t("Último envío")}: ${fmt(r.last_sent_at)} (${r.reminders_sent} ${t("recordatorios")})` : ""} · {t("Vence")}: {fmtD(r.expires_at)}</p>
                  {r.responded_at && <p>{t("Puesto confirmado")}: {resp.position_confirmed ?? "—"} · {t("Fechas confirmadas")}: {resp.dates_confirmed ?? "—"} · {t("Responsabilidades confirmadas")}: {resp.responsibilities_confirmed ?? "—"}{resp.position_actual ? ` · ${t("Puesto informado")}: ${resp.position_actual}` : ""}{resp.start_date ? ` · ${resp.start_date} → ${resp.end_date ?? ""}` : ""}{resp.comments ? ` · ${resp.comments}` : ""}</p>}
                  {r.discrepancy_note && <p className={s.danger}>{t("Discrepancia")}: {r.discrepancy_note}</p>}
                  {(attempts.data ?? []).filter(a => a.reference_id === r.id).map(a => (
                    <p key={a.id} className={s.muted}>☎ {fmt(a.attempted_at)} · {a.channel} · {a.outcome}{a.notes ? " · " + a.notes : ""}</p>
                  ))}
                </div>
                {editable && can("reference.manage") && (
                  <div className={s.rowActions}>
                    {(r.status === "draft" || r.status === "sent") && <ActionButton action={A.markReferenceSentAction} hidden={{ ...hid, referenceId: r.id, reminder: r.status === "sent" ? "1" : "" }} label={r.status === "draft" ? "Marcar como enviada" : "Registrar recordatorio"} />}
                    <ActionForm action={A.contactAttemptAction} submit="Registrar" hidden={{ ...hid, referenceId: r.id }} closable="Intento de contacto" fields={[
                      { name: "channel", label: "Canal", type: "select", required: true, options: [{ id: "phone", label: "Llamada" }, { id: "email", label: "Correo" }, { id: "video", label: "Videollamada" }, { id: "in_person", label: "Presencial" }, { id: "other", label: "Otro" }] },
                      { name: "outcome", label: "Resultado", type: "select", required: true, options: [{ id: "reached", label: "Contactada" }, { id: "no_answer", label: "Sin respuesta" }, { id: "left_message", label: "Mensaje dejado" }, { id: "scheduled", label: "Llamada agendada" }, { id: "wrong_contact", label: "Dato de contacto erróneo" }, { id: "refused", label: "No desea responder" }] },
                      { name: "notes", label: "Notas factuales (evidencia de contacto)", type: "textarea", max: 600 },
                    ]} />
                    {r.status === "responded" && (
                      <ActionForm action={A.verifyReferenceAction} submit="Guardar" hidden={{ ...hid, referenceId: r.id }} closable="Validación humana" fields={[
                        { name: "verified", label: "Resultado", type: "select", required: true, options: [{ id: "1", label: "Coincide con lo declarado" }, { id: "0", label: "Hay discrepancias" }] },
                        { name: "discrepancy", label: "Discrepancias encontradas", type: "textarea", max: 600 },
                      ]} />
                    )}
                  </div>
                )}
              </li>
            );
          })}
        </ul>
        {editable && can("reference.manage") && (
          <ActionForm action={A.createReferenceAction} submit="Crear solicitud" hidden={hid} closable="Solicitar referencia" fields={[
            { name: "declarationId", label: "Empleo declarado", type: "select", options: (decls.data ?? []).filter(d => d.kind === "employment").map(d => ({ id: d.id, label: `${(d.data as Record<string, string>).company ?? ""} · ${(d.data as Record<string, string>).position ?? ""}` })) },
            { name: "name", label: "Nombre de la referencia", required: true, max: 160 },
            { name: "company", label: "Empresa", required: true, max: 160 },
            { name: "email", label: "Correo", type: "email", max: 254 },
            { name: "phone", label: "Teléfono", max: 40 },
            { name: "sendEmail", label: "Enviar por correo si el envío está habilitado", type: "checkbox", defaultValue: "1" },
          ]} />
        )}
      </section>

      {/* Documents review */}
      <section className={s.panel}>
        <h2>{t("Centro de revisión documental")}</h2>
        <p className={s.muted}>{t("Archivos privados con URL firmada de 60 segundos y descarga auditada. Se valida la firma del archivo y se bloquea contenido activo en PDF. La extracción OCR está pendiente de un proveedor autorizado: el analista captura los campos.")}</p>
        {!(files.data?.length) ? <p className={s.empty}>{t("Sin documentos.")}</p> : (
          <ul className={s.list}>
            {files.data!.map(f => (
              <li key={f.id}>
                <div>
                  <p className={s.name}><a className={s.link} href={`/api/screening/evidence?fileId=${f.id}`} rel="noreferrer">{f.file_name}</a> <span className={s.tag}>{t(REVIEW_LABEL[f.review_status] ?? f.review_status)}</span></p>
                  <p className={s.muted}>{t(CHECK_LABEL[f.check_type] ?? f.check_type)} · {f.doc_type ? t(DOC_TYPE_LABEL[f.doc_type] ?? f.doc_type) : t("Sin clasificar")} · v{f.version} · {Math.max(1, Math.round(f.size_bytes / 1024))} KB · {f.uploaded_by_kind === "candidate" ? t("Aportado por la persona candidata") : t("Cargado por el equipo")}{f.expires_on ? ` · ${t("Vence")}: ${f.expires_on}` : ""}{f.sha256 ? ` · SHA-256 ${f.sha256.slice(0, 10)}…` : ""}</p>
                  {f.review_note && <p className={s.muted}>{f.review_note}</p>}
                  {f.expires_on && f.expires_on < new Date().toISOString().slice(0, 10) && <p className={s.danger}>{t("Documento vencido.")}</p>}
                </div>
                {!c.redacted_at && can("document.review") && (
                  <ActionForm action={A.reviewDocumentAction} submit="Guardar revisión" hidden={{ ...hid, fileId: f.id }} closable="Revisar" reset={false} fields={[
                    { name: "status", label: "Resultado de la revisión", type: "select", required: true, defaultValue: f.review_status, options: Object.entries(REVIEW_LABEL).map(([id, label]) => ({ id, label })) },
                    { name: "docType", label: "Clasificación", type: "select", defaultValue: f.doc_type ?? "", options: DOC_TYPES.map(d => ({ id: d, label: DOC_TYPE_LABEL[d] })) },
                    { name: "expiresOn", label: "Fecha de vencimiento", type: "date", defaultValue: f.expires_on ?? "" },
                    { name: "f_full_name", label: "Campo: nombre en el documento", max: 160 },
                    { name: "f_issuer", label: "Campo: emisor", max: 160 },
                    { name: "f_issued_on", label: "Campo: fecha de expedición", type: "date" },
                    { name: "note", label: "Observaciones / corrección solicitada", type: "textarea", max: 600 },
                  ]} />
                )}
              </li>
            ))}
          </ul>
        )}
      </section>

      {/* Clarifications */}
      <section className={s.panel}>
        <h2>{t("Aclaraciones y rectificaciones")}</h2>
        <ul className={s.list}>
          {(clars.data ?? []).map(q => (
            <li key={q.id}>
              <div>
                <p className={s.name}>{q.kind === "rectification" ? t("Rectificación solicitada por la persona candidata") : t("Aclaración para") + " " + t(q.addressed_to === "client" ? "Cliente" : "Persona candidata")} <span className={s.tag}>{t(({ open: "Abierta", answered: "Respondida", closed: "Cerrada" } as Record<string, string>)[q.status as string] ?? q.status)}</span></p>
                <p>{q.question}</p>
                {q.response && <p className={s.muted}>↳ {q.response}</p>}
                <p className={s.muted}>{fmt(q.created_at)}{q.check_type ? " · " + t(CHECK_LABEL[q.check_type] ?? q.check_type) : ""}</p>
              </div>
              {q.status !== "closed" && can("check.update") && <ActionButton action={A.closeClarificationAction} hidden={{ ...hid, clarificationId: q.id }} label="Cerrar" />}
            </li>
          ))}
        </ul>
        {!closed && c.consent_state === "granted" && can("check.update") && (
          <ActionForm action={A.requestClarificationAction} submit="Solicitar" hidden={hid} closable="Solicitar aclaración" fields={[
            { name: "to", label: "Dirigida a", type: "select", required: true, options: [{ id: "candidate", label: "Persona candidata" }, ...(c.client_id ? [{ id: "client", label: "Cliente" }] : [])] },
            { name: "checkType", label: "Verificación relacionada", type: "select", options: checkOptions },
            { name: "question", label: "Pregunta concreta", type: "textarea", required: true, max: 1200 },
            { name: "dueAt", label: "Responder antes de", type: "date" },
          ]} />
        )}
      </section>

      {/* Privacy rights */}
      {!!privacy.data?.length && (
        <section className={s.panel}>
          <h2>{t("Derechos de privacidad")}</h2>
          <ul className={s.list}>
            {privacy.data!.map(r => (
              <li key={r.id}>
                <div><p className={s.name}>{t(PRIVACY_LABEL[r.kind] ?? r.kind)} <span className={s.tag}>{r.status}</span></p>{r.detail && <p>{r.detail}</p>}{r.resolution && <p className={s.muted}>↳ {r.resolution}</p>}<p className={s.muted}>{fmt(r.created_at)}</p></div>
                {can("assign") && r.status !== "resolved" && r.status !== "rejected" && (
                  <ActionForm action={A.resolvePrivacyAction} submit="Guardar" hidden={{ ...hid, requestId: r.id }} closable="Atender" fields={[
                    { name: "status", label: "Estado", type: "select", required: true, options: [{ id: "in_progress", label: "En proceso" }, { id: "resolved", label: "Resuelta" }, { id: "rejected", label: "Improcedente" }] },
                    { name: "resolution", label: "Respuesta a la persona", type: "textarea", max: 1200 },
                  ]} />
                )}
              </li>
            ))}
          </ul>
        </section>
      )}

      {/* Reports */}
      <section className={s.panel}>
        <h2>{t("Informes")}</h2>
        <p className={s.muted}>{t("Cada informe distingue información confirmada, declarada, pendiente, discrepante y no concluyente, e incluye un código de autenticidad verificable. No contiene recomendaciones de contratación.")}</p>
        <ul className={s.list}>
          {(reports.data ?? []).map(r => (
            <li key={r.id}>
              <span>v{r.version} · <span className={s.num}>{r.authenticity_code}</span> · {fmt(r.created_at)}{r.revoked_at ? " · " + t("Revocado") : ""}</span>
              <span className={s.rowActions}>
                <a className={s.link} href={`/api/screening/report/${r.id}`} rel="noreferrer">{t("Descargar PDF")}</a>
                {!r.revoked_at && can("report.issue") && <ActionButton action={A.revokeReportAction} hidden={{ ...hid, reportId: r.id }} label="Revocar" confirm="¿Revocar este informe? El código dejará de validarse como vigente." />}
              </span>
            </li>
          ))}
        </ul>
        {can("report.issue") && (c.workflow_status === "completed" || c.workflow_status === "inconclusive") && !c.redacted_at && (
          <ActionForm action={A.issueReportAction} submit="Emitir informe" hidden={hid} closable="Emitir nueva versión" fields={[
            { name: "template", label: "Plantilla", type: "select", required: true, defaultValue: "standard", options: [{ id: "standard", label: "Estándar" }, { id: "executive", label: "Ejecutiva" }, { id: "white_label", label: "White-label (marca del investigador)" }] },
            { name: "scope", label: "Alcance de la investigación", type: "textarea", max: 1000 },
            { name: "limitations", label: "Limitaciones", type: "textarea", max: 1000 },
          ]} />
        )}
      </section>

      {/* Billing */}
      {can("billing") && !!ledger.data?.length && (
        <section className={s.panel}>
          <h2>{t("Consumo del expediente")}</h2>
          <ul className={s.list}>
            {ledger.data!.map(l => <li key={l.id}><span>{l.kind} · {l.service_code ?? "—"} · {l.credits ? `${l.credits} ${t("créditos")}` : money(l.amount_cents, l.currency, dateLocale(locale))}</span><span className={s.muted}>{l.status}</span></li>)}
          </ul>
          <ActionForm action={A.refundCaseAction} submit="Revertir consumos" hidden={hid} closable="Cancelación / devolución" confirm="¿Revertir los consumos de este expediente?" fields={[
            { name: "reason", label: "Motivo", type: "textarea", required: true, max: 400 },
          ]} />
        </section>
      )}

      {/* Internal comments */}
      <section className={s.panel}>
        <h2>{t("Comentarios internos")}</h2>
        <p className={s.muted}>{t("Solo visibles para el equipo investigador; nunca para el cliente ni la persona candidata.")}</p>
        <ul className={s.list}>
          {(comments.data ?? []).map(m => <li key={m.id}><span>{m.body}</span><span className={s.muted}>{people.get(m.author_id) ?? "—"} · {fmt(m.created_at)}</span></li>)}
        </ul>
        {!c.redacted_at && <ActionForm action={A.addCommentAction} submit="Comentar" hidden={hid} fields={[{ name: "body", label: "Comentario", type: "textarea", required: true, max: 2000 }]} />}
      </section>

      <section className={s.panel}>
        <h2>{t("Línea de tiempo")}</h2>
        <p className={s.muted}>{t("Registro permanente; nadie puede editarlo ni borrarlo.")}</p>
        <ul className={s.list}>
          {(events.data ?? []).map(e => (
            <li key={e.id}><span>{t(EVENT[e.event_kind] ?? e.event_kind)}{e.check_type ? ` · ${t(CHECK_LABEL[e.check_type] ?? e.check_type)}` : ""}{e.summary ? ` → ${t(STATE_LABEL[e.summary] ?? WORKFLOW_LABEL[e.summary] ?? e.summary)}` : ""}</span>
              <span className={s.muted}>{t(ACTOR[e.actor_kind] ?? e.actor_kind)} · {fmt(e.occurred_at)}</span></li>
          ))}
        </ul>
      </section>
    </main>
  );
}
