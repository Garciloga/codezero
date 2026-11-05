import Link from "next/link";
import LocalizedContent from "./localization/server";
import BrandLogo from "./brand-logo";
import BrandMark from "./brand-mark";
import GarcilogaSocialLinks from "./garciloga-social-links";
import "./public-footer-responsive.css";

const groups: [string, [string, string][]][] = [
  ["Suite", [["Overview", "/overview"], ["Soluciones", "/soluciones"], ["Productos", "/productos"], ["Garciloga Talent", "/garciloga-talent"], ["Posiciones", "/posiciones"], ["Planes", "/planes"], ["Precios", "/pricing"]]],
  ["Explora", [["Sobre Garciloga", "/about"], ["Cómo funciona", "/como-funciona"], ["Programas", "/programas"], ["La ruta", "/ruta"], ["Para empresas", "/companies"], ["Experiencia interactiva", "/experiencia"], ["Rutas profesionales", "/ruta"], ["En evolución", "/roadmap"], ["Preguntas", "/faq"], ["Novedades", "/news"]]],
  ["Ayuda", [["Centro de ayuda", "/help"], ["Contacto", "/contact"], ["Descargas", "/descargas"]]],
  ["Legal", [["Términos", "/terms"], ["Privacidad", "/privacy"], ["Cookies y preferencias", "/cookies"], ["Confianza y transparencia", "/confianza"], ["Cancelaciones y reembolsos", "/refunds"]]],
];

/** Public footer: the approved logotype, the brand line and the legal and contact links. */
export default function PublicFooter() {
  return <LocalizedContent><footer className="public-footer">
    <div className="public-footer-inner">
      <div className="public-footer-brand">
        <Link prefetch={false} className="public-brand" href="/" aria-label="Garciloga · Inicio"><BrandLogo/></Link>
        <p className="public-footer-tagline">Aprender · Aplicar · Crecer</p>
      </div>
      <nav className="public-footer-links" aria-label="Información legal y contacto">
        {groups.map(([title, links]) => <div key={title} className={"public-footer-group"+(title==="Legal"?" public-footer-legal":"")}>
          <h2>{title}</h2>
          <ul>{links.map(([label, href]) => <li key={href}><Link prefetch={false} href={href}>{label}</Link></li>)}</ul>
        </div>)}
        <div className="public-footer-social"><h2>Síguenos</h2><GarcilogaSocialLinks compact /></div>
      </nav>
    </div>
    <div className="public-footer-base">
      <BrandMark className="public-footer-seal"/>
      <small><span translate="no">© 2026 Garciloga</span></small>
    </div>
  </footer></LocalizedContent>;
}
