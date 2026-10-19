import Link from "next/link";
import styles from "./showcase.module.css";

export default function ShowcaseNotFound() {
  return <main className={styles.main}><div className={styles.errorPanel}>
    <p className={styles.eyebrow}>Página no encontrada</p>
    <h1>Esta vista no existe.</h1>
    <p>El enlace puede haber cambiado. Consulta los módulos disponibles o regresa a la experiencia principal.</p>
    <div className={styles.errorActions}>
      <Link className={styles.primaryAction} href="/garciloga/modulos">Ver módulos</Link>
      <Link className={styles.secondaryAction} href="/garciloga">Ir al inicio</Link>
    </div>
  </div></main>;
}
