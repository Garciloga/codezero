import type { Metadata } from "next";
import Link from "next/link";
import DemoSandbox from "./sandbox";
import styles from "../showcase.module.css";

export const metadata: Metadata = {
  title: "Demo guiada | Garciloga",
  description: "Recorre tableros empresariales interactivos de ejemplo sin registro ni conexión a sistemas reales.",
  robots: { index: false, follow: false },
  alternates: { canonical: "/garciloga/demo" }
};

export default async function PublicDemo({searchParams}:{searchParams:Promise<{area?:string}>}) {
  const query = await searchParams;
  return <main className={styles.main}>
    <section className={styles.pageIntro}><p className={styles.eyebrow}>Experiencia interactiva</p><h1>Descubre cómo <em>se vería trabajar aquí.</em></h1><p>Elige un módulo, inspecciona los registros de ejemplo y avanza por el recorrido guiado. Todo ocurre en tu navegador con datos inventados.</p></section>
    <DemoSandbox key={query.area ?? "personas"} initialArea={query.area} />
    <div className={styles.afterDemo}><p>Esta demo no procesa información empresarial, no crea cuentas ni simula cobros.</p><Link href="/garciloga/contacto" className={styles.textLink}>Conversar sobre Garciloga <span aria-hidden="true">→</span></Link></div>
  </main>;
}
