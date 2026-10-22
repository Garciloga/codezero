import { translatedMetadata } from '../../../lib/localization/metadata';
import LocalizedContent from "../../components/localization/server";
import Link from "next/link";
import { publicMetadata } from "../../../lib/public-metadata";

const CONTACT_EMAIL = "codescerooficial@gmail.com";
// Número mostrado previamente en Contacto: confirmar que corresponda a la cuenta WhatsApp Business institucional antes del release.
const WHATSAPP_BUSINESS_URL = "https://wa.me/525533881002";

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
  const body = [q.name, q.company, q.size, q.positions]
    .filter((v): v is string => typeof v === "string")
    .map(v => v.slice(0, 300))
    .join("\n");
  const emailHref = "mailto:" + CONTACT_EMAIL
    + "?subject=" + encodeURIComponent("Garciloga · Consulta")
    + (body ? "&body=" + encodeURIComponent(body) : "");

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
      <section className="grid grid3" aria-label="Canales de contacto de Garciloga">
        <article className="card">
          <h2>Correo electrónico</h2>
          <p><a href={"mailto:" + CONTACT_EMAIL}>{CONTACT_EMAIL}</a></p>
          <a className="btn secondary" href={emailHref}>Enviar correo</a>
        </article>
        <article className="card">
          <h2>WhatsApp Business</h2>
          <p>Escríbenos por WhatsApp para consultas sobre Garciloga.</p>
          <a className="btn secondary" href={WHATSAPP_BUSINESS_URL} target="_blank" rel="noopener noreferrer">Abrir WhatsApp</a>
        </article>
        <article className="card">
          <h2>Ticket de soporte</h2>
          <p>Reporta incidencias o solicita ayuda y consulta el seguimiento de tu caso.</p>
          <Link prefetch={false} className="btn" href="/help/tickets">Crear ticket</Link>
        </article>
      </section>
      <p className="muted">Para crear y consultar tickets necesitas iniciar sesión en Garciloga.</p>
    </main></LocalizedContent>
  );
}
