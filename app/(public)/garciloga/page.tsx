import type { Metadata } from "next";
import { publicShowcaseRobots } from "./seo";
import Link from "next/link";
import { PRODUCT_AREAS } from "./content";
import styles from "./showcase.module.css";

export const metadata: Metadata = {
  title: "Experiencia empresarial | Garciloga",
  description: "Explora la visión de Garciloga para personas, clientes, aprendizaje y soporte mediante vistas de demostración.",
  alternates: { canonical: "/garciloga" },
  robots: publicShowcaseRobots(),
  openGraph: { title: "Garciloga · Experiencia empresarial", description: "Conoce los módulos y recorre demostraciones visuales con información ficticia.", type: "website", url: "/garciloga" }
};

export default function GarcilogaShowcase() {
  return (
    <main className={styles.main}>
      <section className={styles.hero}>
        <div className={styles.heroText}>
          <p className={styles.eyebrow}><span className={styles.dot} /> Una plataforma, múltiples experiencias</p>
          <h1>Una nueva forma de <em>hacer que tu empresa avance.</em></h1>
          <p className={styles.lede}>Garciloga reúne una visión de gestión de personas, relaciones con clientes, formación y soporte en un espacio diseñado alrededor del trabajo real.</p>
          <div className={styles.actions}>
            <Link href="/garciloga/demo" className={styles.primaryAction}>Explorar demo <span aria-hidden="true">↗</span></Link>
            <Link href="/garciloga/modulos" className={styles.secondaryAction}>Conocer los módulos <span aria-hidden="true">→</span></Link>
            <Link href="/garciloga/recorrido" className={styles.secondaryAction}>Recorrer una historia <span aria-hidden="true">→</span></Link>
          </div>
          <p className={styles.finePrint}>Vista conceptual de producto en evolución. Sin registros, cobros ni datos reales.</p>
        </div>
        <aside className={styles.heroPanel} aria-label="Vista ilustrativa del sistema">
          <div className={styles.windowBar}><span className={styles.trafficDots} aria-hidden="true">● ● ●</span><span>Vista de trabajo · ficticia</span><span>↗</span></div>
          <div className={styles.previewBody}>
            <div className={styles.previewHeading}><span>Panorama de la organización</span><span className={styles.onlinePill}>● Demostración</span></div>
            <div className={styles.previewMetrics}>
              <div><small>Personas</small><strong>42</strong><span>Equipo Atlas</span></div>
              <div><small>Cuentas</small><strong>18</strong><span>Cartera Norte</span></div>
              <div><small>Aprendizaje</small><strong>76%</strong><span>Avance ilustrativo</span></div>
            </div>
            <div className={styles.previewRows}>
              <div><i aria-hidden="true" className={styles.rowIcon}>01</i><span><strong>Recursos Humanos</strong><small>Vista de plantilla y movimientos</small></span><span aria-hidden="true">↗</span></div>
              <div><i aria-hidden="true" className={styles.rowIcon}>02</i><span><strong>CRM empresarial</strong><small>Relaciones y oportunidades</small></span><span aria-hidden="true">↗</span></div>
              <div><i aria-hidden="true" className={styles.rowIcon}>03</i><span><strong>Formación</strong><small>Rutas y seguimiento</small></span><span aria-hidden="true">↗</span></div>
            </div>
          </div>
          <div className={styles.panelCaption}>Maqueta visual · No conectada a sistemas reales</div>
        </aside>
      </section>
      <section className={styles.section} aria-labelledby="modules-title">
        <div className={styles.sectionHeading}><div><p className={styles.eyebrow}>El ecosistema</p><h2 id="modules-title">Todo en perspectiva.</h2></div><Link href="/garciloga/modulos" className={styles.textLink}>Ver detalles <span aria-hidden="true">→</span></Link></div>
        <div className={styles.moduleGrid}>
          {PRODUCT_AREAS.map((area) => (
            <article key={area.id} className={styles.moduleCard}>
              <span className={styles.cardNumber}>{area.symbol} / 04</span>
              <h3>{area.name}</h3>
              <p>{area.description}</p>
              <span className={styles.statusLine}>{area.state}</span>
              <Link className={styles.moduleLink} href={"/garciloga/modulos/"+area.id}>Conocer esta área <span aria-hidden="true">→</span></Link>
            </article>
          ))}
        </div>
      </section>
      <section className={styles.faqTeaser} aria-labelledby="faq-teaser-title"><div><p className={styles.eyebrow}>Información clara</p><h2 id="faq-teaser-title">Explora antes de decidir.</h2><p>Conoce qué está disponible, qué es una demostración ficticia y cómo se diferencian los planes de formación de los módulos empresariales en preparación.</p></div><Link href="/garciloga/preguntas" className={styles.textLink}>Preguntas frecuentes <span aria-hidden="true">→</span></Link></section>
      <section className={styles.ctaPanel}>
        <div><p className={styles.eyebrow}>Entra y descubre</p><h2>Un recorrido para imaginar lo que sigue.</h2><p>Prueba los escenarios visuales a tu ritmo. No necesitas una cuenta y nada de lo que explores alterará datos reales.</p></div>
        <Link className={styles.lightAction} href="/garciloga/recorrido">Iniciar recorrido <span aria-hidden="true">↗</span></Link>
      </section>
    </main>
  );
}
