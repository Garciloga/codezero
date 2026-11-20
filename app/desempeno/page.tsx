import { localeContext } from "../../lib/localization/server";
import { performanceText } from "../../lib/perf/i18n";
import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { cookies } from "next/headers";
import { createServerSupabase } from "../../lib/supabase-server";
import { KIND_LABEL } from "../../lib/perf/competencies";
import { performanceReviewsEnabled } from "../../lib/perf/feature";
import { CycleForm } from "./cycle-form";
import { CycleStatusButton } from "./cycle-status-button";
import { StartReviewButton } from "./start-review-button";
import s from "./desempeno.module.css";

export default async function DesempenoPage({ searchParams }: { searchParams: Promise<{ ciclo?: string; empresa?: string }> }) {
  if (!performanceReviewsEnabled()) notFound();
  const {locale}=await localeContext();
  const t=(text:string)=>performanceText(locale,text);
  const { ciclo: selectedCycleId, empresa: requestedOrg } = await searchParams;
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
  // GARCILOGA_ADAPTIVE_NAV only: informational 360° coverage (≥12 evaluated) per admin org, read with RLS.
  const peerCoverage = process.env.GARCILOGA_ADAPTIVE_NAV === "1" ? Object.fromEntries(await Promise.all(adminOrgs.map(async m => {
    const { count, error } = await supabase.from("organization_memberships").select("user_id", { count: "exact", head: true })
      .eq("organization_id", m.organization_id).eq("active", true);
    return [m.organization_id, error ? null : count ?? 0] as const;
  }))) : undefined;
  const { data: cycles } = await supabase
    .from("perf_review_cycles")
    .select("id, organization_id, name, starts_on, ends_on, state, includes_peers")
    .eq("organization_id", organizationId)
    .order("ends_on", { ascending: false })
    .limit(20);
  const cycle = cycles?.find(c => c.id === selectedCycleId) ?? cycles?.find(c => c.state === "open") ?? cycles?.[0];
  const cycleActive = cycle?.state === "open";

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
          {cycles?.map(c => <Link key={c.id} className={s.link} href={"/desempeno?empresa=" + encodeURIComponent(organizationId) + "&ciclo=" + encodeURIComponent(c.id)}>{c.name}</Link>)}
        </nav>
      )}
      {cycle && (
        <section className={s.grid2}>
          <Card title={t("Mi autoevaluación")}>
            {selfReview?.state === "submitted" ? (
              <Link className={s.link} href={`/desempeno/brechas/${cycle.id}/${user.id}`}>
                Ver mi Skills Gap →
              </Link>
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

      {cycle && (team?.length ?? 0) > 0 && (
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
          <p className={s.muted}>{t("Los resultados de pares se muestran agregados únicamente cuando existen dos o más evaluaciones enviadas. No se comparten las evaluaciones individuales con la persona evaluada.")}</p>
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
        <section className={s.panel}>
          <h2>{t("Administrar ciclos de evaluación")}</h2>
          <p className={s.muted}>{t("Solo responsables autorizados de la empresa pueden abrir períodos. Cada evaluación utilizará las competencias del puesto asignado.")}</p>
          <CycleForm peerCoverage={peerCoverage} organizations={adminOrgs.map(m => ({ id: m.organization_id, label: orgLabel(m.organization_id) }))} />
          {cycle && adminOrgs.some(m=>m.organization_id===cycle.organization_id) && <div className={s.actions}><CycleStatusButton cycleId={cycle.id} state={cycle.state}/></div>}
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
