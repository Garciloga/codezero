import type { Metadata } from "next";
import Link from "next/link";
import { publicShowcaseRobots } from "../seo";
import { STORY_STEPS, initialStoryIndex } from "./content";
import Storyboard from "./story";
import styles from "../showcase.module.css";

export const metadata: Metadata = {
  title: "Recorrido empresarial interactivo | Garciloga",
  description: "Sigue un escenario ficticio por cuatro áreas de Garciloga: plantilla, CRM, aprendizaje y soporte.",
  alternates: { canonical: "/garciloga/recorrido" },
  robots: publicShowcaseRobots(),
  openGraph: {
    title: "Recorrido empresarial · Garciloga",
    description: "Explora un proceso ilustrativo de cuatro áreas. Sin datos reales ni operaciones.",
    url: "/garciloga/recorrido",
    type: "website"
  }
};

export default async function JourneyPage({ searchParams }: { searchParams: Promise<{ etapa?: string | string[] }> }) {
  const query = await searchParams;
  const etapa = typeof query.etapa === "string" ? query.etapa : undefined;
  const initialIndex = initialStoryIndex(etapa);
  const initialStepId = STORY_STEPS[initialIndex].id;
  return <main className={styles.main}>
    <section className={styles.pageIntro}>
      <p className={styles.eyebrow}>Historia interactiva · Escenario ficticio</p>
      <h1>Cuatro áreas. <em>Una historia de trabajo.</em></h1>
      <p>Explora cómo podrían presentarse distintos momentos de una operación empresarial. Este recorrido es una maqueta autónoma: no demuestra conexiones operativas entre módulos.</p>
    </section>
    <Storyboard key={initialStepId} initialIndex={initialIndex} />
    <section className={styles.notePanel}>
      <strong>¿Quieres explorar cada área por separado?</strong>
      <p>Accede a las vistas ilustrativas de plantilla, CRM, aprendizaje y soporte. No necesitas una cuenta para recorrerlas.</p>
      <div className={styles.featureLinks}>
        <Link className={styles.textLink} href="/garciloga/demo">Abrir demostración por módulo →</Link>
        <Link className={styles.textLink} href="/garciloga/modulos">Conocer los módulos →</Link>
      </div>
    </section>
  </main>;
}
