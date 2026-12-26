import { localeContext } from "../../../../lib/localization/server";
import { performanceText } from "../../../../lib/perf/i18n";
import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { createServerSupabase } from "../../../../lib/supabase-server";
import { label } from "../../../../lib/perf/competencies";
import { CheckinForm, CommentForm, EvidenceForm, PlanTransitions } from "../../_components/PlanLifecycle";
import { ROLE_WORKFLOWS } from "../../../../lib/career-role-workflows";
import s from "../../desempeno.module.css";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const STATE: Record<string, string> = { draft: "Borrador", pending_approval: "En aprobación", active: "Activo", at_risk: "En riesgo",
  completed: "Cumplido", cancelled: "Cancelado", archived: "Archivado" };
const TYPE: Record<string, string> = { development: "Desarrollo", improvement: "Plan de mejora", career: "Plan de carrera", okr: "OKR" };
const KR_STATUS: Record<string, string> = { on_track: "En curso", at_risk: "En riesgo", off_track: "Atrasado", done: "Logrado" };

export default async function PlanesPage({ params, searchParams }: { params: Promise<{ userId: string }>; searchParams: Promise<{ vista?: string }> }) {
  const { userId } = await params;
  const { vista } = await searchParams;
  if (!UUID.test(userId)) notFound();
  const { locale } = await localeContext();
  const t = (value: string) => performanceText(locale, value);
  const supabase = await createServerSupabase();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) redirect("/login");
  const closedView = vista === "cerrados";
  // RLS: la persona, su líder, el responsable u owner/admin.
  let q = supabase.from("perf_development_plans")
    .select("id, organization_id, objective, description, state, plan_type, due_on, owner_id, cycle_id, approved_at, rejection_note, target_position_key, perf_plan_key_results(id, competency_key, description, start_value, target_value, current_value, unit, position, due_on, owner_id, status)")
    .eq("subject_id", userId).order("created_at", { ascending: false });
  q = closedView ? q.in("state", ["completed", "cancelled", "archived"]) : q.not("state", "in", "(completed,cancelled,archived)");
  const { data: plans, error } = await q;
  const ids = (plans ?? []).map(p => p.id);
  const [{ data: comments }, { data: evidence }, { data: checkins }, roles, { data: people }, { data: learning }] = await Promise.all([
    ids.length ? supabase.from("perf_plan_comments").select("id,plan_id,author_id,kind,body,created_at").in("plan_id", ids).order("created_at") : Promise.resolve({ data: [] }),
    ids.length ? supabase.from("perf_plan_evidence").select("id,plan_id,key_result_id,title,url,created_at").in("plan_id", ids).order("created_at") : Promise.resolve({ data: [] }),
    ids.length ? supabase.from("perf_plan_checkins").select("id,plan_id,key_result_id,previous_value,new_value,status,note,created_by,created_at").in("plan_id", ids).order("created_at", { ascending: false }).limit(200) : Promise.resolve({ data: [] }),
    Promise.all(ids.map(id => supabase.rpc("perf_plan_viewer_role", { p_plan: id }))),
    supabase.from("organization_memberships").select("user_id,display_name").eq("active", true),
    supabase.from("perf_learning_links").select("plan_id,activity_title,competency_key,activity_key").eq("subject_id", userId),
  ]);
  const roleOf = new Map(ids.map((id, i) => [id, (roles[i]?.data as string | null) ?? null]));
  const who = new Map((people ?? []).map(p => [p.user_id, p.display_name ?? t("Colaborador")]));
  const today = new Date().toISOString().slice(0, 10);
  const pctOf = (k: { start_value: number; target_value: number; current_value: number }) => {
    const span = Number(k.target_value) - Number(k.start_value);
    return span === 0 ? (Number(k.current_value) >= Number(k.target_value) ? 100 : 0) : Math.max(0, Math.min(100, ((Number(k.current_value) - Number(k.start_value)) / span) * 100));
  };

  return (
    <main className={s.page}>
      <header className={s.hero}>
        <p className={s.eyebrow}>{t("Desempeño y carrera")}</p>
        <header className="gx-heading"><h1>{user.id === userId ? t("Mi plan de desarrollo") : `${t("Plan de desarrollo")} · ${who.get(userId) ?? ""}`}</h1></header>
        <p className={s.lead}>{t("Objetivos, resultados clave, avances, evidencias y retroalimentación durante todo su ciclo de vida.")}</p>
        <nav className={s.rowActions}>
          <Link href={`/desempeno/planes/${userId}/nuevo`} className={s.btn}>{t("Nuevo objetivo")}</Link>
          <Link className={s.link} href={`/desempeno/planes/${userId}`} aria-current={!closedView ? "page" : undefined}>{t("Vigentes")}</Link>
          <Link className={s.link} href={`/desempeno/planes/${userId}?vista=cerrados`} aria-current={closedView ? "page" : undefined}>{t("Cerrados y archivados")}</Link>
          <Link className={s.link} href={`/desempeno/historial/${userId}`}>{t("Evolución y carrera")}</Link>
        </nav>
      </header>
      {error && <p role="alert" className={s.bad}>{t("No se pudieron cargar los objetivos.")}</p>}
      {!error && (plans ?? []).length === 0 && <div className={s.empty}>{closedView ? t("No hay objetivos cerrados.") : t("Todavía no hay objetivos.")}</div>}
      {plans?.map((p) => {
        const krs = [...p.perf_plan_key_results].sort((a, b) => a.position - b.position);
        const progress = krs.length ? Math.round(krs.reduce((a, k) => a + pctOf(k), 0) / krs.length) : 0;
        const overdue = p.due_on && p.due_on < today && !["completed", "cancelled", "archived"].includes(p.state);
        const role = roleOf.get(p.id) ?? null;
        const editable = !["completed", "cancelled", "archived"].includes(p.state);
        const canCheckin = p.state === "active" || p.state === "at_risk";
        return (
          <article key={p.id} className={s.panel}>
            <div className={s.planHead}>
              <h2>{p.objective}</h2>
              <span className={p.state === "at_risk" || overdue ? s.badgeWarn : p.state === "active" || p.state === "completed" ? s.badgeGood : s.badge}>
                {t(STATE[p.state] ?? p.state)}{overdue ? ` · ${t("Vencido")}` : ""}</span>
            </div>
            <p className={s.muted}>{t(TYPE[p.plan_type] ?? p.plan_type)} · {progress}% {t("de avance")}{p.due_on ? ` · ${t("vence")} ${p.due_on}` : ""}
              {p.owner_id && p.owner_id !== userId ? ` · ${t("Responsable")}: ${who.get(p.owner_id) ?? ""}` : ""}
              {p.target_position_key ? ` · ${t("Puesto objetivo")}: ${(ROLE_WORKFLOWS as Record<string, { title?: string }>)[p.target_position_key]?.title ?? p.target_position_key.replace(/_/g, " ")}` : ""}</p>
            {p.description && <p>{p.description}</p>}
            {p.rejection_note && p.state === "draft" && <p className={s.warn}>{t("Cambios solicitados")}: {p.rejection_note}</p>}
            <ul className={s.krs}>
              {krs.map((k) => (
                <li key={k.id}>
                  <div className={s.barHead}>
                    <span>{k.description}{k.competency_key && <span className={s.compChip}>{t(label(k.competency_key))}</span>}
                      <span className={k.status === "done" ? s.badgeGood : k.status === "on_track" ? s.badge : s.badgeWarn}>{t(KR_STATUS[k.status] ?? k.status)}</span></span>
                    <span className={s.num}>{Number(k.current_value)}/{Number(k.target_value)} {k.unit}{k.due_on ? ` · ${k.due_on}` : ""}{k.owner_id && k.owner_id !== userId ? ` · ${who.get(k.owner_id) ?? ""}` : ""}</span>
                  </div>
                  <div className={s.track} role="progressbar" aria-valuenow={Math.round(pctOf(k))} aria-valuemin={0} aria-valuemax={100}><div className={s.fill} style={{ width: `${pctOf(k)}%` }} /></div>
                  {canCheckin && role && <details className={s.checkin}><summary>{t("Registrar avance")}</summary><CheckinForm subjectId={userId} keyResultId={k.id} current={Number(k.current_value)} unit={k.unit} /></details>}
                </li>
              ))}
            </ul>
            <PlanTransitions subjectId={userId} planId={p.id} role={role} state={p.state} />
            {editable && role && <p><Link className={s.link} href={`/desempeno/planes/${userId}/nuevo?plan=${p.id}`}>{t("Editar objetivo")}</Link></p>}
            {(learning ?? []).some(l => l.plan_id === p.id) && <details open><summary className={s.name}>{t("Formación vinculada")}</summary>
              <ul>{(learning ?? []).filter(l => l.plan_id === p.id).map(l => <li key={l.activity_key} className={s.muted}>{l.activity_title} · {t(label(l.competency_key))}</li>)}</ul></details>}
            <details><summary className={s.name}>{t("Evidencias")} ({(evidence ?? []).filter(e => e.plan_id === p.id).length})</summary>
              <ul>{(evidence ?? []).filter(e => e.plan_id === p.id).map(e => <li key={e.id}>
                <a className={s.link} href={`/desempeno/planes/evidencia/${e.id}`} rel="noopener noreferrer">{e.title}</a>
                <span className={s.muted}> · {new Date(e.created_at).toLocaleDateString(locale)}</span></li>)}</ul>
              {editable && role && <EvidenceForm subjectId={userId} planId={p.id} keyResults={krs.map(k => ({ id: k.id, label: k.description }))} />}
            </details>
            <details><summary className={s.name}>{t("Comentarios y retroalimentación")} ({(comments ?? []).filter(c => c.plan_id === p.id).length})</summary>
              <ul className={s.list}>{(comments ?? []).filter(c => c.plan_id === p.id).map(c => <li key={c.id}>
                <div><p className={s.name}>{who.get(c.author_id) ?? t("Colaborador")} {c.kind !== "comment" && <span className={s.badge}>{t(({ feedback: "Retroalimentación", approval: "Aprobación", rejection: "Cambios solicitados" } as Record<string, string>)[c.kind] ?? c.kind)}</span>}</p>
                  <p>{c.body}</p></div><span className={s.muted}>{new Date(c.created_at).toLocaleString(locale)}</span></li>)}</ul>
              {role && <CommentForm subjectId={userId} planId={p.id} canFeedback={role === "leader"} />}
            </details>
            <details><summary className={s.name}>{t("Historial de avances")}</summary>
              <ul>{(checkins ?? []).filter(c => c.plan_id === p.id).map(c => <li key={c.id} className={s.muted}>
                {new Date(c.created_at).toLocaleString(locale)} · {krs.find(k => k.id === c.key_result_id)?.description ?? ""}: {c.previous_value ?? "—"} → {c.new_value}
                {c.status ? ` · ${t(KR_STATUS[c.status] ?? c.status)}` : ""}{c.note ? ` · «${c.note}»` : ""} · {who.get(c.created_by) ?? ""}</li>)}</ul>
            </details>
          </article>
        );
      })}
    </main>
  );
}
