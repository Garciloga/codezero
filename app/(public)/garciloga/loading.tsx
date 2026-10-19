import styles from "./showcase.module.css";

export default function ShowcaseLoading() {
  return <main className={styles.main}>
    <div role="status" aria-live="polite" className={styles.loadingPanel}>
      <p>Preparando la experiencia de Garciloga…</p>
      <p className={styles.finePrint}>Cargando la página. No se modifican datos.</p>
    </div>
  </main>;
}
