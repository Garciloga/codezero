import type { Metadata } from "next";
import { publicShowcaseRobots } from "../seo";
import Link from "next/link";
import { getPublicPlans } from "../../../../lib/public-plans-server";
import { planLimit, planPrice } from "../../../../lib/public-plans";
import styles from "../showcase.module.css";

export const metadata: Metadata = {
  title: "Planes y opciones | Garciloga",
  description: "Consulta la comparación de los planes publicados de aprendizaje de Garciloga y sus límites mensuales.",
  alternates: { canonical: "/garciloga/planes" },
  robots: publicShowcaseRobots(),
  openGraph: { title: "Planes y opciones · Garciloga", description: "Compara límites de los planes de aprendizaje publicados.", url: "/garciloga/planes", type: "website" }
};

const planNames = { free:"Free", starter:"Starter", pro:"Pro" } as const;

// Render "Sin límite mensual de ejercicios" instead of the misleading
// "Sin límite mensual ejercicios / mes" for approved unlimited plan limits.
function monthlyLimitLabel(limit: number, unit: "ejercicios" | "exámenes" | "entregas") {
  return limit === -1 ? "Sin límite mensual de " + unit : planLimit(limit) + " " + unit + " / mes";
}

export default async function ShowcasePlans() {
  const plans = await getPublicPlans();
  return <main className={styles.main}>
    <section className={styles.pageIntro}><p className={styles.eyebrow}>Planes</p><h1>Transparencia para <em>elegir tu siguiente paso.</em></h1><p>Estos importes y límites corresponden al catálogo de <strong>aprendizaje publicado</strong>. Los módulos empresariales en preparación no cuentan aquí con un precio confirmado.</p></section>
    {plans ? <div className={styles.plansWrap}>
      <div className={styles.plansGrid}>{plans.map(plan=><article key={plan.name} className={styles.planCard}><p className={styles.eyebrow}>Formación · {planNames[plan.name]}</p><h2>{planNames[plan.name]}</h2><p className={styles.planPrice}>{planPrice(plan.price_monthly_cents, "es-MX")}<span>MXN / mes</span></p><ul><li>{monthlyLimitLabel(plan.exercise_limit, "ejercicios")}</li><li>{monthlyLimitLabel(plan.exam_limit, "exámenes")}</li><li>{monthlyLimitLabel(plan.project_limit, "entregas")}</li></ul><Link href="/pricing" className={styles.textLink}>Revisar condiciones <span aria-hidden="true">↗</span></Link></article>)}</div>
      <div className={styles.tableScroll} tabIndex={0} role="region" aria-label="Comparación detallada de límites por plan">
        <table className={styles.planTable}><caption>Límites mensuales de planes de aprendizaje publicados</caption><thead><tr><th scope="col">Función</th>{plans.map(plan=><th scope="col" key={plan.name}>{planNames[plan.name]}</th>)}</tr></thead><tbody>{([
          { label:"Ejercicios",key:"exercise_limit" },
          { label:"Exámenes",key:"exam_limit" },
          { label:"Entregas de proyecto",key:"project_limit" }
        ] as const).map(row=><tr key={row.key}><th scope="row">{row.label}</th>{plans.map(plan=><td key={plan.name}>{planLimit(plan[row.key])}</td>)}</tr>)}</tbody></table>
      </div>
    </div> : <div role="status" className={styles.notePanel}><strong>Los planes no están disponibles temporalmente.</strong><p>No mostraremos precios almacenados ni estimados. Consulta la página oficial para reintentar.</p><Link href="/pricing" className={styles.textLink}>Abrir catálogo de precios →</Link></div>}
    <div className={styles.notePanel}><strong>¿Buscas una solución para tu empresa?</strong><p>Solicita información sobre los módulos empresariales y su disponibilidad. Los precios y alcances comerciales deberán confirmarse antes de contratar.</p><Link href="/garciloga/contacto" className={styles.textLink}>Solicitar información <span aria-hidden="true">→</span></Link></div>
  </main>;
}
