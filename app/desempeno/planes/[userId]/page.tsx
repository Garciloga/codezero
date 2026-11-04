import Link from "next/link";
import { createServerSupabase } from "../../../../lib/supabase-server";
import { label } from "../../../../lib/perf/competencies";

export default async function PlanesPage({ params }: { params: Promise<{ userId: string }> }) {
  const { userId } = await params;
  const supabase = await createServerSupabase();
  const { data: plans } = await supabase
    .from("perf_development_plans")
    .select("id, objective, state, due_on, perf_plan_key_results(id, competency_key, description, start_value, target_value, current_value, unit, position)")
    .eq("subject_id", userId)
    .order("created_at", { ascending: false });

  return (
    <main className="mx-auto max-w-4xl space-y-6 p-6">
      <header className="flex items-center justify-between">
        <h1 className="text-2xl font-semibold text-slate-900">Plan de desarrollo</h1>
        <Link href={`/desempeno/planes/${userId}/nuevo`} className="rounded-lg bg-indigo-600 px-4 py-2 text-sm font-medium text-white">Nuevo objetivo</Link>
      </header>
      {(plans ?? []).length === 0 && <p className="text-slate-500">Todavía no hay objetivos.</p>}
      {plans?.map((p) => (
        <article key={p.id} className="rounded-xl border border-slate-200 bg-white p-5">
          <div className="mb-4 flex items-start justify-between gap-4">
            <h2 className="font-medium text-slate-900">{p.objective}</h2>
            <span className="shrink-0 rounded-full bg-slate-100 px-2 py-0.5 text-xs text-slate-600">{p.state}{p.due_on ? ` · ${p.due_on}` : ""}</span>
          </div>
          <ul className="space-y-3">
            {[...p.perf_plan_key_results].sort((a, b) => a.position - b.position).map((k) => {
              const span = Number(k.target_value) - Number(k.start_value);
              const pct = span === 0 ? 100 : Math.max(0, Math.min(100, ((Number(k.current_value) - Number(k.start_value)) / span) * 100));
              return (
                <li key={k.id}>
                  <div className="flex justify-between text-sm">
                    <span className="text-slate-700">{k.description}{k.competency_key && <span className="ml-2 text-xs text-indigo-600">{label(k.competency_key)}</span>}</span>
                    <span className="tabular-nums text-slate-500">{Number(k.current_value)}/{Number(k.target_value)} {k.unit}</span>
                  </div>
                  <div className="mt-1 h-2 rounded-full bg-slate-100"><div className="h-full rounded-full bg-indigo-600" style={{ width: `${pct}%` }} /></div>
                </li>
              );
            })}
          </ul>
        </article>
      ))}
    </main>
  );
}
