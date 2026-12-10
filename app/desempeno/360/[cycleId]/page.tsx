import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { localeContext } from "../../../../lib/localization/server";
import { performanceText } from "../../../../lib/perf/i18n";
import { perfContext } from "../../../../lib/perf/context";
import { label as competencyLabel, KIND_LABEL } from "../../../../lib/perf/competencies";
import { DEFAULT_WEIGHTS, GROUP_MIN_SUBJECTS, MODE_KINDS, STATE_LABEL, type CycleWeights, type ReviewMode } from "../../../../lib/perf/modes";
import { CycleBuilder } from "../cycle-builder";
import { AssignForm, AutoAssignButton, CycleStateActions, ParticipantAdder, ParticipantRowAction, UnassignButton } from "./cycle-admin-client";
import s from "../../desempeno.module.css";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
type Progress = { subject_id: string; display_name: string | null; job_title: string | null; status: string; manager_id: string | null;
  assigned: number; submitted: number; drafts: number; self_done: boolean; manager_done: boolean; external_submitted: number };
type GroupRow = { group_key: string; group_label: string; competency_key: string; evaluated: number; avg_level: number | string; avg_gap: number | string | null };

const AUDIT_LABEL: Record<string, string> = {
  "cycle.created": "Ciclo creado", "cycle.updated": "Configuración actualizada", "cycle.published": "Ciclo publicado", "cycle.migrated": "Ciclo migrado al motor de modalidades", "cycle.*": "Cambio de estado del ciclo",
  "participants.added": "Participantes agregados", "participants.removed": "Participante eliminado", "participants.withdrawn": "Participante dado de baja",
  "assignments.auto": "Asignaciones generadas", "assignments.manual": "Evaluador asignado manualmente", "assignments.cancelled": "Asignación cancelada",
  "results.viewed": "Resultados individuales consultados", "results.group_viewed": "Resultados grupales consultados", "export.downloaded": "Exportación descargada",
  "external.invited": "Invitación externa enviada", "external.renewed": "Invitación externa renovada", "external.results_viewed": "Resultados externos consultados",
  "external.adhoc_opened": "Evaluación externa puntual abierta", "external.form_saved": "Formulario externo guardado", "learning.assigned": "Formación asignada",
};

export default async function CycleAdminPage({ params, searchParams }: { params: Promise<{ cycleId: string }>; searchParams: Promise<{ agrupar?: string }> }) {
  const { cycleId } = await params;
  const { agrupar } = await searchParams;
  if (!UUID.test(cycleId)) notFound();
  const { locale } = await localeContext();
  const t = (v: string) => performanceText(locale, v);
  const ctx0 = await perfContext();
  if (!ctx0) redirect("/login");
  const { data: cycle } = await ctx0.supabase.from("perf_review_cycles")
    .select("id,organization_id,name,review_mode,state,starts_on,ends_on,weights,external_enabled,reminder_every_days,description,frozen_at,closed_at")
    .eq("id", cycleId).maybeSingle();
  if (!cycle) notFound();
  const ctx = await perfContext(cycle.organization_id);
  if (!ctx || ctx.current.organization_id !== cycle.organization_id || !ctx.isAdmin) notFound();
  const sb = ctx.supabase;
  const org = cycle.organization_id;
  const engine = ["90", "180", "360"].includes(cycle.review_mode);
  const mode = (engine ? cycle.review_mode : "360") as ReviewMode;
  const group = (["organization", "department", "team", "position"].includes(agrupar ?? "") ? agrupar : "department") as string;
  const closed = cycle.state === "closed" || cycle.state === "archived";

  const [{ data: members }, { data: teams }, { data: departments }, { data: participants }, { data: assignments }, { data: progress }, { data: audit }, groupRes] = await Promise.all([
    sb.from("organization_memberships").select("user_id,display_name,learning_position_key").eq("organization_id", org).eq("active", true).order("display_name"),
    sb.from("organization_teams").select("id,name").eq("organization_id", org).order("name"),
    sb.from("tt_departments").select("id,name").eq("organization_id", org).eq("active", true).order("name"),
    sb.from("perf_cycle_participants").select("subject_id,status,position_key,manager_id,withdrawn_reason").eq("cycle_id", cycleId),
    sb.from("perf_cycle_assignments").select("id,subject_id,reviewer_id,kind,status,source").eq("cycle_id", cycleId).eq("status", "active"),
    sb.rpc("perf_cycle_progress", { p_cycle: cycleId }),
    sb.from("perf_audit_log").select("id,action,created_at,actor_id,detail").eq("cycle_id", cycleId).order("created_at", { ascending: false }).limit(15),
    closed ? sb.rpc("perf_cycle_group_results", { p_cycle: cycleId, p_group: group }) : Promise.resolve({ data: [] as GroupRow[] }),
  ]);
  const name = new Map((members ?? []).map(m => [m.user_id, m.display_name ?? t("Colaborador")]));
  const memberOpts = (members ?? []).map(m => ({ id: m.user_id, label: m.display_name ?? m.user_id.slice(0, 8) }));
  const positions = [...new Set((members ?? []).map(m => m.learning_position_key).filter(Boolean) as string[])].map(k => ({ id: k, label: k.replace(/_/g, " ") }));
  const active = (participants ?? []).filter(p => p.status === "active");
  const prog = (progress ?? []) as Progress[];
  const assigned = prog.reduce((a, p) => a + p.assigned, 0), submitted = prog.reduce((a, p) => a + p.submitted, 0);
  const pct = assigned ? Math.round((submitted / assigned) * 100) : 0;
  const noLeader = active.filter(p => !(assignments ?? []).some(a => a.subject_id === p.subject_id && a.kind === "manager"));
  const kindOpts = MODE_KINDS[mode].filter(k => k !== "self" && k !== "external").map(k => ({ id: k, label: t(KIND_LABEL[k as keyof typeof KIND_LABEL]) }));
  const rows = (groupRes.data ?? []) as GroupRow[];
  const groups = [...new Set(rows.map(r => r.group_label))];
  const comps = [...new Set(rows.map(r => r.competency_key))];
  const heat = (v: number) => `color-mix(in srgb, var(--accent) ${Math.round(Math.max(0, Math.min(1, (v - 1) / 4)) * 60)}%, transparent)`;

  return <main className={s.page}>
    <header className={s.hero}>
      <p className={s.eyebrow}><Link className={s.link} href={`/desempeno/360?empresa=${org}`}>{t("← Centro de ciclos")}</Link></p>
      <h1>{cycle.name}</h1>
      <p className={s.lead}>{engine ? `${cycle.review_mode}°` : t("Ciclo histórico")} · {t(STATE_LABEL[cycle.state] ?? cycle.state)} · {cycle.starts_on} → {cycle.ends_on}</p>
      {engine && <CycleStateActions cycleId={cycleId} state={cycle.state} />}
    </header>

    <section className={s.kpis} aria-label={t("Indicadores de participación")}>
      <div className={s.kpi}><strong>{active.length}</strong><span>{t("Participantes activos")}</span></div>
      <div className={s.kpi}><strong>{assigned}</strong><span>{t("Evaluaciones asignadas")}</span></div>
      <div className={s.kpi}><strong>{pct}%</strong><span>{t("Avance de respuestas")}</span></div>
      <div className={s.kpi}><strong>{prog.filter(p => p.status === "active" && p.assigned > 0 && p.submitted === p.assigned).length}</strong><span>{t("Colaboradores completos")}</span></div>
      {cycle.state === "draft" && <div className={s.kpi}><strong className={noLeader.length ? s.bad : s.okText}>{noLeader.length}</strong><span>{t("Sin líder evaluador")}</span></div>}
    </section>

    {engine && (cycle.state === "draft" || cycle.state === "open") && <section className={s.panel}>
      <h2>{t("Configuración")}</h2>
      {cycle.state === "open" && <p className={s.muted}>{t("Ciclo publicado: la modalidad, ponderaciones y participantes están congelados. Puedes ajustar nombre, cierre y recordatorios.")}</p>}
      <CycleBuilder organizationId={org} allowedModes={null} initial={{
        id: cycle.id, name: cycle.name, mode, startsOn: cycle.starts_on, endsOn: cycle.ends_on, state: cycle.state,
        weights: { ...DEFAULT_WEIGHTS[mode], ...(cycle.weights as Partial<CycleWeights>) }, externalEnabled: cycle.external_enabled,
        reminderEveryDays: cycle.reminder_every_days, description: cycle.description ?? "" }} />
    </section>}

    {engine && <section className={s.panel}>
      <h2>{t("Participantes")}</h2>
      {cycle.state === "draft" && <ParticipantAdder cycleId={cycleId} members={memberOpts} teams={(teams ?? []).map(x => ({ id: x.id, label: x.name }))}
        departments={(departments ?? []).map(x => ({ id: x.id, label: x.name }))} positions={positions} />}
      {!prog.length ? <p className={s.empty}>{t("Sin participantes todavía.")}</p> :
        <div className={s.tableWrap}><table className={s.table}>
          <thead><tr><th>{t("Colaborador")}</th><th>{t("Estado")}</th><th>{t("Avance")}</th><th>{t("Líder")}</th><th>{t("Acciones")}</th></tr></thead>
          <tbody>{prog.map(p => <tr key={p.subject_id}>
            <td><span className={s.name}>{p.display_name ?? t("Colaborador")}</span><br /><span className={s.muted}>{p.job_title ?? ""}</span></td>
            <td>{p.status === "active" ? <span className={s.badgeGood}>{t("Activo")}</span> :
              <span className={s.badge}>{t("Baja")} · {t(({ departure: "Baja de la empresa", position_change: "Cambio de puesto", excluded: "Excluido del ciclo", other: "Otro" } as Record<string, string>)[(participants ?? []).find(x => x.subject_id === p.subject_id)?.withdrawn_reason ?? "other"] ?? "")}</span>}</td>
            <td>{p.submitted}/{p.assigned}{p.drafts ? ` · ${p.drafts} ${t("en borrador")}` : ""}{p.external_submitted ? ` · ${p.external_submitted} ${t("externas")}` : ""}</td>
            <td>{p.manager_done ? "✓" : (assignments ?? []).some(a => a.subject_id === p.subject_id && a.kind === "manager") ? t("Pendiente") : <span className={s.bad}>{t("Sin líder")}</span>}</td>
            <td>{p.status === "active" && <ParticipantRowAction cycleId={cycleId} subjectId={p.subject_id} state={cycle.state} />}
              {closed && <Link className={s.link} href={`/desempeno/brechas/${cycleId}/${p.subject_id}`}>{t("Resultados")}</Link>}</td>
          </tr>)}</tbody>
        </table></div>}
    </section>}

    {engine && cycle.state !== "archived" && <section className={s.panel}>
      <h2>{t("Evaluadores")}</h2>
      {cycle.state === "draft" && <AutoAssignButton cycleId={cycleId} />}
      {(cycle.state === "draft" || cycle.state === "open") && active.length > 0 && kindOpts.length > 0 &&
        <AssignForm cycleId={cycleId} members={memberOpts} kinds={kindOpts}
          subjects={active.map(p => ({ id: p.subject_id, label: name.get(p.subject_id) ?? p.subject_id.slice(0, 8) }))} />}
      {noLeader.length > 0 && <p className={s.bad} role="status">{t("Colaboradores sin líder asignado")}: {noLeader.map(p => name.get(p.subject_id)).join(", ")}. {t("Asigna un evaluador tipo «líder» antes de publicar.")}</p>}
      {!!assignments?.length && <div className={s.stack}>{[...new Set(assignments.map(a => a.subject_id))]
        .sort((x, y) => (name.get(x) ?? "").localeCompare(name.get(y) ?? "", locale)).map(sid => {
          const mine = assignments.filter(a => a.subject_id === sid);
          const count = (k: string) => mine.filter(a => a.kind === k).length;
          return <details key={sid} className={s.assignGroup}>
            <summary><strong>{name.get(sid) ?? "—"}</strong> <span className={s.muted}>· {mine.length} {t("evaluadores")} · {t("líder")} {count("manager")} · {t("pares")} {count("peer")} · {t("colaboradores")} {count("direct_report")}</span>
              {!count("manager") && <span className={s.badgeWarn}> {t("Sin líder")}</span>}</summary>
            <ul className={s.list}>{mine.map(a => <li key={a.id}>
              <span>{name.get(a.reviewer_id) ?? "—"} · {t(KIND_LABEL[a.kind as keyof typeof KIND_LABEL])}</span>
              {(cycle.state === "draft" || cycle.state === "open") && a.kind !== "self" && <UnassignButton cycleId={cycleId} assignmentId={a.id} />}
            </li>)}</ul>
          </details>;
        })}</div>}
    </section>}

    <section className={s.panel}>
      <h2>{t("Resultados consolidados")}</h2>
      {!closed ? <p className={s.muted}>{t("Los resultados agregados se revelan al cerrar el ciclo, para proteger la confidencialidad de quienes evalúan.")}</p> : <>
        <nav className={s.rowActions} aria-label={t("Agrupar resultados")}>
          {[["department", "Departamento"], ["team", "Equipo"], ["position", "Puesto"], ["organization", "Organización"]].map(([k, l]) =>
            <Link key={k} className={s.link} aria-current={group === k ? "page" : undefined} href={`/desempeno/360/${cycleId}?agrupar=${k}`}>{t(l)}</Link>)}
          <a className={s.link} href={`/desempeno/360/${cycleId}/exportar?agrupar=${group}&formato=csv`}>{t("Exportar CSV")}</a>
          <a className={s.link} href={`/desempeno/360/${cycleId}/exportar?agrupar=${group}&formato=xls`}>{t("Exportar Excel")}</a>
        </nav>
        <p className={s.muted}>{t("Solo se muestran competencias con al menos")} {GROUP_MIN_SUBJECTS} {t("colaboradores evaluados por grupo. Las fuentes anónimas requieren 3 respuestas.")}</p>
        {!rows.length ? <p className={s.empty}>{t("No hay grupos con información suficiente para mostrar resultados sin identificar personas.")}</p> :
          <div className={s.tableWrap}><table className={s.table}>
            <thead><tr><th>{t("Competencia")}</th>{groups.map(g => <th key={g}>{g}</th>)}</tr></thead>
            <tbody>{comps.map(c => <tr key={c}><td>{t(competencyLabel(c))}</td>{groups.map(g => {
              const r = rows.find(x => x.group_label === g && x.competency_key === c);
              return <td key={g}>{r ? <span className={s.heat} style={{ background: heat(Number(r.avg_level)) }} title={`n=${r.evaluated} · ${t("brecha")} ${r.avg_gap ?? "—"}`}>{Number(r.avg_level).toFixed(2)}</span> : "—"}</td>;
            })}</tr>)}</tbody>
          </table></div>}
      </>}
    </section>

    {!!audit?.length && <section className={s.panel}>
      <h2>{t("Auditoría")}</h2>
      <ul className={s.list}>{audit.map(a => <li key={a.id}><span>{t(AUDIT_LABEL[a.action] ?? AUDIT_LABEL[a.action.split(".")[0] + ".*"] ?? a.action)}</span><span className={s.muted}>{name.get(a.actor_id ?? "") ?? t("Sistema")} · {new Date(a.created_at).toLocaleString(locale)}</span></li>)}</ul>
    </section>}
  </main>;
}
