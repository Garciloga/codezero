import Link from 'next/link';
import {notFound,redirect} from 'next/navigation';
import {getServerUser} from '../../../../lib/supabase-server';
import {requireOwner,createAdminSupabase} from '../../../../lib/admin';
import {inspectMetaEnvironment} from '../../../../lib/nara-copilot/meta-connection.mjs';
import {supportSession} from '../../../../lib/support-session';
import {DIRECT_NETWORKS} from '../../../../lib/nara-copilot/direct-publishing.mjs';
import DirectPublishingPreflight from './preflight';
import MetaAssetsPanel from './meta-accounts';
import MetaDraftsPanel from './meta-drafts';

export const dynamic='force-dynamic';
export const metadata={title:'Nara Copilot · Publicación directa · Garciloga',robots:{index:false,follow:false}};
type Props={searchParams:Promise<{meta?:string}>};
const metaMessages:Record<string,string>={
 'authorized-review':'Meta autorizó el intercambio inicial. Falta verificar las páginas vinculadas y los permisos para publicar.',
 'cancelled':'Cancelaste la autorización de Meta. No hay cambios en tus publicaciones.',
 'invalid-state':'El código de autorización expiró, fue usado o no pertenece a esta sesión.',
 'error':'No se completó la autorización. No se guardaron publicaciones nuevas.',
};
export default async function NaraCopilotMarketingPage({searchParams}:Props){
 const {data:{user}}=await getServerUser();
 if(!user)redirect('/login');
 if(await supportSession())notFound();
 try{await requireOwner(user.id);}catch{notFound();}
 const options=Object.entries(DIRECT_NETWORKS);
 const meta=inspectMetaEnvironment(process.env);
 const status=(await searchParams).meta;
 let metaConnectionStatus:string|null=null;
 let selectedMetaNetworks:string[]=[];
 let selectedMetaPage:string|null=null;
 if(meta.configured){
  const {data,error}=await createAdminSupabase().from('nara_social_connections')
    .select('status,selected_networks,selected_page_name').eq('actor_user_id',user.id).eq('provider','meta').maybeSingle();
  metaConnectionStatus=error?'STORAGE_UNAVAILABLE':data?.status??'NOT_CONNECTED';
  selectedMetaNetworks=Array.isArray(data?.selected_networks)?data.selected_networks:[];
  selectedMetaPage=data?.selected_page_name??null;
 }
 return <main className="wrap">
  <div className="nav">
   <div><span className="pill">Nara Copilot · Propietario · Etapa 2 · OAuth Meta</span>
    <h1>Centro de publicación directa</h1>
    <p>Preparación de borradores y conexión oficial de Meta (Facebook e Instagram), sin publicaciones directas todavía.</p>
   </div>
   <Link className="btn secondary" href="/admin/marketing/autopilot">Volver a Marketing Autopilot</Link>
  </div>
  <section className="card">
   <h2>Estado real de la integración</h2>
   <p><strong>Ahora:</strong> validación segura de borradores y requisitos por red. El OAuth de Meta está preparado, pero no se activa sin configuración y almacenamiento verificado. Las publicaciones existentes siguen operando mediante Buffer y Metricool.</p>
   <div className="grid grid2">
    {options.map(([key,item])=><article className="card" key={key}>
      <strong>{item.label}</strong><p>Motor: {item.provider}</p>
      <p><small>Permisos: {item.permission}</small></p>
      <span className="pill">API oficial pendiente · No conectada directamente</span>
    </article>)}
   </div>
  </section>
  <section className="card" aria-labelledby="nara-meta-heading">
   <h2 id="nara-meta-heading">Conexión directa · Facebook e Instagram</h2>
   <p>Conectar las dos redes mediante una aplicación propia de Meta requiere una cuenta de desarrollador, permisos aprobados y almacenamiento cifrado. La autorización de Metricool no sustituye este permiso.</p>
   <p><strong>Configuración:</strong> {meta.configured?'Variables de servidor presentes; verificar permisos y base de datos.':(meta.reason==='QA_SUPABASE_MISMATCH'||meta.reason==='QA_SUPABASE_NOT_CONFIGURED'?'OAuth bloqueado: el subdominio Nara QA todavía no utiliza el proyecto Supabase QA verificado. Revisar variables de Preview antes de autorizar Meta.':'Aún no activada: faltan la aplicación propia, secretos de servidor y validación QA.')}</p>
   {metaConnectionStatus&&<p><strong>Estado interno:</strong> {metaConnectionStatus==='pending_page_selection'?'Autorización inicial recibida. Falta elegir y comprobar páginas y permisos.':metaConnectionStatus==='pending_publish_review'?'Página elegida y verificada en una revisión anterior. Publicación directa todavía desactivada.':metaConnectionStatus==='STORAGE_UNAVAILABLE'?'Almacenamiento seguro pendiente de instalación.':metaConnectionStatus==='NOT_CONNECTED'?'No hay cuenta Meta autorizada directamente.':'Requiere revisión operativa antes de publicar.'}</p>}
   {status&&metaMessages[status]&&<p role="status">{metaMessages[status]}</p>}
   <form action="/api/admin/marketing/copilot/meta/start" method="post">
     <button className="btn" type="submit" disabled={!meta.configured||metaConnectionStatus==='STORAGE_UNAVAILABLE'}>
       Autorizar Meta directamente
     </button>
   </form>
   <p className="muted">Al pulsar, se prepara una pantalla segura con un enlace «Continuar con Facebook» para abrir Meta manualmente. Cada enlace es de un solo uso, vence en 10 minutos y no publica contenido.</p>
  </section>
  <MetaAssetsPanel configured={meta.configured} status={metaConnectionStatus}/>
  <MetaDraftsPanel status={metaConnectionStatus} selectedNetworks={selectedMetaNetworks} pageName={selectedMetaPage}/>
  <DirectPublishingPreflight/>
  <section className="card">
   <h2>Hacia la publicación autónoma</h2>
   <ol>
    <li>Registrar la aplicación de Meta, validar su callback y aplicar el esquema de credenciales protegido en QA.</li>
    <li>Completar selección de página y revocación local, renovación de tokens y auditoría de permisos por red; incorporar después LinkedIn y TikTok.</li>
    <li>Guardar borradores privados con idempotencia, estado y fecha objetivo en QA; después incorporar cola de envío, auditoría de resultados y aprobación final antes de publicar.</li>
    <li>Certificar publicaciones en sandbox o cuentas de prueba, antes de activar envíos reales.</li>
   </ol>
   <p><strong>Regla de seguridad:</strong> ni una validación exitosa ni un borrador implican que la red esté autorizada o que el contenido se haya publicado.</p>
   <p><Link href="/admin/marketing/autopilot">Continuar con el autopiloto actual mientras realizamos la integración oficial</Link></p>
  </section>
 </main>;
}
