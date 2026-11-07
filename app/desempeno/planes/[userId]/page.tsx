import { localeContext } from "../../../../lib/localization/server";
import { performanceText } from "../../../../lib/perf/i18n";
import Link from "next/link";
import { createServerSupabase } from "../../../../lib/supabase-server";
import { label } from "../../../../lib/perf/competencies";
import s from "../../desempeno.module.css";

export default async function PlanesPage({ params }: { params: Promise<{ userId: string }> }) {
  const { userId } = await params;
  const {locale}=await localeContext();
  const t=(value:string)=>performanceText(locale,value);
  const supabase = await createServerSupabase();
  const { data: plans } = await supabase
    .from("perf_development_plans")
    .select("id, objective, state, due_on, perf_plan_key_results(id, competency_key, description, start_value, target_value, current_value, unit, position)")
    .eq("subject_id", userId)
    .order("created_at", { ascending: false });

  return (
    <main className={s.page}>
      <header className={s.hero}>
        <p className={s.eyebrow}>{t("Desempeño y carrera")}</p>
        <header className="gx-heading"><h1>{t("Plan de desarrollo")}</h1></header>
        <Link href={`/desempeno/planes/${userId}/nuevo`} className={s.btn}>{t("Nuevo objetivo")}</Link>
      </header>
      {(plans ?? []).length === 0 && <div className={s.empty}>{t("Todavía no hay objetivos.")}</div>}
      {plans?.map((p) => (
        <article key={p.id} className={s.panel}>
          <div className={s.planHead}>
            <h2>{p.objective}</h2>
            <span className={s.tag}>{t(p.state)}{p.due_on ? ` · ${p.due_on}` : ""}</span>
          </div>
          <ul className={s.krs}>
            {[...p.perf_plan_key_results].sort((a, b) => a.position - b.position).map((k) => {
              const span = Number(k.target_value) - Number(k.start_value);
              const pct = span === 0 ? 100 : Math.max(0, Math.min(100, ((Number(k.current_value) - Number(k.start_value)) / span) * 100));
              return (
                <li key={k.id}>
                  <div className={s.barHead}>
                    <span>{k.description}{k.competency_key && <span className={s.compChip}>{label(k.competency_key)}</span>}</span>
                    <span className={s.num}>{Number(k.current_value)}/{Number(k.target_value)} {k.unit}</span>
                  </div>
                  <div className={s.track}><div className={s.fill} style={{ width: `${pct}%` }} /></div>
                </li>
              );
            })}
          </ul>
        </article>
      ))}
    </main>
  );
}
