import Link from "next/link";
import { localeContext } from "../../lib/localization/server";
import { st } from "../../lib/screening/i18n";
import { SCREENING_CHECK_TYPES, SENSITIVE_CHECK_TYPES } from "../../lib/screening/feature";
import { CHECK_LABEL, CONSENT_LABEL } from "../../lib/screening/labels";
import { COUNTRIES, PRIORITIES, PRIORITY_LABEL, WORKFLOW_LABEL, WORKFLOW_STATUSES, slaState, SLA_LABEL } from "../../lib/screening/model";
import { dateLocale, screeningContext } from "../../lib/screening/server";
import { ActionForm } from "./ui";
import { createCaseAction, importCasesAction } from "./ops-actions";
import { ScreeningNav } from "./nav";
import s from "../desempeno/desempeno.module.css";

type Search = { empresa?: string; q?: string; estado?: string; cliente?: string };

export default async function ScreeningPage({ searchParams }: { searchParams: Promise<Search> }) {
  const { locale } = await localeContext();
  const t = (v: string) => st(locale, v);
  const sp = await searchParams;
  const { supabase, roles, current, can } = await screeningContext(sp.empresa);
  const org = current!.organizationId;
  let query = supabase.from("screening_cases")
    .select("id,candidate_name,role_name,status,consent_state,workflow_status,priority,due_at,country,client_id,created_at,external_ref,is_demo")
    .eq("organization_id", org).order("created_at", { ascending: false }).limit(200);
  if (sp.estado && (WORKFLOW_STATUSES as readonly string[]).includes(sp.estado)) query = query.eq("workflow_status", sp.estado);
  if (sp.cliente) query = query.eq("client_id", sp.cliente);
  if (sp.q) query = query.or(`candidate_name.ilike.%${sp.q.replace(/[%,()]/g, " ").slice(0, 60)}%,external_ref.ilike.%${sp.q.replace(/[%,()]/g, " ").slice(0, 60)}%`);
  const [{ data: cases }, { data: clients }, { data: packages }, { data: settings }] = await Promise.all([
    query,
    supabase.from("screening_clients").select("id,name").eq("organization_id", org).eq("active", true).order("name"),
    supabase.from("screening_packages").select("id,name").eq("organization_id", org).eq("active", true).order("name"),
    supabase.from("screening_org_settings").select("default_country,is_demo").eq("organization_id", org).maybeSingle(),
  ]);
  const clientName = (id: string | null) => clients?.find(c => c.id === id)?.name ?? t("Interno");
  const fmt = (d: string) => new Date(d).toLocaleDateString(dateLocale(locale), { day: "numeric", month: "short", year: "numeric" });
  const checkOptions = SCREENING_CHECK_TYPES.map(c => ({ id: c, label: CHECK_LABEL[c] + ((SENSITIVE_CHECK_TYPES as readonly string[]).includes(c) ? " (requiere revisión jurídica)" : "") }));
  const countryOptions = COUNTRIES.map(c => ({ id: c.code, label: c.name }));
  const clientOptions = (clients ?? []).map(c => ({ id: c.id, label: c.name }));

  return (
    <main className={s.page}>
      <header className={s.hero}>
        <p className={s.eyebrow}>{t("Background Screening")}</p>
        <header className="gx-heading"><h1>{t("Verificación de antecedentes")}</h1></header>
        <p className={s.lead}>{t("Expedientes de verificación con consentimiento de la persona candidata. Cada resultado lo revisa y documenta una persona; Garciloga no emite recomendaciones de contratación ni calificaciones automáticas.")}</p>
        <ScreeningNav locale={locale} roles={roles} current={current} active="/screening" />
      </header>
      {settings?.is_demo && <p className={s.callout} role="status">{t("Organización demostrativa: todos los datos son ficticios y están separados de organizaciones reales.")}</p>}

      {can("case.write") && (
        <section className={s.panel}>
          <h2>{t("Nueva investigación")}</h2>
          <ActionForm action={createCaseAction} submit="Crear expediente" hidden={{ organizationId: org }} fields={[
            { name: "name", label: "Nombre de la persona candidata", required: true, max: 160 },
            { name: "email", label: "Correo", type: "email", required: true, max: 254 },
            { name: "role", label: "Puesto", required: true, max: 160 },
            { name: "country", label: "País de la investigación", type: "select", required: true, options: countryOptions, defaultValue: settings?.default_country ?? "MX" },
            { name: "clientId", label: "Empresa cliente", type: "select", options: clientOptions },
            { name: "packageId", label: "Paquete de verificaciones", type: "select", options: (packages ?? []).map(p => ({ id: p.id, label: p.name })), hint: "Si eliges un paquete, se ignoran las verificaciones individuales." },
            { name: "checks", label: "Verificaciones individuales", type: "select", multiple: true, options: checkOptions },
            { name: "priority", label: "Prioridad", type: "select", required: true, defaultValue: "normal", options: PRIORITIES.map(p => ({ id: p, label: PRIORITY_LABEL[p] })) },
            { name: "dueAt", label: "Fecha límite (opcional; si no, SLA de la empresa)", type: "date" },
            { name: "externalRef", label: "Referencia externa (opcional)", max: 80 },
            { name: "justification", label: "Justificación por el puesto (obligatoria solo para antecedentes)", type: "textarea", max: 600 },
          ]} />
        </section>
      )}

      {can("case.write") && (
        <section className={s.panel}>
          <h2>{t("Carga masiva (CSV o Excel)")}</h2>
          <p className={s.muted}>{t("Columnas: nombre, correo, puesto; opcionales: país, referencia, prioridad. Máximo 500 filas. Se omiten duplicados del archivo y expedientes abiertos con el mismo correo.")}</p>
          <ActionForm action={importCasesAction} submit="Importar" hidden={{ organizationId: org }} fields={[
            { name: "file", label: "Archivo", type: "file", required: true, accept: ".csv,.xlsx" },
            { name: "checks", label: "Verificaciones para todas las filas", type: "select", multiple: true, required: true, options: checkOptions.filter(o => !(SENSITIVE_CHECK_TYPES as readonly string[]).includes(o.id)) },
            { name: "clientId", label: "Empresa cliente", type: "select", options: clientOptions },
            { name: "country", label: "País por defecto", type: "select", options: countryOptions, defaultValue: settings?.default_country ?? "MX" },
            { name: "dryRun", label: "Solo validar (vista previa, no crea expedientes)", type: "checkbox", defaultValue: "1" },
          ]} />
        </section>
      )}

      <section className={s.panel}>
        <h2>{t("Expedientes")}</h2>
        <form className={s.inline} method="get">
          <input type="hidden" name="empresa" value={org} />
          <label className={s.label}>{t("Buscar")}<input className={s.input} name="q" defaultValue={sp.q ?? ""} maxLength={60} /></label>
          <label className={s.label}>{t("Estado")}
            <select className={s.input} name="estado" defaultValue={sp.estado ?? ""}>
              <option value="">{t("Todos")}</option>
              {WORKFLOW_STATUSES.map(w => <option key={w} value={w}>{t(WORKFLOW_LABEL[w])}</option>)}
            </select>
          </label>
          <label className={s.label}>{t("Cliente")}
            <select className={s.input} name="cliente" defaultValue={sp.cliente ?? ""}>
              <option value="">{t("Todos")}</option>
              {(clients ?? []).map(c => <option key={c.id} value={c.id}>{c.name}</option>)}
            </select>
          </label>
          <button className={s.btn} type="submit">{t("Filtrar")}</button>
        </form>
        {!(cases?.length) ? <p className={s.empty}>{t("Aún no hay casos.")}</p> : (
          <div className={s.tableWrap}>
            <table className={s.table}>
              <thead><tr><th>{t("Persona candidata")}</th><th>{t("Cliente")}</th><th>{t("País")}</th><th>{t("Estado")}</th><th>{t("Consentimiento")}</th><th>{t("SLA")}</th><th>{t("Creado")}</th><th /></tr></thead>
              <tbody>
                {cases!.map(c => {
                  const sla = slaState(c.due_at, c.workflow_status);
                  return (
                    <tr key={c.id}>
                      <td><strong>{c.candidate_name}</strong>{c.is_demo && <span className={s.tag}> DEMO</span>}<br /><span className={s.muted}>{c.role_name}{c.external_ref ? " · " + c.external_ref : ""}</span></td>
                      <td>{clientName(c.client_id)}</td>
                      <td>{c.country}</td>
                      <td><span className={s.badge}>{t(WORKFLOW_LABEL[c.workflow_status] ?? c.workflow_status)}</span></td>
                      <td>{t(CONSENT_LABEL[c.consent_state] ?? c.consent_state)}</td>
                      <td><span className={sla === "overdue" ? s.tagCritical : sla === "due_soon" ? s.badgeWarn : s.muted}>{t(SLA_LABEL[sla])}</span></td>
                      <td>{fmt(c.created_at)}</td>
                      <td><Link className={s.link} href={`/screening/${c.id}`}>{t("Abrir →")}</Link></td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </main>
  );
}
