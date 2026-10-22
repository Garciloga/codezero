import { translatedMetadata } from '../../../lib/localization/metadata';
import LocalizedContent from "../../components/localization/server";
import Link from "next/link";
import { publicMetadata } from "../../../lib/public-metadata";

export async function generateMetadata() { return translatedMetadata(publicMetadata("Contacto", "Canales institucionales de Garciloga 360°: correo, WhatsApp Business y tickets de soporte.", "/contact")); }

export default async function ContactPage({searchParams}:{searchParams:Promise<{name?:string;company?:string;size?:string;positions?:string}>}) {
  const q=await searchParams;
  const body=[q.name,q.company,q.size,q.positions].filter(v=>typeof v==='string').map(v=>v!.slice(0,300)).join('\n');
  return (
    <LocalizedContent><main className="wrap">
      <div className="nav">
        <div><span className="pill">CONTACTO</span><h1>Contacto Garciloga</h1></div>
        <Link prefetch={false} className="btn secondary" href="/">Inicio</Link>
      </div>
      {body&&<p><a className="btn" href={"mailto:codescerooficial@gmail.com?subject="+encodeURIComponent("Garciloga · Equipos")+"&body="+encodeURIComponent(body)}>Enviar consulta por mi correo</a></p>}
      <div className="card" style={{lineHeight:1.75}}>
        <p>Garciloga 360° · Workforce Development & Skills Intelligence Suite</p>
        <p><b>Email:</b> <a href="mailto:codescerooficial@gmail.com">codescerooficial@gmail.com</a></p>
        <p><b>WhatsApp Business:</b> <a href="https://wa.me/525533881002" target="_blank" rel="noopener noreferrer">Escribir por WhatsApp</a></p>
        <p><Link prefetch={false} className="btn" href="/help/tickets">Crear ticket</Link> <small>Requiere iniciar sesión.</small></p>
      </div>
    </main></LocalizedContent>
  );
}

