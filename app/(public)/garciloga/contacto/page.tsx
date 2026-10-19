import type { Metadata } from "next";
import { publicShowcaseRobots } from "../seo";
import Link from "next/link";
import styles from "../showcase.module.css";

export const metadata: Metadata = {
  title: "Contacto empresarial | Garciloga",
  description: "Conversa sobre la plataforma Garciloga, sus demostraciones y su visión empresarial.",
  alternates: { canonical: "/garciloga/contacto" },
  robots: publicShowcaseRobots(),
  openGraph: { title: "Contacto empresarial · Garciloga", description: "Solicita información sobre la visión empresarial de Garciloga.", url: "/garciloga/contacto", type: "website" }
};

export default function GarcilogaContact() {
  return <main className={styles.main}>
    <section className={styles.pageIntro}><p className={styles.eyebrow}>Hablemos</p><h1>Tu próximo paso <em>empieza con una conversación.</em></h1><p>¿Quieres conocer la visión empresarial o consultar qué funcionalidades están disponibles? Escríbenos para recibir información sin compromiso.</p></section>
    <div className={styles.contactGrid}>
      <article className={styles.contactCard}><p className={styles.eyebrow}>Contacto</p><h2>Cuéntanos qué necesitas.</h2><p>Este acceso abre tu aplicación de correo. No almacenamos datos mediante un formulario en esta demostración.</p><a className={styles.primaryAction} href="mailto:codescerooficial@gmail.com?subject=Garciloga%20-%20Consulta%20empresarial">Escribir un correo <span aria-hidden="true">↗</span></a><p className={styles.finePrint}>codescerooficial@gmail.com</p></article>
      <aside className={styles.contactCard}><p className={styles.eyebrow}>Información pública</p><h2>Garciloga</h2><p>Operación en Ciudad de México, México. Para información sobre privacidad, condiciones y contacto general, consulta las páginas públicas existentes.</p><div className={styles.contactLinks}><Link href="/contact">Datos de contacto</Link><Link href="/privacy">Aviso de privacidad</Link><Link href="/terms">Términos y condiciones</Link></div></aside>
    </div>
  </main>;
}
