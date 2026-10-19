import type { Metadata } from "next";
import { publicShowcaseRobots } from "../../seo";
import Link from "next/link";
import { notFound } from "next/navigation";
import { PRODUCT_AREAS } from "../../content";
import styles from "../../showcase.module.css";

type PageProps = { params: Promise<{ id: string }> };

// Restrict module pages to the four catalog entries; unknown IDs must return HTTP 404.
export const dynamicParams = false;

export function generateStaticParams() {
  return PRODUCT_AREAS.map(area => ({ id: area.id }));
}

function getArea(id: string) {
  return PRODUCT_AREAS.find(area => area.id === id);
}

export async function generateMetadata({params}: PageProps): Promise<Metadata> {
  const { id } = await params;
  const area = getArea(id);
  if (!area) return { title: "Módulo no encontrado | Garciloga", robots: { index: false, follow: false } };
  return {
    title: area.name + " | Garciloga",
    description: area.description,
    alternates: { canonical: "/garciloga/modulos/" + id },
    robots: publicShowcaseRobots(),
    openGraph: { title: area.name + " · Garciloga", description: area.description, url: "/garciloga/modulos/" + id, type: "website" }
  };
}

export default async function ModuleDetailPage({params}: PageProps) {
  const { id } = await params;
  const area = getArea(id);
  if (!area) notFound();
  return <main className={styles.main}>
    <section className={styles.detailHero}>
      <p className={styles.eyebrow}>Módulo {area.symbol} · {area.eyebrow}</p>
      <h1>{area.name}</h1>
      <p>{area.description}</p>
      <span className={styles.statusLine}>{area.state}</span>
    </section>
    <div className={styles.detailGrid}>
      <article className={styles.detailCard}>
        <h2>Qué encontrarás en esta visión</h2>
        <ul>{area.examples.map(example=><li key={example}>{example}</li>)}</ul>
      </article>
      <article className={styles.detailCard}>
        <h2>Explora un escenario</h2>
        <p>Conoce una vista ficticia del módulo y practica una decisión laboral. No se accede a expedientes, clientes ni tickets reales.</p>
        <div className={styles.featureLinks}><Link className={styles.primaryAction} href={"/garciloga/demo?area="+area.id}>Abrir demo <span aria-hidden="true">↗</span></Link><Link className={styles.textLink} href={"/garciloga/recorrido?etapa="+({personas:"equipo",relaciones:"cliente",formacion:"habilidades",soporte:"solucion"} as const)[area.id]}>Ver etapa del recorrido <span aria-hidden="true">→</span></Link></div>
      </article>
    </div>
    <div className={styles.notePanel}>
      <strong>Estado de disponibilidad</strong>
      <p>{area.state === "Experiencia existente" ? "Garciloga ya cuenta con experiencias de aprendizaje; esta ficha pública no garantiza un conjunto específico de permisos o funcionalidades." : "Este módulo se presenta como concepto en desarrollo. La vista de demostración no garantiza disponibilidad comercial."}</p>
      <Link href="/garciloga/modulos" className={styles.textLink}>← Volver a todos los módulos</Link>
    </div>
  </main>;
}
