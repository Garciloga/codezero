import { ArrowUpRight } from "lucide-react";
import { GARCILOGA_SOCIAL_LINKS } from "../../lib/garciloga-social-links";
import styles from "./garciloga-social-links.module.css";

const monograms = { instagram: "IG", facebook: "f", tiktok: "♪", linkedin: "in" };

export default function GarcilogaSocialLinks({ compact = false }: { compact?: boolean }) {
  return (
    <nav aria-label="Redes sociales oficiales de Garciloga"
      className={compact ? styles.compact : styles.list}>
      {GARCILOGA_SOCIAL_LINKS.map(({ key, name, url }) => (
        <a className={styles.link} key={key} href={url} target="_blank"
          rel="noopener noreferrer" aria-label={`Visitar Garciloga en ${name} (abre en otra pestaña)`}>
          <span className={styles.monogram} aria-hidden="true">{monograms[key]}</span>
          <span>{name}</span>
          {!compact && <ArrowUpRight size={15} className={styles.external} aria-hidden="true" />}
        </a>
      ))}
    </nav>
  );
}
