import Link from "next/link";
import { redirect } from "next/navigation";
import { createServerSupabase } from "../../lib/supabase-server";
import { KIND_LABEL } from "../../lib/perf/competencies";
import { StartReviewButton } from "./start-review-button";

export default async function DesempenoPage() {
  const supabase = await createServerSupabase();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) redirect("/login");

  const { data: cycles } = await supabase
    .from("perf_review_cycles")
    .select("id, organization_id, name, starts_on, ends_on, state, includes_peers")
    .eq("state", "open")
    .order("ends_on");
  const cycle = cycles?.[0];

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

  const names = new Map((team ?? []).map((m) => [m.user_id, m.display_name]));
  const selfReview = myReviews?.find((r) => r.cycle_id === cycle?.id && r.kind === "self");

  return (
    <main className="mx-auto max-w-5xl space-y-8 p-6">
      <header>
        <h1 className="text-2xl font-semibold text-slate-900">Evaluación de desempeño</h1>
        {cycle ? (
          <p className="text-sm text-slate-500">
            {cycle.name} · cierra el {new Date(cycle.ends_on).toLocaleDateString("es-MX", { day: "numeric", month: "long" })}
          </p>
        ) : (
          <p className="text-sm text-slate-500">No hay un ciclo de evaluación abierto.</p>
        )}
      </header>

      {cycle && (
        <section className="grid gap-4 sm:grid-cols-2">
          <Card title="Mi autoevaluación">
            {selfReview?.state === "submitted" ? (
              <Link className="text-sm font-medium text-indigo-600" href={`/desempeno/brechas/${cycle.id}/${user.id}`}>
                Ver mi Skills Gap →
              </Link>
            ) : selfReview ? (
              <Link className="text-sm font-medium text-indigo-600" href={`/desempeno/evaluacion/${selfReview.id}`}>Continuar borrador →</Link>
            ) : (
              <StartReviewButton cycleId={cycle.id} subjectId={user.id} kind="self" />
            )}
          </Card>
          <Card title="Mi plan de carrera">
            <Link className="text-sm font-medium text-indigo-600" href={`/desempeno/planes/${user.id}`}>Ver objetivos y resultados clave →</Link>
          </Card>
        </section>
      )}

      {cycle && (team?.length ?? 0) > 0 && (
        <section>
          <h2 className="mb-3 font-medium text-slate-900">Mi equipo</h2>
          <ul className="divide-y divide-slate-100 rounded-xl border border-slate-200 bg-white">
            {team!.map((m) => {
              const r = myReviews?.find((x) => x.cycle_id === cycle.id && x.subject_id === m.user_id && x.kind === "manager");
              return (
                <li key={m.user_id} className="flex items-center justify-between gap-4 p-4">
                  <div>
                    <p className="font-medium text-slate-800">{m.display_name}</p>
                    <p className="text-xs text-slate-500">{m.job_title ?? "Sin puesto"}</p>
                  </div>
                  <div className="flex items-center gap-4 text-sm">
                    {r ? (
                      <Link className="text-indigo-600" href={`/desempeno/evaluacion/${r.id}`}>{r.state === "submitted" ? "Ver evaluación" : "Continuar"}</Link>
                    ) : (
                      <StartReviewButton cycleId={cycle.id} subjectId={m.user_id} kind="manager" />
                    )}
                    <Link className="text-slate-600 hover:text-slate-900" href={`/desempeno/brechas/${cycle.id}/${m.user_id}`}>Skills Gap</Link>
                  </div>
                </li>
              );
            })}
          </ul>
        </section>
      )}

      {myReviews && myReviews.some((r) => r.kind !== "self" && r.kind !== "manager" && r.state === "draft") && (
        <section>
          <h2 className="mb-3 font-medium text-slate-900">Evaluaciones 360° pendientes</h2>
          <ul className="space-y-2">
            {myReviews
              .filter((r) => (r.kind === "peer" || r.kind === "direct_report") && r.state === "draft")
              .map((r) => (
                <li key={r.id}>
                  <Link className="text-sm text-indigo-600" href={`/desempeno/evaluacion/${r.id}`}>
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
    <div className="rounded-xl border border-slate-200 bg-white p-5">
      <h2 className="mb-2 font-medium text-slate-900">{title}</h2>
      {children}
    </div>
  );
}
