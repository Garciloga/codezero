import type { Metadata } from "next";
import { publicShowcaseRobots } from "../seo";
import Link from "next/link";
import { PRODUCT_AREAS } from "../content";
import styles from "../showcase.module.css";

export const metadata: Metadata = {
  title: "Módulos empresariales | Garciloga",
  description: "Conoce la visión de módulos de Recursos Humanos, CRM, formación y soporte de Garciloga.",
  alternates: { canonical: "/garciloga/modulos" },
  robots: publicShowcaseRobots(),
  openGraph: { title: "Módulos empresariales · Garciloga", description: "Explora personas, CRM, formación y soporte en el ecosistema Garciloga.", url: "/garciloga/modulos", type: "website" }
};

export default function ModulesShowcase() {
  return <main className={styles.main}>
    <section className={styles.pageIntro}><p className={styles.eyebrow}>El ecosistema</p><h1>Cuatro áreas para explorar.<br/><em>Una visión de trabajo compartido.</em></h1><p>Esta presentación diferencia las funciones ya existentes de las visiones que siguen en desarrollo. Las pantallas de demo son ilustrativas.</p></section>
    <div className={styles.featureStack}>
      {PRODUCT_AREAS.map((area, index) => <article key={area.id} className={styles.featureRow} id={area.id}>
        <div className={styles.featureLead}><span className={styles.cardNumber}>0{index + 1} / ÁREA</span><h2>{area.name}</h2><p>{area.description}</p><span className={styles.statusLine}>{area.state}</span></div>
        <div className={styles.featureAside}><p className={styles.eyebrow}>{area.eyebrow}</p><ul>{area.examples.map(example=><li key={example}><span aria-hidden="true">↗</span>{example}</li>)}</ul><div className={styles.featureLinks}><Link href={"/garciloga/modulos/" + area.id} className={styles.textLink}>Conocer el módulo <span aria-hidden="true">↗</span></Link><Link href={"/garciloga/demo?area=" + area.id} className={styles.textLink}>Ver ejemplo ficticio <span aria-hidden="true">→</span></Link></div></div>
      </article>)}
    </div>
    <div className={styles.notePanel}><strong>Alcance de esta vista</strong><p>El catálogo es una exploración del ecosistema en construcción. No implica que cada funcionalidad esté habilitada, integrada o lista para contratación.</p></div>
  </main>;
}
