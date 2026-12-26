import Link from "next/link";
import { localeContext } from "../../../lib/localization/server";
import { st } from "../../../lib/screening/i18n";
import { CLOSED_STATUSES, PRIORITY_LABEL, ROLE_LABEL, SLA_LABEL, WORKFLOW_LABEL, slaState, type Person } from "../../../lib/screening/model";
import { dateLocale, requireScreening } from "../../../lib/screening/server";
import { ActionButton } from "../ui";
import { autoAssignAction } from "../ops-actions";
import { ScreeningNav } from "../nav";
import s from "../../desempeno/desempeno.module.css";

const VIEWS = [
  ["all", "Todas las abiertas"], ["mine", "Asignadas a mí"], ["unassigned", "Sin asignar"], ["overdue", "Atrasadas"],
  ["soon", "Próximas a vencer"], ["clarification", "Requieren aclaración"], ["external", "Pendiente de respuesta externa"],
  ["qa", "En revisión de calidad"], ["consent", "Pendientes de consentimiento"],
] as const;
const PRIORITY_ORDER: Record<string, number> = { urgent: 0, high: 1, normal: 2, low: 3 };

export default async function OperationsPage({ searchParams }: { searchParams: Promise<{ empresa?: string; vista?: string; prioridad?: string }> }) {
  const { locale } = await localeContext();
  const t = (v: string) => st(locale, v);
  const sp = await searchParams;
  const ctx = await requireScreening(sp.empresa, "case.read");
  const { supabase, user, current, roles, can } = ctx;
  const org = current.organizationId;
  const [{ data: rows }, { data: dirData }, { data: clars }] = await Promise.all([
    supabase.from("screening_cases").select("id,candidate_name,role_name,workflow_status,priority,due_at,assigned_to,created_at,client_id,country")
      .eq("organization_id", org).not("workflow_status", "in", `(${CLOSED_STATUSES.join(",")})`).order("due_at", { ascending: true, nullsFirst: false }).limit(500),
    supabase.rpc("screening_people", { p_org: org }),
    supabase.from("screening_clarifications").select("case_id").eq("organization_id", org).eq("status", "open"),
  ]);
  const dir = (dirData as Person[] | null) ?? [];
  const name = (id: string | null) => (id ? dir.find(p => p.userId === id)?.name ?? "—" : t("Sin asignar"));
  const openClar = new Set((clars ?? []).map(c => c.case_id));
  const all = (rows ?? []).map(r => ({ ...r, sla: slaState(r.due_at, r.workflow_status) }));
  const view = VIEWS.some(v => v[0] === sp.vista) ? sp.vista! : "all";
  const filtered = all.filter(r => {
    if (sp.prioridad && r.priority !== sp.prioridad) return false;
    switch (view) {
      case "mine": return r.assigned_to === user.id;
      case "unassigned": return !r.assigned_to;
      case "overdue": return r.sla === "overdue";
      case "soon": return r.sla === "due_soon";
      case "clarification": return r.workflow_status === "needs_clarification" || openClar.has(r.id);
      case "external": return r.workflow_status === "pending_external";
      case "qa": return r.workflow_status === "quality_review";
      case "consent": return r.workflow_status === "pending_consent";
      default: return true;
    }
  }).sort((a, b) => (PRIORITY_ORDER[a.priority] - PRIORITY_ORDER[b.priority]) || ((a.due_at ?? "9") < (b.due_at ?? "9") ? -1 : 1));
  const count = (k: string) => all.filter(r => k === "overdue" ? r.sla === "overdue" : k === "soon" ? r.sla === "due_soon" : k === "unassigned" ? !r.assigned_to : k === "qa" ? r.workflow_status === "quality_review" : r.workflow_status === "needs_clarification" || openClar.has(r.id)).length;
  const fmtD = (d: string) => new Date(d).toLocaleDateString(dateLocale(locale), { weekday: "short", day: "numeric", month: "short" });
  const agenda = new Map<string, typeof all>();
  for (const r of all) if (r.due_at && new Date(r.due_at).getTime() < Date.now() + 14 * 86400000) {
    const k = r.due_at.slice(0, 10); agenda.set(k, [...(agenda.get(k) ?? []), r]);
  }
  const operators = dir.filter(p => p.operatorActive && p.operatorRole && ["investigator", "supervisor", "document_analyst"].includes(p.operatorRole));
  const href = (v: string) => `/screening/operaciones?empresa=${org}&vista=${v}${sp.prioridad ? "&prioridad=" + sp.prioridad : ""}`;

  return (
    <main className={s.page}>
      <header className={s.hero}>
        <p className={s.eyebrow}>{t("Background Screening")}</p>
        <header className="gx-heading"><h1>{t("Centro de operaciones de investigación")}</h1></header>
        <p className={s.lead}>{t("Bandeja, prioridades, SLA, carga del equipo y calendario de vencimientos.")}</p>
        <ScreeningNav locale={locale} roles={roles} current={current} active="/screening/operaciones" />
      </header>

      <section className={s.kpis} aria-label={t("Resumen")}>
        {[["overdue", "Atrasadas"], ["soon", "Próximas a vencer"], ["unassigned", "Sin asignar"], ["clarification", "Requieren aclaración"], ["qa", "En revisión de calidad"]].map(([k, l]) => (
          <Link key={k} href={href(k)} className={s.kpi}><span className={s.num}>{count(k)}</span><span className={s.muted}>{t(l)}</span></Link>
        ))}
      </section>

      <section className={s.panel}>
        <h2>{t("Bandeja de investigaciones")}</h2>
        <nav className={s.tags} aria-label={t("Vistas")}>
          {VIEWS.map(([k, l]) => <Link key={k} href={href(k)} className={k === view ? s.optionActive : s.option}>{t(l)}</Link>)}
        </nav>
        <nav className={s.tags} aria-label={t("Prioridad")}>
          {["", "urgent", "high", "normal", "low"].map(p => (
            <Link key={p || "all"} className={(sp.prioridad ?? "") === p ? s.optionActive : s.option}
              href={`/screening/operaciones?empresa=${org}&vista=${view}${p ? "&prioridad=" + p : ""}`}>{p ? t(PRIORITY_LABEL[p]) : t("Todas")}</Link>
          ))}
        </nav>
        {!filtered.length ? <p className={s.empty}>{t("No hay investigaciones en esta vista.")}</p> : (
          <div className={s.tableWrap}>
            <table className={s.table}>
              <thead><tr><th>{t("Persona candidata")}</th><th>{t("Prioridad")}</th><th>{t("Estado")}</th><th>{t("Responsable")}</th><th>{t("Fecha límite")}</th><th>{t("SLA")}</th><th /></tr></thead>
              <tbody>
                {filtered.map(r => (
                  <tr key={r.id}>
                    <td><strong>{r.candidate_name}</strong><br /><span className={s.muted}>{r.role_name} · {r.country}</span></td>
                    <td><span className={r.priority === "urgent" ? s.tagCritical : s.tag}>{t(PRIORITY_LABEL[r.priority])}</span></td>
                    <td>{t(WORKFLOW_LABEL[r.workflow_status])}</td>
                    <td>{name(r.assigned_to)}</td>
                    <td>{r.due_at ? fmtD(r.due_at) : "—"}</td>
                    <td><span className={r.sla === "overdue" ? s.tagCritical : r.sla === "due_soon" ? s.badgeWarn : s.muted}>{t(SLA_LABEL[r.sla])}</span></td>
                    <td className={s.rowActions}>
                      {!r.assigned_to && can("assign") && <ActionButton action={autoAssignAction} hidden={{ caseId: r.id }} label="Auto-asignar" />}
                      <Link className={s.link} href={`/screening/${r.id}`}>{t("Abrir →")}</Link>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>

      <div className={s.split}>
        <section className={s.panel}>
          <h2>{t("Carga operativa del equipo")}</h2>
          {!operators.length ? <p className={s.empty}>{t("Configura operadores en Configuración para usar la asignación automática.")}</p> : (
            <ul className={s.bars}>
              {operators.map(p => {
                const pct = Math.min(100, Math.round(100 * p.openCases / Math.max(1, p.maxOpen ?? 25)));
                return (
                  <li key={p.userId}>
                    <div className={s.barHead}><span>{p.name} · {t(ROLE_LABEL[p.operatorRole!])}{p.available === false ? " · " + t("No disponible") : ""}</span><span className={s.num}>{p.openCases}/{p.maxOpen}</span></div>
                    <div className={s.track}><div className={pct >= 90 ? s.barFill : s.barGood} style={{ width: pct + "%" }} /></div>
                  </li>
                );
              })}
            </ul>
          )}
        </section>
        <section className={s.panel}>
          <h2>{t("Calendario de vencimientos (14 días)")}</h2>
          {!agenda.size ? <p className={s.empty}>{t("Sin vencimientos próximos.")}</p> : (
            <ul className={s.list}>
              {[...agenda.entries()].sort().map(([day, list]) => (
                <li key={day}>
                  <strong>{fmtD(day + "T12:00:00Z")}</strong>
                  <span>{list.map(r => <Link key={r.id} className={s.link} href={`/screening/${r.id}`}>{r.candidate_name} </Link>)}</span>
                </li>
              ))}
            </ul>
          )}
        </section>
      </div>
    </main>
  );
}
