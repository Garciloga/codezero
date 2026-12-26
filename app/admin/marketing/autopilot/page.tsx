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
  <div className="nav"><div className="gx-heading"><p className="gx-eyebrow">Solo propietario · Marketing orgánico</p><h1>Nara · Dirección de Marketing</h1>
   <p>Nara gestiona el marketing orgánico dentro de los límites existentes sin solicitar aprobación por publicación. No compra publicidad ni modifica suscripciones.</p></div>
   <Link className="btn secondary" href="/admin">Administración</Link></div>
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
   <h2>Conexiones verificadas y límites</h2>
   <ul>
    <li>Facebook: conectado y con publicaciones programadas en Metricool.</li>
    <li>TikTok: cuenta vinculada; necesita recursos visuales compatibles para publicar.</li>
    <li>Instagram: hay cuenta con programación en Metricool. LinkedIn corporativo: canal de Buffer verificado; la cuenta personal no está incluida. Verificación realizada el 5 de noviembre de 2026.</li>
    <li>Atención automática, mensajes directos y captura en Harkat: aún no activados; necesitan integración oficial con consentimiento y protección anti-spam.</li>
    <li>La API directa de Metricool requiere un plan de pago; mientras no exista ese permiso, Nara usa el conector de ChatGPT. El backend puede incorporar la API gratuita de Buffer con una clave de servidor independiente.</li>
   </ul>
  </section>
  {process.env.GARCILOGA_NARA_QUEUE_ENABLED==='1'&&<section className="card">
    <h2>Centro editorial de Nara</h2>
    <p>Acceso exclusivo del propietario al calendario interno, política de autonomía y vista externa de Buffer cuando la lectura del servidor esté configurada. No crea un segundo publicador.</p>
    <Link className="btn" href="/admin/nara-publications">Abrir supervisión editorial</Link>
  </section>}
  <section className="card"><h2>Política de publicación</h2>
   <p>Se permiten publicaciones orgánicas sin aprobación por pieza dentro del manual editorial. Nunca afirmar datos, precios o funcionalidades no verificados; no publicar datos privados; no enviar mensajes masivos; no gastar dinero; no declarar como publicada una pieza solo programada.</p>
  </section>
 </main>;
}
