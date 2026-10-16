import type { ReactNode } from "react";
import LocalShowcaseNav from "./local-nav";
import styles from "./showcase.module.css";

export default function GarcilogaPublicLayout({ children }: { children: ReactNode }) {
  return (
    <div className={styles.scope}>
      <div className={styles.navWrap}>
        <nav aria-label="Explorar experiencia empresarial" className={styles.localNav}>
          <span className={styles.navIdentifier}><span aria-hidden="true" className={styles.mark}>✳</span> Garciloga <span className={styles.navBadge}>Vista previa</span></span>
          <LocalShowcaseNav />
        </nav>
      </div>
      {children}
      <div className={styles.legalStrip}>Experiencia de exploración visual. Los tableros de demostración contienen únicamente datos ficticios y no representan funciones contratadas.</div>
    </div>
  );
}
