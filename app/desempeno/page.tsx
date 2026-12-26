import { localeContext } from "../../lib/localization/server";
import { performanceText } from "../../lib/perf/i18n";
import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { cookies } from "next/headers";
import { createServerSupabase } from "../../lib/supabase-server";
import { KIND_LABEL } from "../../lib/perf/competencies";
import { externalFeedbackEnabled, performanceReviewsEnabled } from "../../lib/perf/feature";
import { peopleText } from "../../lib/people-intelligence/i18n";
import { CycleStatusButton } from "./cycle-status-button";
import { StartReviewButton } from "./start-review-button";
import { getSkillsGap } from "./actions";
import { SkillsGapDashboard } from "./_components/SkillsGapDashboard";
import s from "./desempeno.module.css";

export default async function DesempenoPage({ searchParams }: { searchParams: Promise<{ ciclo?: string; empresa?: string; persona?: string }> }) {
  if (!performanceReviewsEnabled()) notFound();
  const {locale}=await localeContext();
  const t=(text:string)=>performanceText(locale,text);
  const { ciclo: selectedCycleId, empresa: requestedOrg, persona: requestedSubject } = await searchParams;
  const supabase = await createServerSupabase();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) redirect("/login");

  const { data: memberships } = await supabase
    .from("organization_memberships").select("organization_id,role,reports_to")
    .eq("user_id", user.id).eq("active", true);
  const accessChecks = await Promise.all((memberships ?? []).map(m =>
    supabase.rpc("has_module_access", { p_org: m.organization_id, p_entitlement: "performance_reviews" })));
  const licensedOrgs = (memberships ?? []).filter((_, index) => accessChecks[index]?.data === true);
  if (!licensedOrgs.length) notFound();
  const cookieOrg = (await cookies()).get("codezero_organization")?.value;
  const organizationId = licensedOrgs.find(m=>m.organization_id===requestedOrg)?.organization_id
    ?? licensedOrgs.find(m=>m.organization_id===cookieOrg)?.organization_id
    ?? licensedOrgs[0].organization_id;
  const adminOrgs = licensedOrgs.filter(m => m.role === "owner" || m.role === "admin");
  const { data: organizations } = await supabase.from("organizations").select("id,name")
    .in("id", licensedOrgs.map(m=>m.organization_id));
  const orgLabel = (id:string) => organizations?.find(o=>o.id===id)?.name ?? "Empresa";
  const { data: cycles } = await supabase
    .from("perf_review_cycles")
    .select("id, organization_id, name, starts_on, ends_on, state, includes_peers, review_mode")
    .eq("organization_id", organizationId)
    .in("state", ["open", "closed"])
    .order("ends_on", { ascending: false })
    .limit(20);
  const cycle = cycles?.find(c => c.id === selectedCycleId) ?? cycles?.find(c => c.state === "open") ?? cycles?.[0];
  const cycleActive = cycle?.state === "open";
  // Ciclos del motor 90°/180°/360°: cada persona ve solo las evaluaciones que tiene asignadas.
  const engine = !!cycle && ["90", "180", "360"].includes(cycle.review_mode);
  const { data: assigned } = engine ? await supabase.rpc("perf_my_assignments", { p_cycle: cycle!.id }) : { data: [] };
  const myAssignments = (assigned ?? []) as { assignment_id: string; subject_id: string; display_name: string | null; kind: string; review_id: string | null; review_state: string | null }[];

  const { data: myReviews } = cycle ? await supabase
    .from("perf_reviews")
    .select("id, cycle_id, subject_id, kind, state")
    .eq("reviewer_id", user.id).eq("cycle_id", cycle.id) : {data: []};

  // Equipo: RLS de organization_memberships ya limita a lo que el usuario puede gestionar
  const { data: team } = cycle
    ? await supabase
        .from("organization_memberships")
        .select("user_id, display_name, job_title")
        .eq("organization_id", cycle.organization_id)
        .eq("reports_to", user.id)
        .eq("active", true)
    : { data: [] };

  // Solo compañeros autorizados del mismo equipo; la RPC no expone el directorio.
  const { data: peers } = cycle?.includes_peers && !engine
    ? await supabase.rpc("perf_peer_candidates", { p_cycle: cycle.id })
    : { data: [] };
  const peerList: { user_id: string; display_name: string | null }[] = Array.isArray(peers) ? peers : [];
  const myMembership = memberships?.find(m => m.organization_id === cycle?.organization_id);
  const upwardId = cycle?.includes_peers && !engine ? myMembership?.reports_to : null;

  const isCurrentAdmin = adminOrgs.some(m => m.organization_id === organizationId);
  const { data: visiblePeople } = isCurrentAdmin
    ? await supabase.from("organization_memberships").select("user_id,display_name,job_title").eq("organization_id", organizationId).eq("active", true).order("display_name")
    : { data: team ?? [] };
  const people = (visiblePeople ?? []).filter(m => m.user_id !== user.id);
  const subjectId = requestedSubject === user.id ? user.id : people.some(m => m.user_id === requestedSubject) ? requestedSubject! : people[0]?.user_id ?? user.id;
  const canSeeSelected = subjectId === user.id || (await supabase.rpc("perf_can_manage", { p_org: organizationId, p_subject: subjectId })).data === true;
  const gap = cycle && canSeeSelected ? await getSkillsGap(cycle.id, subjectId) : null;
  const orgQuery = `?empresa=${encodeURIComponent(organizationId)}`;

  const names = new Map((team ?? []).map((m) => [m.user_id, m.display_name]));
  const selfReview = myReviews?.find((r) => r.cycle_id === cycle?.id && r.kind === "self");

  return (
    <main className={s.page}>
      <header className={s.hero}>
        <p className={s.eyebrow}>{t("Desempeño y carrera")}</p>
        <header className="gx-heading"><h1>{t("Evaluación de desempeño")}</h1></header>
        {cycle ? (
          <p className={s.lead}>
            {cycle.name} · {cycleActive ? t("abierto hasta") : t("cerrado el")} {new Date(cycle.ends_on).toLocaleDateString(locale === "en" ? "en-US" : locale === "pt" ? "pt-BR" : locale === "fr" ? "fr-FR" : "es-MX", { day: "numeric", month: "long" })}
          </p>
        ) : (
          <p className={s.lead}>{t("No hay un ciclo de evaluación abierto.")}</p>
        )}
      </header>

      {licensedOrgs.length > 1 && (
        <nav className={s.rowActions} aria-label={t("Seleccionar empresa")}>
          {licensedOrgs.map(m => <Link key={m.organization_id} className={s.link}
            href={"/desempeno?empresa=" + encodeURIComponent(m.organization_id)}>{orgLabel(m.organization_id)}</Link>)}
        </nav>
      )}
      {(cycles?.length ?? 0) > 1 && (
        <nav className={s.rowActions} aria-label={t("Elegir ciclo de evaluación")}>
          {cycles?.map(c => <Link key={c.id} className={s.link} href={"/desempeno?empresa=" + encodeURIComponent(organizationId) + "&ciclo=" + encodeURIComponent(c.id) + "&persona=" + encodeURIComponent(subjectId)}>{c.name}</Link>)}
        </nav>
      )}
      <section className={s.panel}>
        <h2>{t("Gráficas y resultados")}</h2>
        <nav className={s.hubLinks} aria-label={t("Gráficas y resultados")}>
          <Link className={s.btnGhost} href={`/desempeno/historial/${user.id}${orgQuery}`}>{t("Historial")}</Link>
          <Link className={s.btnGhost} href={`/desempeno/planes/${user.id}${orgQuery}`}>{t("Objetivos y planes")}</Link>
          <Link className={s.btnGhost} href={`/desempeno/1-a-1${orgQuery}`}>{t("Reuniones 1:1")}</Link>
          <Link className={s.btnGhost} href={`/desempeno/carrera/${user.id}${orgQuery}`}>{t("Preparación de carrera")}</Link>
          {(isCurrentAdmin || people.length > 0) && <Link className={s.btn} href={`/desempeno/analitica${orgQuery}`}>{t(isCurrentAdmin ? "Analítica ejecutiva de desempeño" : "Analítica de mi equipo")}</Link>}
          {isCurrentAdmin && <Link className={s.btnGhost} href={`/desempeno/360${orgQuery}`}>{t("Administrar ciclos de evaluación")}</Link>}
          {isCurrentAdmin && externalFeedbackEnabled() && <Link className={s.btnGhost} href={`/desempeno/externos${orgQuery}`}>{peopleText(locale,"Retroalimentación externa")}</Link>}
        </nav>
        {people.length > 0 && <form method="get" className={s.hubLinks}>
          <input type="hidden" name="empresa" value={organizationId} />
          {cycle && <input type="hidden" name="ciclo" value={cycle.id} />}
          <label>{t("Colaborador")} <select name="persona" defaultValue={subjectId} className={s.input}><option value={user.id}>{t("Mi autoevaluación")}</option>{people.map(m => <option key={m.user_id} value={m.user_id}>{m.display_name ?? t("Colaborador")}</option>)}</select></label>
          <button className={s.btn} type="submit">{t("Aplicar")}</button>
        </form>}
        {canSeeSelected && <nav className={s.hubLinks} aria-label={t("Colaborador")}>
          {cycle && <Link className={s.link} href={`/desempeno/brechas/${cycle.id}/${subjectId}`}>{t("Skills Gap Analysis")}</Link>}
          <Link className={s.link} href={`/desempeno/historial/${subjectId}${orgQuery}`}>{t("Historial")}</Link>
          <Link className={s.link} href={`/desempeno/planes/${subjectId}${orgQuery}`}>{t("Objetivos y planes")}</Link>
          <Link className={s.link} href={`/desempeno/carrera/${subjectId}${orgQuery}`}>{t("Preparación de carrera")}</Link>
        </nav>}
      </section>
      {cycle && gap?.ok && gap.data.length > 0 && <SkillsGapDashboard rows={gap.data} planHref={`/desempeno/planes/${subjectId}/nuevo?ciclo=${cycle.id}`} />}
      {cycle && (
        <section className={s.grid2}>
          <Card title={t("Mi autoevaluación")}>
            {selfReview?.state === "submitted" ? (
              <Link className={s.link} href={`/desempeno/brechas/${cycle.id}/${user.id}`}>
                Ver mi Skills Gap →
              </Link>
            ) : engine && !myAssignments.some(a => a.kind === "self") ? (
              <p className={s.muted}>{t("Esta modalidad no incluye autoevaluación.")}</p>
            ) : selfReview ? (
              <Link className={s.link} href={`/desempeno/evaluacion/${selfReview.id}`}>{t("Continuar borrador →")}</Link>
            ) : cycleActive ? (
              <StartReviewButton cycleId={cycle.id} subjectId={user.id} kind="self" />
            ) : (
              <p className={s.muted}>{t("No hay autoevaluación en este ciclo cerrado.")}</p>
            )}
          </Card>
          <Card title={t("Mi plan de carrera")}>
            <Link className={s.link} href={`/desempeno/planes/${user.id}`}>{t("Ver objetivos y resultados clave →")}</Link>
          </Card>
        </section>
      )}

      {engine && cycle && (
        <section className={s.panel}>
          <h2>{t("Evaluaciones asignadas a mí")}</h2>
          {myAssignments.filter(a => a.kind !== "self").length === 0 ? <p className={s.muted}>{t("No tienes evaluaciones asignadas en este ciclo.")}</p> :
          <ul className={s.list}>
            {myAssignments.filter(a => a.kind !== "self").map(a => (
              <li key={a.assignment_id}>
                <div><p className={s.name}>{a.display_name ?? t("Colaborador")}</p><p className={s.muted}>{t(KIND_LABEL[a.kind as keyof typeof KIND_LABEL])}</p></div>
                {a.review_id ? <Link className={s.link} href={`/desempeno/evaluacion/${a.review_id}`}>{a.review_state === "submitted" ? t("Ver evaluación enviada") : t("Continuar evaluación")}</Link>
                  : cycleActive ? <StartReviewButton cycleId={cycle.id} subjectId={a.subject_id} kind={a.kind as "manager" | "peer" | "direct_report"} variant="ghost" />
                  : <span className={s.muted}>{t("Ciclo cerrado")}</span>}
              </li>))}
          </ul>}
          <p className={s.muted}>{t("Las respuestas de compañeros y colaboradores son confidenciales: se muestran agregadas con al menos tres respuestas y, en 360°, solo después del cierre.")}</p>
        </section>
      )}

      {!engine && cycle && (team?.length ?? 0) > 0 && (
        <section className={s.panel}>
          <h2>{t("Mi equipo")}</h2>
          <ul className={s.list}>
            {team!.map((m) => {
              const r = myReviews?.find((x) => x.cycle_id === cycle.id && x.subject_id === m.user_id && x.kind === "manager");
              return (
                <li key={m.user_id}>
                  <div>
                    <p className={s.name}>{m.display_name}</p>
                    <p className={s.muted}>{m.job_title ?? t("Sin puesto")}</p>
                  </div>
                  <div className={s.rowActions}>
                    {r ? (
                      <Link className={s.link} href={`/desempeno/evaluacion/${r.id}`}>{r.state === "submitted" ? t("Ver evaluación") : t("Continuar")}</Link>
                    ) : cycleActive ? (
                      <StartReviewButton cycleId={cycle.id} subjectId={m.user_id} kind="manager" variant="ghost" />
                    ) : (
                      <span className={s.muted}>{t("Ciclo cerrado")}</span>
                    )}
                    <Link className={s.link} href={`/desempeno/brechas/${cycle.id}/${m.user_id}`}>Skills Gap</Link>
                  </div>
                </li>
              );
            })}
          </ul>
        </section>
      )}

      {cycle && (peerList.length > 0 || upwardId) && (
        <section className={s.panel}>
          <h2>{t("Evaluaciones 360° de mi organización")}</h2>
          <p className={s.muted}>{t("Los resultados de compañeros y colaboradores se muestran agregados únicamente cuando existen tres o más evaluaciones enviadas. No se comparten las evaluaciones individuales con la persona evaluada.")}</p>
          <ul className={s.list}>
            {peerList.map(peer => {
              const existing = myReviews?.find(r => r.cycle_id === cycle.id && r.subject_id === peer.user_id && r.kind === "peer");
              return <li key={peer.user_id}><span className={s.name}>{peer.display_name ?? t("Compañero")}</span>
                {existing ? <Link className={s.link} href={"/desempeno/evaluacion/" + existing.id}>{existing.state === "submitted" ? t("Ver evaluación enviada") : t("Continuar evaluación")}</Link> :
                  cycleActive ? <StartReviewButton cycleId={cycle.id} subjectId={peer.user_id} kind="peer" variant="ghost" /> :
                  <span className={s.muted}>{t("Ciclo cerrado")}</span>}
              </li>;
            })}
            {upwardId && <li><span className={s.name}>{t("Retroalimentación ascendente a mi líder")}</span>
              {myReviews?.some(r => r.cycle_id === cycle.id && r.subject_id === upwardId && r.kind === "direct_report") ?
                <Link className={s.link} href={"/desempeno/evaluacion/" + myReviews?.find(r => r.cycle_id === cycle.id && r.subject_id === upwardId && r.kind === "direct_report")?.id}>{t("Abrir evaluación")}</Link> :
                cycleActive ? <StartReviewButton cycleId={cycle.id} subjectId={upwardId} kind="direct_report" variant="ghost" /> :
                <span className={s.muted}>{t("Ciclo cerrado")}</span>}
            </li>}
          </ul>
        </section>
      )}
      {cycleActive && myReviews && myReviews.some((r) => r.kind !== "self" && r.kind !== "manager" && r.state === "draft") && (
        <section className={s.panel}>
          <h2>{t("Evaluaciones 360° pendientes")}</h2>
          <ul className={s.list}>
            {myReviews
              .filter((r) => (r.kind === "peer" || r.kind === "direct_report") && r.state === "draft")
              .map((r) => (
                <li key={r.id}>
                  <Link className={s.link} href={`/desempeno/evaluacion/${r.id}`}>
                    {t(KIND_LABEL[r.kind as keyof typeof KIND_LABEL])} · {names.get(r.subject_id) ?? t("Compañero")} →
                  </Link>
                </li>
              ))}
          </ul>
        </section>
      )}
      {adminOrgs.length > 0 && (
        <section className={s.panel} data-web-only="true">
          <h2>{t("Administrar ciclos de evaluación")}</h2>
          <p className={s.muted}>{t("Solo responsables autorizados de la empresa pueden abrir períodos. Cada evaluación utilizará las competencias del puesto asignado.")}</p>
          <p><Link className={s.link} href={"/desempeno/360?empresa=" + encodeURIComponent(organizationId)}>{t("Abrir el centro de ciclos 90°, 180° y 360° →")}</Link></p>
          {cycle && !engine && adminOrgs.some(m=>m.organization_id===cycle.organization_id) && <div className={s.actions}><CycleStatusButton cycleId={cycle.id} state={cycle.state}/></div>}
          {externalFeedbackEnabled() && <p><Link className={s.link} href={"/desempeno/externos?empresa=" + encodeURIComponent(organizationId)}>{peopleText(locale,"Retroalimentación externa")} →</Link></p>}
        </section>
      )}
    </main>
  );
}

function Card({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <div className={s.panel}>
      <h2>{title}</h2>
      {children}
    </div>
  );
}
