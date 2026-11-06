import Link from 'next/link';
import {notFound,redirect} from 'next/navigation';
import {getServerUser} from '../../../../lib/supabase-server';
import {requireOwner} from '../../../../lib/admin';

export const dynamic='force-dynamic';
export const metadata={title:'Harkat Marketing Autopilot · Garciloga',robots:{index:false,follow:false}};
const planner='https://app.metricool.com/planner/calendar?blogId=7325810';
const planned=[
 {date:'2026-11-05',time:'10:30',language:'ES',topic:'Desarrollo profesional y habilidades'},
 {date:'2026-11-07',time:'11:00',language:'ES',topic:'Mapa de decisiones'},
 {date:'2026-11-10',time:'09:30',language:'EN',topic:'Workforce development'},
 {date:'2026-11-12',time:'10:15',language:'ES',topic:'Competencias y talento'},
];
export default async function OwnerMarketingAutopilot(){
 const {data:{user}}=await getServerUser();
 if(!user)redirect('/login');
 try{await requireOwner(user.id);}catch{notFound();}
 return <main className="wrap" translate="no">
  <div className="nav"><div><span className="pill">Solo propietario · Marketing orgánico</span>
   <h1>Harkat Marketing Autopilot</h1>
   <p>Control editorial y de publicación de Garciloga. No compra publicidad ni modifica tus suscripciones.</p></div>
   <div className="public-actions"><Link className="btn" href="/admin/marketing/copilot">Nara Copilot · Publicación directa</Link><Link className="btn secondary" href="/admin">Administración</Link></div></div>
  <section className="card">
   <h2>Publicaciones programadas</h2>
   <p>Metricool gestiona el estado en tiempo real. Estas son las cuatro publicaciones inicialmente programadas el 4 de noviembre de 2026; esta lista es un registro inicial, no un feed sincronizado.</p>
   <div className="grid grid2">{planned.map(p=><article className="card" key={p.date}>
    <strong>{p.date} · {p.time} CDMX</strong><p>{p.topic}</p>
    <span className="pill">{p.language} · Facebook · autopublicación solicitada</span>
   </article>)}</div>
   <p><a className="btn" target="_blank" rel="noopener noreferrer" href={planner}>Abrir calendario y confirmar estado en Metricool</a></p>
  </section>
  <section className="card">
   <h2>Autopiloto semanal</h2>
   <p>Una tarea de ChatGPT revisa el calendario los lunes, prepara contenido original ES/EN, evita duplicados e intenta programar hasta tres publicaciones semanales dentro del límite gratuito. Las ejecuciones dependen de la disponibilidad del conector.</p>
   <p><strong>Primer ciclo:</strong> lunes 9 de noviembre de 2026. <strong>Presupuesto autorizado de anuncios:</strong> $0 MXN.</p>
  </section>
  <section className="card">
   <h2>Conexiones y límites</h2>
   <ul>
    <li>Facebook: conectado y con publicaciones programadas en Metricool.</li>
    <li>TikTok: cuenta vinculada y primera publicación con imagen programada para el 6 de noviembre de 2026; verificar estado en Metricool.</li>
    <li>Instagram: cuenta vinculada y primera publicación programada para el 5 de noviembre. LinkedIn empresarial: conectado y programado mediante Buffer.</li>
    <li>Atención automática, mensajes directos y captura en Harkat: aún no activados; necesitan integración oficial con consentimiento y protección anti-spam.</li>
    <li>Metricool Free: respetar cuota mensual y evitar publicaciones duplicadas; no presupuestar una API de pago.</li><li>Nara Copilot: fase de validación directa en desarrollo; no tiene aún OAuth ni publicación por API propia.</li>
   </ul>
  </section>
  <section className="card"><h2>Política de publicación</h2>
   <p>Se permiten publicaciones orgánicas sin aprobación por pieza dentro del manual editorial. Nunca afirmar datos, precios o funcionalidades no verificados; no publicar datos privados; no enviar mensajes masivos; no gastar dinero; no declarar como publicada una pieza solo programada.</p>
  </section>
 </main>;
}
