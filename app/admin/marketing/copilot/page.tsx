import Link from 'next/link';
import {notFound,redirect} from 'next/navigation';
import {getServerUser} from '../../../../lib/supabase-server';
import {requireOwner} from '../../../../lib/admin';
import {supportSession} from '../../../../lib/support-session';
import {DIRECT_NETWORKS} from '../../../../lib/nara-copilot/direct-publishing.mjs';
import DirectPublishingPreflight from './preflight';

export const dynamic='force-dynamic';
export const metadata={title:'Nara Copilot · Publicación directa · Garciloga',robots:{index:false,follow:false}};
export default async function NaraCopilotMarketingPage(){
 const {data:{user}}=await getServerUser();
 if(!user)redirect('/login');
 if(await supportSession())notFound();
 try{await requireOwner(user.id);}catch{notFound();}
 const options=Object.entries(DIRECT_NETWORKS);
 return <main className="wrap">
  <div className="nav">
   <div><span className="pill">Nara Copilot · Propietario · Etapa 1</span>
    <h1>Centro de publicación directa</h1>
    <p>Motor propio de Garciloga para evaluar publicaciones antes de conectar las API oficiales.</p>
   </div>
   <Link className="btn secondary" href="/admin/marketing/autopilot">Volver a Marketing Autopilot</Link>
  </div>
  <section className="card">
   <h2>Estado real de la integración</h2>
   <p><strong>Ahora:</strong> validación segura de borradores y requisitos por red. No se han conectado credenciales OAuth directas. Las publicaciones existentes siguen operando mediante Buffer y Metricool.</p>
   <div className="grid grid2">
    {options.map(([key,item])=><article className="card" key={key}>
      <strong>{item.label}</strong><p>Motor: {item.provider}</p>
      <p><small>Permisos: {item.permission}</small></p>
      <span className="pill">API oficial pendiente · No conectada directamente</span>
    </article>)}
   </div>
  </section>
  <DirectPublishingPreflight/>
  <section className="card">
   <h2>Hacia la publicación autónoma</h2>
   <ol>
    <li>Registrar las aplicaciones de desarrollador de Meta, LinkedIn y TikTok y obtener permisos oficiales.</li>
    <li>Implementar OAuth seguro, renovación y revocación de credenciales sin mostrarlas al navegador.</li>
    <li>Incorporar cola durable con idempotencia, estados, auditoría, reintentos limitados y consentimiento por canal.</li>
    <li>Certificar publicaciones en sandbox o cuentas de prueba, antes de activar envíos reales.</li>
   </ol>
   <p><strong>Regla de seguridad:</strong> ni una validación exitosa ni un borrador implican que la red esté autorizada o que el contenido se haya publicado.</p>
   <p><Link href="/admin/marketing/autopilot">Continuar con el autopiloto actual mientras realizamos la integración oficial</Link></p>
  </section>
 </main>;
}
