import type { Metadata } from "next";
import Link from "next/link";
import DemoSandbox from "./sandbox";
import { PRODUCT_AREAS } from "../content";
import styles from "../showcase.module.css";

export const metadata: Metadata = {
  title: "Demo guiada | Garciloga",
  description: "Recorre tableros empresariales interactivos de ejemplo sin registro ni conexión a sistemas reales.",
  robots: { index: false, follow: false },
  alternates: { canonical: "/garciloga/demo" }
};

export default async function PublicDemo({searchParams}:{searchParams:Promise<{area?:string | string[]}>}) {
  const query = await searchParams;
  // A malformed or repeated query parameter cannot become a React component key.
  const initialArea = typeof query.area === "string" &&
    PRODUCT_AREAS.some(item => item.id === query.area) ? query.area : "personas";
  return <main className={styles.main}>
    <section className={styles.pageIntro}><p className={styles.eyebrow}>Experiencia interactiva</p><h1>Descubre cómo <em>se vería trabajar aquí.</em></h1><p>Elige un módulo, inspecciona los registros de ejemplo y avanza por el recorrido guiado. Todo ocurre en tu navegador con datos inventados.</p></section>
    <DemoSandbox key={initialArea} initialArea={initialArea} />
    <div className={styles.afterDemo}><p>Esta demo no procesa información empresarial, no crea cuentas ni simula cobros.</p><Link href="/garciloga/contacto" className={styles.textLink}>Conversar sobre Garciloga <span aria-hidden="true">→</span></Link></div>
  </main>;
}
