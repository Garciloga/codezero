import {notFound} from 'next/navigation';
import Link from 'next/link';
import {createAdminSupabase} from '../../../lib/admin';
import {operationsStaff} from '../../../lib/operations-server';
import {supportSession} from '../../../lib/support-session';
import {readBoundedOffsetRows} from '../../../lib/bounded-offset-rows';
import {suggestContactRole,priorityForReview,CONTACT_ROLE_LABELS} from '../../../lib/nara/sales/contact-role-suggestions';
import {suggestResearchContact,focusForReview,salesAngleForReview} from '../../../lib/nara/sales/review-queue';
import './nara-sales.css';

export const dynamic='force-dynamic';
export const metadata={title:'Nara Sales · Prospectos',robots:{index:false,follow:false}};

type Contact= {id:string;full_name:string|null;email:string|null;phone:string|null};
type Account= {id:string;name:string;stage:string;source:string;next_step:string|null;crm_contacts:Contact[]};
type Activity= {id:string;account_id:string;metadata:Record<string,unknown>};
type Params= {filtro?:string;vista?:string;pagina?:string;import?:string;apollo?:string};
type Filter='todos'|'prioritarios'|'con_nombre'|'pendientes'|'direccion'|'rh'|'operaciones'|'sin_candidato';
const FILTERS:ReadonlyArray<{value:Filter;label:string}>=[
 {value:'todos',label:'Todas las empresas'},
 {value:'prioritarios',label:'Prioridad de revisión'},
 {value:'con_nombre',label:'Con contacto identificado'},
 {value:'pendientes',label:'Canales por identificar'},
 {value:'direccion',label:'Dirección'},
 {value:'rh',label:'RH y formación'},
 {value:'operaciones',label:'Operaciones'},
 {value:'sin_candidato',label:'Sin responsable sugerido'}
];

/** Owner-only review model. Archiving is a manual owner action in a separate route. No outreach is triggered. */
export default async function NaraSalesPage({searchParams}:{searchParams?:Promise<Params>}){
 const staff=await operationsStaff();
 if(!staff||staff.profile.role!=='owner'||await supportSession())notFound();
 const admin=createAdminSupabase();
 const PAGE=200,MAX=10000;
 let stopped=false;
 let readFailure:unknown;
 const stopOnError=(error:unknown):never=>{stopped=true;readFailure=error;throw error;};
 const loadAccountEvidence=async()=>{
  const result=await readBoundedOffsetRows<Account>(async(from,to,first)=>{
   const r=await admin.from('crm_accounts')
    .select('id,name,stage,source,next_step,crm_contacts(id,full_name,email,phone)',first?{count:'exact'}:undefined)
    .eq('source','outbound').order('created_at',{ascending:false}).order('id',{ascending:false}).range(from,to);
   if(first&&typeof r.count==='number'&&r.count>=MAX)throw Error('NARA_SALES_ACCOUNT_LIMIT');
   return r;
  },{maximum:MAX,pageSize:PAGE,key:a=>a.id,errorCode:'NARA_SALES_READ_UNAVAILABLE',checkActive:()=>{if(stopped)throw readFailure;}});
  if(result.truncated)throw Error('NARA_SALES_ACCOUNT_LIMIT');
  const accounts=result.rows;
  const ids=accounts.map(a=>a.id),notes:Activity[]=[];
  for(let i=0;!stopped&&i<ids.length;i+=100){
   const group=ids.slice(i,i+100);
   const result=await readBoundedOffsetRows<Activity>(
    (from,to,first)=>admin.from('crm_activities')
     .select('id,account_id,metadata',first?{count:'exact'}:undefined).in('account_id',group)
     .order('created_at',{ascending:false}).order('id',{ascending:false}).range(from,to),
    {maximum:5000,pageSize:5000,key:row=>row.id,errorCode:'NARA_SALES_EVIDENCE_UNAVAILABLE',
     checkActive:()=>{if(stopped)throw readFailure;}},
   );
   notes.push(...result.rows);
  }
  return {accounts,notes};
 };
 const loadArchives=async()=>{
  const archived=new Set<string>();
  const result=await readBoundedOffsetRows<{account_id:string}>(async(from,to,first)=>{
   const a=await admin.from('crm_outbound_account_archives').select('account_id',first?{count:'exact'}:undefined)
    .order('account_id').range(from,to);
   if(first&&typeof a.count==='number'&&a.count>=MAX)throw Error('NARA_SALES_ARCHIVE_LIMIT');
   return a;
  },{maximum:MAX,pageSize:PAGE,key:a=>a.account_id,errorCode:'NARA_SALES_ARCHIVE_UNAVAILABLE',retainRows:false,
   checkActive:()=>{if(stopped)throw readFailure;},onPage:rows=>{for(const row of rows)archived.add(row.account_id);}});
  if(result.truncated)throw Error('NARA_SALES_ARCHIVE_LIMIT');
  return archived;
 };
 // Evidence depends on the account IDs; archives do not. Keep both chains
 // sequential internally and stop future peer reads after a failure.
 const [{accounts,notes},archived]=await Promise.all([
  loadAccountEvidence().catch(stopOnError),loadArchives().catch(stopOnError),
 ]);
 const byEmail=new Map<string,{department:string|null;sourceUrl:string|null}>();
 for(const note of notes){
  const m=note.metadata??{};
  const e=m.contact_email??m.email;
  if(typeof e!=='string'||!e.trim())continue;
  const k=note.account_id+'|'+e.trim().toLowerCase();
  if(byEmail.has(k))continue;
  byEmail.set(k,{
   department:typeof m.department==='string'?m.department:null,
   sourceUrl:typeof m.source_url==='string'&&/^https:\/\//.test(m.source_url)?m.source_url:null
  });
 }
 const detailed=accounts.map(a=>{
  const contacts=(a.crm_contacts??[]).map(c=>{
   const evidence=byEmail.get(a.id+'|'+(c.email??'').trim().toLowerCase());
   return {...c,department:evidence?.department??null,
    sourceUrl:evidence?.sourceUrl??null,
    suggestion:suggestContactRole({fullName:c.full_name,email:c.email,department:evidence?.department})};
  });
  const priority=priorityForReview(contacts.map(c=>c.suggestion));
  const researchContact=suggestResearchContact(contacts);
  const focus=focusForReview(researchContact);
  return {...a,contacts,priority,researchContact,focus,named:contacts.filter(c=>c.suggestion.namedPerson).length};
 }).sort((a,b)=>({high:0,medium:1,low:2}[a.priority]-{high:0,medium:1,low:2}[b.priority])||a.name.localeCompare(b.name,'es'));
 const params=await searchParams;
 const filter=FILTERS.some(x=>x.value===params?.filtro)?params!.filtro as Filter:'todos';
 const view=params?.vista==='archivadas'?'archivadas':'activas';
 const activeCount=accounts.filter(a=>!archived.has(a.id)).length;
 const archivedCount=accounts.length-activeCount;
 const visible=detailed.filter(a=>
  (view==='archivadas'?archived.has(a.id):!archived.has(a.id))&&
  (filter==='todos'||(filter==='prioritarios'&&a.priority!=='low')||
  (filter==='con_nombre'&&a.named>0)||(filter==='pendientes'&&a.named===0)||
  (filter==='direccion'&&a.focus==='leadership')||
  (filter==='rh'&&a.focus==='people_training')||
  (filter==='operaciones'&&a.focus==='operations')||
  (filter==='sin_candidato'&&a.focus==='missing')));
 const PAGE_SIZE=30;
 const totalPages=Math.max(1,Math.ceil(visible.length/PAGE_SIZE));
 const requested=Number(params?.pagina);
 const pageNumber=Number.isSafeInteger(requested)&&requested>0?Math.min(requested,totalPages):1;
 const shown=visible.slice((pageNumber-1)*PAGE_SIZE,pageNumber*PAGE_SIZE);
 const pageUrl=(n:number)=>'/admin/nara-sales?'+new URLSearchParams({vista:view,filtro:filter,pagina:String(n)}).toString();
 const count=accounts.reduce((n,a)=>n+(a.crm_contacts?.length??0),0);
 const named=detailed.reduce((n,a)=>n+a.named,0);
 const high=detailed.filter(a=>!archived.has(a.id)&&a.priority==='high').length;
 return <main className="wrap nara-sales">
  <header className="nara-sales__header">
   <div>
    <p className="nara-sales__eyebrow">Garciloga / Privado del propietario</p>
    <h1>Nara Sales <span>Prospección</span></h1>
    <p>Contactos de Harkat agrupados por empresa. Las categorías son hipótesis para investigación, nunca cargos vigentes verificados ni autorización de contacto.</p>
   </div>
   <nav aria-label="Navegación">
    <Link href="/admin/crm">Abrir Harkat CRM</Link>
    <a href="/api/admin/nara-sales/export?vista=todas">Descargar toda la cartera (CSV)</a>
   </nav>
  </header>
  <section className="nara-sales__metrics" aria-label="Estado de la investigación">
   <div><span>Empresas registradas</span><strong>{accounts.length}</strong></div>
   <div><span>Canales de contacto</span><strong>{count}</strong></div>
   <div><span>Registros con nombre</span><strong>{named}</strong></div>
   <div><span>Empresas prioritarias por revisar</span><strong>{high}</strong></div>
  </section>
  <p className="nara-sales__safety">Envíos desactivados · Sin compra de créditos · Archivar no borra contactos ni cambia la etapa comercial.</p>
  <section className="nara-sales__brief" aria-label="Conexión de prospectos a Harkat">
   <strong>Nara → Harkat · Registro compartido</strong>
   <p>Agrega una empresa investigada. Antes de crearla se buscará en toda la cartera, incluidos los archivados.</p>
   {params?.import&&<p role="status">{params.import==='conflict'?'Posible coincidencia de dos empresas: revisa sus datos en Harkat.':params.import==='invalid'?'Revisa nombre, correo y teléfono.':'No fue posible incorporar la empresa.'}</p>}
   <form action="/api/admin/nara-sales/import" method="post" className="nara-sales__archive-form">
    <label>Empresa <input name="company" required minLength={2} maxLength={160}/></label>
    <label>Contacto <input name="contact_name" maxLength={120}/></label>
    <label>Correo <input name="email" type="email" maxLength={200}/></label>
    <label>Teléfono <input name="phone" type="tel" maxLength={20}/></label>
    <button type="submit">Incorporar a Harkat sin duplicar</button>
   </form>
   <p><strong>Apollo → Harkat:</strong> {process.env.GARCILOGA_APOLLO_SYNC_ENABLED==='1'&&!!process.env.GARCILOGA_APOLLO_API_KEY?'Conector de lectura configurado':'Falta habilitar API de Apollo en Vercel'}. Solo importa registros ya guardados; no compra créditos ni envía mensajes.</p>
   <form action="/api/admin/nara-sales/apollo-sync" method="post" className="nara-sales__archive-form">
    <button type="submit">Sincronizar registros guardados de Apollo</button>
   </form>
   {params?.apollo&&<p role="status">{params.apollo==='unconfigured'?'Apollo requiere la API key y habilitación en Vercel.':params.apollo==='ok'?'Sincronización procesada; consulta los resultados en Harkat.': 'No se pudo sincronizar; consulta el estado de la conexión.'}</p>}
  </section>
  <nav className="nara-sales__archive-tabs" aria-label="Archivo de prospectos">
   <Link href="/admin/nara-sales?vista=activas" aria-current={view==='activas'?'page':undefined}>Activas ({activeCount})</Link>
   <Link href="/admin/nara-sales?vista=archivadas" aria-current={view==='archivadas'?'page':undefined}>Archivadas ({archivedCount})</Link>
   <a href={'/api/admin/nara-sales/export?vista='+view}>Descargar {view==='archivadas'?'archivadas':'activas'} (CSV)</a>
  </nav>
  <nav className="nara-sales__filters" aria-label="Filtrar investigación">
   {FILTERS.map(f=><Link key={f.value} aria-current={f.value===filter?'page':undefined}
     href={'/admin/nara-sales?'+new URLSearchParams({vista:view,filtro:f.value}).toString()}>{f.label}</Link>)}
  </nav>
  <section aria-label="Cuentas de prospección" className="nara-sales__accounts">
   <h2>{visible.length} empresas {view==='archivadas'?'archivadas':'activas'} en este filtro</h2>
   {visible.length>PAGE_SIZE&&<p>Mostrando {shown.length} empresas en la página {pageNumber} de {totalPages}. La descarga CSV incluye todas.</p>}
   {!visible.length&&<p>No hay empresas en esta vista.</p>}
   {shown.map(a=><details className="nara-sales__account" key={a.id}>
    <summary>
     <span className="nara-sales__company">{a.name}
      <small>{a.contacts.length} registros · {a.named} con nombre · {a.stage==='lead'?'Sin contactar':a.stage}</small>
     </span>
     <span className={'nara-sales__priority nara-sales__priority--'+a.priority}>
      {a.priority==='high'?'Revisión alta':a.priority==='medium'?'Revisión media':'Investigación pendiente'}
     </span>
    </summary>
    <div className="nara-sales__detail">
     <form method="post" action="/api/admin/nara-sales/archive" className="nara-sales__archive-form">
      <input type="hidden" name="account_id" value={a.id}/>
      <input type="hidden" name="vista" value={view}/>
      <input type="hidden" name="filtro" value={filter}/>
      <button type="submit" name="action" value={view==='archivadas'?'restore':'archive'}>
       {view==='archivadas'?'Restaurar empresa a activas':'Archivar empresa'}
      </button>
      <small>Se conserva el expediente y todos sus contactos.</small>
     </form>
     {a.researchContact?
      <div className="nara-sales__brief">
       <strong>Primer contacto sugerido para investigar</strong>
       <p>{a.researchContact.full_name||'Canal departamental sin responsable identificado'} · {CONTACT_ROLE_LABELS[a.researchContact.suggestion.role]}</p>
       <p>Posible propuesta: {salesAngleForReview(a.focus)}.</p>
       <small>Selección orientativa por área y nombre disponible; no verifica cargo, interés ni permiso para enviar correos.</small>
      </div>:
      <div className="nara-sales__brief"><strong>Antes de ofrecer una demostración</strong>
       <p>{salesAngleForReview('missing')}.</p>
      </div>}
     {a.next_step&&<p><strong>Próximo paso registrado:</strong> {a.next_step}</p>}
     <ul>{a.contacts.map(c=><li key={c.id}>
      <div className="nara-sales__contact-main">
       <strong>{c.full_name||'Canal corporativo sin persona identificada'}</strong>
       <span>{c.email||c.phone||'Dato no disponible'}</span>
      </div>
      <div className="nara-sales__contact-meta">
       <span>{CONTACT_ROLE_LABELS[c.suggestion.role]}</span>
       <small>{c.department||(
        c.suggestion.evidence==='email_alias'?'Área sugerida por el alias del correo':'Cargo no identificado'
       )} · {c.suggestion.evidence==='published_department'?'Área anotada (vigencia y origen por verificar)':
       c.suggestion.evidence==='email_alias'?'Inferencia; requiere revisión':'Sin evidencia de cargo'}</small>
       {c.sourceUrl&&<a href={c.sourceUrl} target="_blank" rel="noopener noreferrer">Fuente pública</a>}
      </div>
     </li>)}</ul>
    </div>
   </details>)}
   {totalPages>1&&<nav className="nara-sales__pager" aria-label="Páginas de empresas">
    {pageNumber>1&&<Link href={pageUrl(pageNumber-1)}>Anterior</Link>}
    <span>Página {pageNumber} de {totalPages}</span>
    {pageNumber<totalPages&&<Link href={pageUrl(pageNumber+1)}>Siguiente</Link>}
   </nav>}
  </section>
 </main>;
}
