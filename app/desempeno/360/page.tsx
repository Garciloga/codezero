import Link from "next/link";
import { cookies } from "next/headers";
import { notFound, redirect } from "next/navigation";
import { performanceReviewsEnabled } from "../../../lib/perf/feature";
import { createServerSupabase } from "../../../lib/supabase-server";
import { REVIEW_360_MIN_EVALUATED } from "../../../lib/commercial-360-cycle-proposal.mjs";
import { Group360Manager } from "./group-360-manager";
import { ExternalInvites } from "./external-invites";
import s from "../desempeno.module.css";

const PACKAGE_LABEL: Record<string, string> = { team: "Team 12", business: "Business 21", corporate: "Corporate 45", enterprise: "Enterprise 100" };
const SOURCE_LABEL: Record<string, string> = {
  growth_included: "Incluido en tu plan", complete_included: "Incluido en tu plan",
  purchase_self_service: "Paquete contratado", purchase_managed: "Paquete administrado",
};

export default async function Group360Page({ searchParams }: { searchParams: Promise<{ empresa?: string; ciclo?: string; persona?: string }> }) {
  if (!performanceReviewsEnabled()) notFound();
  const { empresa, ciclo, persona } = await searchParams;
  const supabase = await createServerSupabase();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) redirect("/login");
  const { data: memberships } = await supabase.from("organization_memberships")
    .select("organization_id,role").eq("user_id", user.id).eq("active", true).in("role", ["owner", "admin"]);
  const access = await Promise.all((memberships ?? []).map(m =>
    supabase.rpc("has_module_access", { p_org: m.organization_id, p_entitlement: "performance_reviews" })));
  const adminOrgs = (memberships ?? []).filter((_, i) => access[i]?.data === true).map(m => m.organization_id);
  if (!adminOrgs.length) notFound();
  const cookieOrg = (await cookies()).get("codezero_organization")?.value;
  const org = adminOrgs.find(id => id === empresa) ?? adminOrgs.find(id => id === cookieOrg) ?? adminOrgs[0];

  const [{ data: cycles }, { data: credits }, { data: candidates }] = await Promise.all([
    supabase.from("perf_review_cycles").select("id,name,starts_on,ends_on,state")
      .eq("organization_id", org).eq("review_mode", "360").order("starts_on", { ascending: false }).limit(20),
    supabase.from("perf_360_cycle_credits").select("id,source,package_key,capacity,period_year,status,consumed_by_cycle")
      .eq("organization_id", org).neq("status", "void").order("period_year", { ascending: false }),
    supabase.rpc("perf_360_roster_candidates", { p_org: org }),
  ]);
  const selected = cycles?.find(c => c.id === ciclo) ?? cycles?.find(c => c.state === "draft") ?? cycles?.[0] ?? null;
  const { data: roster } = selected
    ? await supabase.from("perf_360_cycle_roster").select("subject_id").eq("cycle_id", selected.id)
    : { data: [] as { subject_id: string }[] };
  const { data: report } = selected?.state === "closed"
    ? await supabase.rpc("perf_360_group_report", { p_cycle: selected.id })
    : { data: null };
  const reportRows = (Array.isArray(report) ? report : []) as { competency_key: string; evaluated: number; avg_current: number | string; avg_required: number | string; avg_gap: number | string }[];
  const active = selected && selected.state !== "draft" ? selected : null;
  const { data: invites } = active
    ? await supabase.rpc("perf_external_invitations_list", { p_cycle: active.id })
    : { data: null };
  const rosterIds = new Set((roster ?? []).map(r => r.subject_id));
  const extSubject = active?.state === "closed" && persona && rosterIds.has(persona) ? persona : null;
  const { data: extSummary } = extSubject
    ? await supabase.rpc("perf_external_summary", { p_cycle: active!.id, p_subject: extSubject })
    : { data: null };
  const ext = extSummary as { visible: boolean; responseCount?: number; averages?: Record<string, number> } | null;
  const people = (Array.isArray(candidates) ? candidates : []) as { user_id: string; display_name: string }[];
  const available = (credits ?? []).filter(c => c.status === "available");

  return <main className={s.page}>
    <header className={s.hero}>
      <p className={s.eyebrow}>Desempeño y carrera</p>
      <header className="gx-heading"><h1>Ciclos 360° de equipo</h1></header>
      <p className={s.lead}>El 360° se abre por ciclo completo de equipo, nunca por persona. Cada ciclo necesita al menos {REVIEW_360_MIN_EVALUATED} personas evaluadas con licencia activa y usa un paquete disponible (Team 12, Business 21, Corporate 45 o Enterprise 100).</p>
      <p><Link className={s.link} href={`/desempeno?empresa=${encodeURIComponent(org)}`}>Volver a Evaluación de desempeño</Link></p>
    </header>

    <section className={s.panel} aria-labelledby="credits-h">
      <h2 id="credits-h">Ciclos 360° disponibles</h2>
      {(credits ?? []).length === 0
        ? <p className={s.empty}>Tu empresa no tiene ciclos 360° disponibles. Los planes que los incluyen o los paquetes contratados aparecen aquí cuando están activos.</p>
        : <ul className={s.list}>{(credits ?? []).map(c => <li key={c.id}>
            <span className={s.name}>{PACKAGE_LABEL[c.package_key] ?? c.package_key}</span>{" "}
            <span className={s.muted}>· hasta {c.capacity} personas · {SOURCE_LABEL[c.source] ?? c.source} · {c.period_year} · {c.status === "available" ? "Disponible" : "Usado"}</span>
          </li>)}</ul>}
    </section>

    {selected?.state === "closed" && <section className={s.panel} aria-labelledby="report-h">
      <h2 id="report-h">Informe de grupo · {selected.name}</h2>
      <p className={s.muted}>Promedios del grupo por competencia. Solo aparecen competencias con 5 o más personas evaluadas y nunca respuestas individuales.</p>
      {reportRows.length === 0
        ? <p className={s.empty}>No hay suficientes personas evaluadas para mostrar un informe de grupo sin identificar respuestas.</p>
        : <ul className={s.list}>{reportRows.map(r => <li key={r.competency_key}>
            <span className={s.name}>{r.competency_key}</span>{" "}
            <span className={s.muted}>· {r.evaluated} personas · actual {Number(r.avg_current).toFixed(2)} · requerido {Number(r.avg_required).toFixed(2)} · brecha {Number(r.avg_gap).toFixed(2)}</span>
          </li>)}</ul>}
    </section>}

    {active && <ExternalInvites cycleId={active.id} open={active.state === "open"}
      people={people.filter(p => rosterIds.has(p.user_id)).map(p => ({ id: p.user_id, name: p.display_name }))}
      invites={((Array.isArray(invites) ? invites : []) as { id: string; subject_id: string; guest_email_masked: string; guest_type: string; status: string; expires_at: string; expired: boolean }[])
        .map(i => ({ id: i.id, subjectId: i.subject_id, email: i.guest_email_masked, type: i.guest_type, status: i.status, expiresAt: i.expires_at, expired: i.expired }))} />}

    {active?.state === "closed" && <section className={s.panel} aria-labelledby="ext-sum-h">
      <h2 id="ext-sum-h">Resumen externo por persona</h2>
      <ul className={s.list}>{people.filter(p => rosterIds.has(p.user_id)).map(p => <li key={p.user_id}>
        <Link className={s.link} href={`/desempeno/360?empresa=${encodeURIComponent(org)}&ciclo=${encodeURIComponent(active.id)}&persona=${encodeURIComponent(p.user_id)}`}>{p.display_name}</Link>
        {p.user_id === extSubject && ext && <span className={s.muted}> · {ext.visible && ext.averages
          ? `${ext.responseCount} respuestas · comunicación ${ext.averages.communication} · colaboración ${ext.averages.collaboration} · entrega ${ext.averages.delivery} · profesionalismo ${ext.averages.professionalism}`
          : "Menos de 3 respuestas externas: no se muestra para proteger la confidencialidad."}</span>}
      </li>)}</ul>
    </section>}

    <Group360Manager
      organizationId={org}
      minimum={REVIEW_360_MIN_EVALUATED}
      cycles={(cycles ?? []).map(c => ({ id: c.id, name: c.name, startsOn: c.starts_on, endsOn: c.ends_on, state: c.state }))}
      selectedCycleId={selected?.id ?? null}
      people={people.map(p => ({ id: p.user_id, name: p.display_name }))}
      initialRoster={(roster ?? []).map(r => r.subject_id)}
      credits={available.map(c => ({ id: c.id, label: `${PACKAGE_LABEL[c.package_key] ?? c.package_key} · ${c.period_year}`, capacity: c.capacity, year: c.period_year }))}
    />
  </main>;
}
