"use client";

import Link from "next/link";
import styles from "./showcase.module.css";

export default function ShowcaseError({reset}: {error: Error & {digest?: string}; reset: () => void}) {
  return <main className={styles.main}>
    <div className={styles.errorPanel} role="alert">
      <p className={styles.eyebrow}>La página no está disponible</p>
      <h1>No se pudo cargar esta vista.</h1>
      <p>Puedes reintentar o regresar al inicio de la experiencia. No se ha realizado ninguna operación.</p>
      <div className={styles.errorActions}>
        <button type="button" onClick={() => reset()}>Reintentar</button>
        <Link className={styles.secondaryAction} href="/garciloga">Volver al inicio</Link>
      </div>
    </div>
  </main>;
}
