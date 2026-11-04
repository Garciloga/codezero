import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { createServerSupabase } from "../../lib/supabase-server";
import { KIND_LABEL } from "../../lib/perf/competencies";
import { performanceReviewsEnabled } from "../../lib/perf/feature";
import { CycleForm } from "./cycle-form";
import { CycleStatusButton } from "./cycle-status-button";
import { StartReviewButton } from "./start-review-button";
import s from "./desempeno.module.css";

export default async function DesempenoPage({ searchParams }: { searchParams: Promise<{ ciclo?: string }> }) {
  if (!performanceReviewsEnabled()) notFound();
  const { ciclo: selectedCycleId } = await searchParams;
  const supabase = await createServerSupabase();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) redirect("/login");

  const { data: memberships } = await supabase
    .from("organization_memberships").select("organization_id,role,reports_to")
    .eq("user_id", user.id).eq("active", true);
  const adminOrgs = (memberships ?? []).filter(m => m.role === "owner" || m.role === "admin");
  const { data: cycles } = await supabase
    .from("perf_review_cycles")
    .select("id, organization_id, name, starts_on, ends_on, state, includes_peers")
    .order("ends_on", { ascending: false })
    .limit(20);
  const cycle = cycles?.find(c => c.id === selectedCycleId) ?? cycles?.find(c => c.state === "open") ?? cycles?.[0];
  const cycleActive = cycle?.state === "open";

  const { data: myReviews } = await supabase
    .from("perf_reviews")
    .select("id, cycle_id, subject_id, kind, state")
    .eq("reviewer_id", user.id);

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
  const { data: peers } = cycle?.includes_peers
    ? await supabase.rpc("perf_peer_candidates", { p_cycle: cycle.id })
    : { data: [] };
  const peerList: { user_id: string; display_name: string | null }[] = Array.isArray(peers) ? peers : [];
  const myMembership = memberships?.find(m => m.organization_id === cycle?.organization_id);
  const upwardId = cycle?.includes_peers ? myMembership?.reports_to : null;

  const names = new Map((team ?? []).map((m) => [m.user_id, m.display_name]));
  const selfReview = myReviews?.find((r) => r.cycle_id === cycle?.id && r.kind === "self");

  return (
    <main className={s.page}>
      <header className={s.hero}>
        <p className={s.eyebrow}>Desempeño y carrera</p>
        <h1>Evaluación de desempeño</h1>
        {cycle ? (
          <p className={s.lead}>
            {cycle.name} · {cycleActive ? "abierto hasta" : "cerrado el"} {new Date(cycle.ends_on).toLocaleDateString("es-MX", { day: "numeric", month: "long" })}
          </p>
        ) : (
          <p className={s.lead}>No hay un ciclo de evaluación abierto.</p>
        )}
      </header>

      {adminOrgs.length > 0 && (
        <section className={s.panel}>
          <h2>Administrar ciclos de evaluación</h2>
          <p className={s.muted}>Solo responsables autorizados de la empresa pueden abrir períodos. Cada evaluación utilizará las competencias del puesto asignado.</p>
          <CycleForm organizations={adminOrgs.map((m, index) => ({ id: m.organization_id, label: "Empresa " + (index + 1) }))} />
          {cycle && adminOrgs.some(m=>m.organization_id===cycle.organization_id) && <div className={s.actions}><CycleStatusButton cycleId={cycle.id} state={cycle.state}/></div>}
        </section>
      )}
      {(cycles?.length ?? 0) > 1 && (
        <nav className={s.rowActions} aria-label="Elegir ciclo de evaluación">
          {cycles?.map(c => <Link key={c.id} className={s.link} href={"/desempeno?ciclo=" + encodeURIComponent(c.id)}>{c.name}</Link>)}
        </nav>
      )}
      {cycle && (
        <section className={s.grid2}>
          <Card title="Mi autoevaluación">
            {selfReview?.state === "submitted" ? (
              <Link className={s.link} href={`/desempeno/brechas/${cycle.id}/${user.id}`}>
                Ver mi Skills Gap →
              </Link>
            ) : selfReview ? (
              <Link className={s.link} href={`/desempeno/evaluacion/${selfReview.id}`}>Continuar borrador →</Link>
            ) : cycleActive ? (
              <StartReviewButton cycleId={cycle.id} subjectId={user.id} kind="self" />
            ) : (
              <p className={s.muted}>No hay autoevaluación en este ciclo cerrado.</p>
            )}
          </Card>
          <Card title="Mi plan de carrera">
            <Link className={s.link} href={`/desempeno/planes/${user.id}`}>Ver objetivos y resultados clave →</Link>
          </Card>
        </section>
      )}

      {cycle && (team?.length ?? 0) > 0 && (
        <section className={s.panel}>
          <h2>Mi equipo</h2>
          <ul className={s.list}>
            {team!.map((m) => {
              const r = myReviews?.find((x) => x.cycle_id === cycle.id && x.subject_id === m.user_id && x.kind === "manager");
              return (
                <li key={m.user_id}>
                  <div>
                    <p className={s.name}>{m.display_name}</p>
                    <p className={s.muted}>{m.job_title ?? "Sin puesto"}</p>
                  </div>
                  <div className={s.rowActions}>
                    {r ? (
                      <Link className={s.link} href={`/desempeno/evaluacion/${r.id}`}>{r.state === "submitted" ? "Ver evaluación" : "Continuar"}</Link>
                    ) : cycleActive ? (
                      <StartReviewButton cycleId={cycle.id} subjectId={m.user_id} kind="manager" />
                    ) : (
                      <span className={s.muted}>Ciclo cerrado</span>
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
          <h2>Evaluaciones 360° de mi organización</h2>
          <p className={s.muted}>Los resultados de pares se muestran agregados únicamente cuando existen dos o más evaluaciones enviadas. No se comparten las evaluaciones individuales con la persona evaluada.</p>
          <ul className={s.list}>
            {peerList.map(peer => {
              const existing = myReviews?.find(r => r.cycle_id === cycle.id && r.subject_id === peer.user_id && r.kind === "peer");
              return <li key={peer.user_id}><span className={s.name}>{peer.display_name ?? "Compañero"}</span>
                {existing ? <Link className={s.link} href={"/desempeno/evaluacion/" + existing.id}>{existing.state === "submitted" ? "Ver evaluación enviada" : "Continuar evaluación"}</Link> :
                  <StartReviewButton cycleId={cycle.id} subjectId={peer.user_id} kind="peer" />}
              </li>;
            })}
            {upwardId && <li><span className={s.name}>Retroalimentación ascendente a mi líder</span>
              {myReviews?.some(r => r.cycle_id === cycle.id && r.subject_id === upwardId && r.kind === "direct_report") ?
                <Link className={s.link} href={"/desempeno/evaluacion/" + myReviews?.find(r => r.cycle_id === cycle.id && r.subject_id === upwardId && r.kind === "direct_report")?.id}>Abrir evaluación</Link> :
                <StartReviewButton cycleId={cycle.id} subjectId={upwardId} kind="direct_report" />}
            </li>}
          </ul>
        </section>
      )}
      {cycleActive && myReviews && myReviews.some((r) => r.kind !== "self" && r.kind !== "manager" && r.state === "draft") && (
        <section className={s.panel}>
          <h2>Evaluaciones 360° pendientes</h2>
          <ul className={s.list}>
            {myReviews
              .filter((r) => (r.kind === "peer" || r.kind === "direct_report") && r.state === "draft")
              .map((r) => (
                <li key={r.id}>
                  <Link className={s.link} href={`/desempeno/evaluacion/${r.id}`}>
                    {KIND_LABEL[r.kind as keyof typeof KIND_LABEL]} · {names.get(r.subject_id) ?? "Compañero"} →
                  </Link>
                </li>
              ))}
          </ul>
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
