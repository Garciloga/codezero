import { translatedMetadata } from '../../../lib/localization/metadata';
import LocalizedContent from "../../components/localization/server";
import Link from "next/link";
import { publicMetadata } from "../../../lib/public-metadata";

import GarcilogaSocialLinks from "../../components/garciloga-social-links";
import OrganicLeadForm from './organic-lead-form';
import CommercialGuide from './commercial-guide';
import {ORGANIC_PRODUCTS} from '../../../lib/organic-leads';
import {organicLeadReady,organicFormToken} from '../../../lib/organic-leads';
import './organic-lead.css';
import {supportContact} from '../../../lib/support-contact.mjs';

/** Every visitor needs a fresh signed form token; never cache the HTML token. */
export const dynamic='force-dynamic';

export async function generateMetadata() {
  return translatedMetadata(publicMetadata(
    "Contacto",
    "Contacta a Garciloga por correo, WhatsApp Business o crea un ticket de soporte.",
    "/contact",
  ));
}

export default async function ContactPage({ searchParams }: {
  searchParams: Promise<{ name?: string; company?: string; size?: string; positions?: string; source?: string; product?: string; request?: string }>;
}) {
  const q = await searchParams;
  const contact = supportContact();
  const captureReady=organicLeadReady(process.env);
  const source=typeof q.source==='string' && /^[a-z0-9_-]{1,60}$/i.test(q.source)?q.source:'';
  const initialProduct=typeof q.product==='string'&&ORGANIC_PRODUCTS.includes(q.product as typeof ORGANIC_PRODUCTS[number])?q.product:'enterprise';
  const initialRequestType=q.request==='demo'?'demo':'information';
  const body = [q.name, q.company, q.size, q.positions]
    .filter((v): v is string => typeof v === "string")
    .map(v => v.slice(0, 300))
    .join("\n");
  const emailHref = contact.emailHref
    ? contact.emailHref
    + "?subject=" + encodeURIComponent("Garciloga · Consulta")
    + (body ? "&body=" + encodeURIComponent(body) : "") : null;

  return (
    <LocalizedContent><main className="wrap">
      <div className="nav">
        <div>
          <span className="pill">CONTACTO</span>
          <h1>Contacta a Garciloga</h1>
          <p className="muted">Nuestro equipo puede atenderte por correo, WhatsApp Business o mediante un ticket de soporte.</p>
        </div>
        <Link prefetch={false} className="btn secondary" href="/">Inicio</Link>
      </div>
      <CommercialGuide source={source}/>
      <section id="demo" className="card" aria-labelledby="contact-demo-title" style={{marginBottom:20}}>
        <span className="pill">PARA EMPRESAS</span>
        <h2 id="contact-demo-title">Conoce Garciloga para tu equipo</h2>
        <p>Cuéntanos qué te interesa y registraremos tu solicitud sin compromiso. La disponibilidad de cada función se confirma durante la demostración.</p>
        {captureReady ? <OrganicLeadForm key={initialProduct+':'+initialRequestType+':'+source} token={organicFormToken(process.env.GARCILOGA_LEAD_FORM_SECRET!)} source={source} initialProduct={initialProduct} initialRequestType={initialRequestType}/> :
          <p role="status" className="muted">El formulario automático no está habilitado actualmente. Puedes utilizar los canales de contacto que aparecen a continuación.</p>}
      </section>
      <section className="grid grid3" aria-label="Canales de contacto de Garciloga">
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
          <Link prefetch={false} className="btn" href="/help/tickets">Crear ticket</Link>
        </article>
      </section>
      <section className="card" aria-labelledby="social-contact-heading" style={{marginTop:20}}>
        <h2 id="social-contact-heading">Síguenos en redes sociales</h2>
        <p className="muted">Conoce nuestros contenidos, novedades y recursos de desarrollo profesional.</p>
        <GarcilogaSocialLinks />
      </section>
      <p className="muted">Para crear y consultar tickets necesitas iniciar sesión en Garciloga. Incluye el apartado afectado, tu versión de la app y los pasos para reproducir el problema; evita enviar contraseñas o datos de pago.</p>
    </main></LocalizedContent>
  );
}

