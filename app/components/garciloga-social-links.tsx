import { ArrowUpRight, Facebook, Instagram, Linkedin, Music2 } from "lucide-react";
import { GARCILOGA_SOCIAL_LINKS } from "../../lib/garciloga-social-links";
import styles from "./garciloga-social-links.module.css";

const icons = { instagram: Instagram, facebook: Facebook, tiktok: Music2, linkedin: Linkedin };

export default function GarcilogaSocialLinks({ compact = false }: { compact?: boolean }) {
  return (
    <nav aria-label="Redes sociales oficiales de Garciloga"
      className={compact ? styles.compact : styles.list}>
      {GARCILOGA_SOCIAL_LINKS.map(({key, name, url}) => {
        const Icon = icons[key];
        return (
          <a className={styles.link} key={key} href={url} target="_blank"
            rel="noopener noreferrer" aria-label={`Visitar Garciloga en ${name} (abre en otra pestaña)`}>
            <Icon size={18} aria-hidden="true" />
            <span>{name}</span>
            {!compact && <ArrowUpRight size={15} className={styles.external} aria-hidden="true" />}
          </a>
        );
      })}
    </nav>
  );
}
