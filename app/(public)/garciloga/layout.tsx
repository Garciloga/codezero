import type { ReactNode } from "react";
import Link from "next/link";
import styles from "./showcase.module.css";

const navigation = [
  { href: "/garciloga", label: "Visión general" },
  { href: "/garciloga/modulos", label: "Módulos" },
  { href: "/garciloga/demo", label: "Demo interactiva" },
  { href: "/garciloga/planes", label: "Planes" },
  { href: "/garciloga/contacto", label: "Contacto" }
];

export default function GarcilogaPublicLayout({ children }: { children: ReactNode }) {
  return (
    <div className={styles.scope}>
      <div className={styles.navWrap}>
        <nav aria-label="Explorar experiencia empresarial" className={styles.localNav}>
          <span className={styles.navIdentifier}><span aria-hidden="true" className={styles.mark}>✳</span> Garciloga <span className={styles.navBadge}>Vista previa</span></span>
          <div className={styles.navItems}>
            {navigation.map((item) => <Link prefetch={false} key={item.href} href={item.href}>{item.label}</Link>)}
          </div>
        </nav>
      </div>
      {children}
      <div className={styles.legalStrip}>Experiencia de exploración visual. Los tableros de demostración contienen únicamente datos ficticios y no representan funciones contratadas.</div>
    </div>
  );
}
