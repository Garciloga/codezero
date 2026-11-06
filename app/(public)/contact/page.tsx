import { translatedMetadata } from '../../../lib/localization/metadata';
import LocalizedContent from "../../components/localization/server";
import PublicLink from '../../components/public-link';
import { publicMetadata } from "../../../lib/public-metadata";

import GarcilogaSocialLinks from "../../components/garciloga-social-links";
import {supportContact} from '../../../lib/support-contact.mjs';
import '../../design-system/tokens.css';
import '../../design-system/public-components.css';

export async function generateMetadata() {
  return translatedMetadata(publicMetadata(
    "Contacto",
    "Contacta a Garciloga por correo, WhatsApp Business o crea un ticket de soporte.",
    "/contact",
  ));
}

export default async function ContactPage({ searchParams }: {
  searchParams: Promise<{ name?: string; company?: string; size?: string; positions?: string }>;
}) {
  const q = await searchParams;
  const contact = supportContact();
  const body = [q.name, q.company, q.size, q.positions]
    .filter((v): v is string => typeof v === "string")
    .map(v => v.slice(0, 300))
    .join("\n");
  const emailHref = contact.emailHref
    ? contact.emailHref
    + "?subject=" + encodeURIComponent("Garciloga · Consulta")
    + (body ? "&body=" + encodeURIComponent(body) : "") : null;

  return (
    <LocalizedContent><main className="wrap gds-page">
      <div className="gds-block gds-page-intro public-section contact-intro">
        <div>
          <span className="pill">CONTACTO</span>
          <h1>Contacta a Garciloga</h1>
          <p className="muted">Nuestro equipo puede atenderte por correo, WhatsApp Business o mediante un ticket de soporte.</p>
        </div>
        <PublicLink className="btn secondary" href="/">Inicio</PublicLink>
      </div>
      <section className="gds-block grid grid3" aria-label="Canales de contacto de Garciloga">
        <article className="card">
          <h2>Correo electrónico</h2>
          {emailHref ? <><p><a href={contact.emailHref!}>{contact.email}</a></p>
          <a className="btn secondary" href={emailHref}>Enviar correo</a></> : <p>Canal no configurado</p>}
        </article>
        <article className="card">
          <h2>WhatsApp Business</h2>
          <p>Escríbenos por WhatsApp para consultas sobre Garciloga.</p>
          {contact.whatsappHref ? <a className="btn secondary" href={contact.whatsappHref} target="_blank" rel="noopener noreferrer">Abrir WhatsApp</a> : <p>Canal no configurado</p>}
        </article>
        <article className="card">
          <h2>Ticket de soporte</h2>
          <p>Reporta incidencias o solicita ayuda y consulta el seguimiento de tu caso.</p>
          <PublicLink className="btn" href="/help/tickets">Crear ticket</PublicLink>
        </article>
      </section>
      <section className="gds-block card" aria-labelledby="social-contact-heading" style={{marginTop:20}}>
        <h2 id="social-contact-heading">Síguenos en redes sociales</h2>
        <p className="muted">Conoce nuestros contenidos, novedades y recursos de desarrollo profesional.</p>
        <GarcilogaSocialLinks />
      </section>
      <p className="muted">Para crear y consultar tickets necesitas iniciar sesión en Garciloga. Incluye el apartado afectado, tu versión de la app y los pasos para reproducir el problema; evita enviar contraseñas o datos de pago.</p>
    </main></LocalizedContent>
  );
}

