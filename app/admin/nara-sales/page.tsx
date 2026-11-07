import {notFound} from 'next/navigation';
import Link from 'next/link';
import {createAdminSupabase} from '../../../lib/admin';
import {operationsStaff} from '../../../lib/operations-server';
import {supportSession} from '../../../lib/support-session';
import {suggestContactRole,priorityForReview,CONTACT_ROLE_LABELS} from '../../../lib/nara/sales/contact-role-suggestions';
import {suggestResearchContact,focusForReview,salesAngleForReview} from '../../../lib/nara/sales/review-queue';
import './nara-sales.css';

export const dynamic='force-dynamic';
export const metadata={title:'Nara Sales · Prospectos',robots:{index:false,follow:false}};

type Contact= {id:string;full_name:string|null;email:string|null;phone:string|null};
type Account= {id:string;name:string;stage:string;source:string;next_step:string|null;crm_contacts:Contact[]};
type Activity= {account_id:string;metadata:Record<string,unknown>};
type Params= {filtro?:string};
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

/** Owner-only read model of Harkat. There are no mutating actions or outbound provider clients. */
export default async function NaraSalesPage({searchParams}:{searchParams?:Promise<Params>}){
 const staff=await operationsStaff();
 if(!staff||staff.profile.role!=='owner'||await supportSession())notFound();
 const admin=createAdminSupabase();
 const {data,error}=await admin.from('crm_accounts')
   .select('id,name,stage,source,next_step,crm_contacts(id,full_name,email,phone)')
   .eq('source','outbound').order('created_at',{ascending:false}).limit(500);
 if(error)throw Error('NARA_SALES_READ_UNAVAILABLE');
 const accounts=(data??[]) as Account[];
 const ids=accounts.map(a=>a.id);
 const notes:Activity[]=ids.length?await (async()=>{
  const result=await admin.from('crm_activities')
   .select('account_id,metadata').in('account_id',ids)
   .order('created_at',{ascending:false}).limit(5000);
  if(result.error)throw Error('NARA_SALES_EVIDENCE_UNAVAILABLE');
  return (result.data??[]) as Activity[];
 })():[];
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
 const visible=detailed.filter(a=>
  filter==='todos'||(filter==='prioritarios'&&a.priority!=='low')||
  (filter==='con_nombre'&&a.named>0)||(filter==='pendientes'&&a.named===0)||
  (filter==='direccion'&&a.focus==='leadership')||
  (filter==='rh'&&a.focus==='people_training')||
  (filter==='operaciones'&&a.focus==='operations')||
  (filter==='sin_candidato'&&a.focus==='missing'));
 const count=accounts.reduce((n,a)=>n+(a.crm_contacts?.length??0),0);
 const named=detailed.reduce((n,a)=>n+a.named,0);
 const high=detailed.filter(a=>a.priority==='high').length;
 return <main className="wrap nara-sales">
  <header className="nara-sales__header">
   <div>
    <p className="nara-sales__eyebrow">Garciloga / Privado del propietario</p>
    <h1>Nara Sales <span>Prospección</span></h1>
    <p>Contactos de Harkat agrupados por empresa. Las categorías son hipótesis para investigación, nunca cargos vigentes verificados ni autorización de contacto.</p>
   </div>
   <nav aria-label="Navegación">
    <Link href="/admin/crm">Abrir Harkat CRM</Link>
    <a href="/api/admin/nara-sales/export">Descargar contactos CSV</a>
   </nav>
  </header>
  <section className="nara-sales__metrics" aria-label="Estado de la investigación">
   <div><span>Empresas registradas</span><strong>{accounts.length}</strong></div>
   <div><span>Canales de contacto</span><strong>{count}</strong></div>
   <div><span>Registros con nombre</span><strong>{named}</strong></div>
   <div><span>Empresas prioritarias por revisar</span><strong>{high}</strong></div>
  </section>
  <p className="nara-sales__safety">Solo lectura · Envíos desactivados · Sin compra de créditos · Sin verificación de entregabilidad ni consentimiento.</p>
  <nav className="nara-sales__filters" aria-label="Filtrar investigación">
   {FILTERS.map(f=><Link key={f.value} aria-current={f.value===filter?'page':undefined}
     href={'/admin/nara-sales?filtro='+f.value}>{f.label}</Link>)}
  </nav>
  <section aria-label="Cuentas de prospección" className="nara-sales__accounts">
   <h2>{visible.length} empresas en esta vista</h2>
   {accounts.length===500&&<p>Mostrando un máximo de 500 empresas. Ampliar paginación si la cartera supera ese tamaño.</p>}
   {!visible.length&&<p>No hay empresas en este filtro.</p>}
   {visible.map(a=><details className="nara-sales__account" key={a.id}>
    <summary>
     <span className="nara-sales__company">{a.name}
      <small>{a.contacts.length} registros · {a.named} con nombre · {a.stage==='lead'?'Sin contactar':a.stage}</small>
     </span>
     <span className={'nara-sales__priority nara-sales__priority--'+a.priority}>
      {a.priority==='high'?'Revisión alta':a.priority==='medium'?'Revisión media':'Investigación pendiente'}
     </span>
    </summary>
    <div className="nara-sales__detail">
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
  </section>
 </main>;
}
