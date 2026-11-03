'use client';
import {useEffect,useMemo,useRef,useState,type FormEvent} from 'react';
import Link from 'next/link';
import published from '../../../../lib/position-curricula/published.json';
import type {WorkspaceData} from '../../../../lib/talent/operations/ui-types';
import CandidateDirectory from './candidate-directory';
import styles from './search.module.css';
type Service='evaluation'|'presentation'|'both';
type Client=WorkspaceData['clients'][number];
const modes:Record<Service,string>={evaluation:'Evaluación especializada',presentation:'Presentación de talento',both:'Evaluación y presentación'};
const lines=(s:string)=>[...new Set(s.split('\n').map(x=>x.trim()).filter(Boolean))].slice(0,40);
export default function EnterpriseSearch({organizationId,canRequest}:{organizationId:string;canRequest:boolean}){
 const [data,setData]=useState<WorkspaceData|null>(null);
 const [loading,setLoading]=useState(true),[busy,setBusy]=useState(false),[error,setError]=useState('');
 const [search,setSearch]=useState(''),[program,setProgram]=useState(''),[client,setClient]=useState(''),[service,setService]=useState<Service>('both');
 const [saved,setSaved]=useState<string|null>(null);
 const last=useRef<{key:string;requestId:string;vacancyId:string}|null>(null);
 const endpoint='/api/talent/operations/'+organizationId;
 useEffect(()=>{let active=true;setLoading(true);
  fetch(endpoint,{cache:'no-store'}).then(async response=>{const result=await response.json();if(!response.ok)throw Error(result.code??'No disponible');if(active)setData(result as WorkspaceData);})
   .catch(()=>{if(active)setError('No pudimos consultar la configuración empresarial. Verifica tus permisos o acceso a Talent.');})
   .finally(()=>{if(active)setLoading(false);});
  return()=>{active=false;};
 },[endpoint]);
 const positions=useMemo(()=>published.filter(p=>(p.title+' '+p.key).toLowerCase().includes(search.toLowerCase())),[search]);
 const permitted=useMemo(()=>{if(!data)return [];return data.clients.filter((c:Client)=>c.status==='active'&&data.accounts.some(a=>a.id===c.crm_account_id&&a.can_operate));},[data]);
 async function submit(event:FormEvent<HTMLFormElement>){
  event.preventDefault();if(busy||!canRequest||!program||!client)return;
  const form=new FormData(event.currentTarget),pick=(k:string)=>String(form.get(k)??'').trim();
  const selected=published.find(p=>p.key===program),name=selected?.title;
  if(!name)return;
  const request={
   action:'vacancy',clientId:client,vacancyId:'',expectedVersion:0,requestId:'',operation:'create',
   payload:{
    title:name,openings:Number(pick('openings')),salary_min_cents:null,salary_max_cents:null,currency:'MXN',program_key:program,
    spec:{
     requirements:lines(pick('requirements')).concat(['Servicio solicitado: '+modes[service]]),
     competencies:lines(pick('competencies')),
     responsibilities:lines(pick('responsibilities')),
     observableCriteria:lines(pick('observableCriteria')),
    }
   }
  };
  const fingerprint=JSON.stringify(request),idempotent=last.current?.key===fingerprint?last.current:{key:fingerprint,vacancyId:crypto.randomUUID(),requestId:crypto.randomUUID()};
  last.current=idempotent;request.vacancyId=idempotent.vacancyId;request.requestId=idempotent.requestId;
  setBusy(true);setError('');setSaved(null);
  try{
   const result=await fetch(endpoint,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(request)});
   const response=await result.json();
   if(!result.ok)throw Error(response.code??'UNAVAILABLE');
   setSaved(idempotent.vacancyId);last.current=null;
  }catch(e){
   const code=e instanceof Error?e.message:'UNAVAILABLE';
   setError(code==='TALENT_FORBIDDEN'?'No tienes permiso para crear solicitudes para esta empresa.':code==='TALENT_DISABLED'?'El espacio de Talent está deshabilitado.':code==='TALENT_IDEMPOTENCY_CONFLICT'?'La solicitud ya está registrada; revisa Operaciones antes de reenviarla.':'No se pudo registrar. No hemos confirmado la solicitud; revisa el estado o reintenta.');
  }finally{setBusy(false);}
 }
 return <main className={styles.page} aria-busy={busy||loading}>
  <header className={styles.hero}><p className={styles.eyebrow}>GARCILOGA TALENT · EMPRESAS</p><h1>Encuentra talento por especialidad.</h1><p>Busca entre los puestos del catálogo Garciloga y solicita un proceso privado de evaluación, selección o presentación. Garciloga coordina las invitaciones y revisiones humanas.</p><div className={styles.steps}><span>01 · Especialidad</span><span>02 · Solicitud empresarial</span><span>03 · Consentimiento</span><span>04 · Evaluación y presentación</span></div></header>
  <section className={styles.layout}>
   <section className={styles.card} aria-labelledby="catalogo">
    <h2 id="catalogo">Catálogo de posiciones</h2><p className={styles.muted}>Solo posiciones publicadas oficialmente. No se muestran vacantes ni personas sin autorización.</p>
    <label>Buscar especialidad<input type="search" value={search} onChange={e=>setSearch(e.target.value)} placeholder="Ej. Customer Success, Product Specialist"/></label>
    <div className={styles.roles}>{positions.map(p=><button className={program===p.key?styles.active:''} type="button" key={p.key} onClick={()=>{setProgram(p.key);setSaved(null);last.current=null;}} aria-pressed={program===p.key}>{p.title}</button>)}</div>
    {!positions.length&&<p>No hay posiciones coincidentes en el catálogo actual.</p>}
    <p className={styles.muted}>El matching con personas reales y sus evidencias es privado y solo se realiza sobre perfiles autorizados. No se crea una postulación pública.</p>
   </section>
   <section className={styles.card} aria-labelledby="solicitud">
    <h2 id="solicitud">Solicitar talento especializado</h2>
    {loading?<p role="status">Consultando empresas autorizadas…</p>:null}
    {error&&<p role="alert" className={styles.error}>{error}</p>}
    {saved?<div className={styles.confirm} role="status"><h3>Solicitud privada registrada</h3><p>La solicitud quedó como borrador de posición para revisión empresarial. No se publicó una vacante ni se compartió información de candidatos.</p><p>Referencia: <code>{saved}</code></p><Link href={'/talent/operaciones/'+organizationId}>Revisar y autorizar en Operaciones</Link><p>Después de autorizar y publicar el proceso privado, vuelve aquí para solicitar perfiles del directorio.</p><p>Después de validar competencias, Garciloga solicitará consentimiento específico para evaluar y presentar candidatos; la Hiring Room gestiona la presentación final.</p></div>:null}
    {saved&&<button type="button" className={styles.primary} onClick={()=>{setSaved(null);last.current=null;}}>Nueva solicitud</button>}
    <form onSubmit={submit}>
     <fieldset disabled={!canRequest||busy||loading||!permitted.length||!program||!!saved}>
      <label>Empresa o cuenta cliente autorizada<select value={client} required onChange={e=>{setClient(e.target.value);setSaved(null);last.current=null;}}><option value="">Selecciona un cliente</option>{permitted.map(c=><option value={c.id} key={c.id}>{c.name}</option>)}</select></label>
      <label>Posición del catálogo<input value={published.find(p=>p.key===program)?.title??'Selecciona una posición'} readOnly/></label>
      <label>Servicio solicitado<select value={service} onChange={e=>setService(e.target.value as Service)}><option value="both">{modes.both}</option><option value="evaluation">{modes.evaluation}</option><option value="presentation">{modes.presentation}</option></select></label>
      <label>Personas requeridas<input type="number" name="openings" min="1" max="500" defaultValue="1" required/></label>
      <label>Requisitos del puesto (uno por línea)<textarea name="requirements" required minLength={3} maxLength={12000} rows={3} placeholder="Experiencia y condiciones relevantes para el puesto"/></label>
      <label>Competencias por evaluar (una por línea)<textarea name="competencies" required minLength={3} maxLength={12000} rows={3} placeholder="Competencias técnicas y comportamentales observables"/></label>
      <label>Responsabilidades (una por línea)<textarea name="responsibilities" required minLength={3} maxLength={12000} rows={3} placeholder="Resultados y responsabilidades esperadas"/></label>
      <label>Criterios observables de evaluación (uno por línea)<textarea name="observableCriteria" required minLength={3} maxLength={12000} rows={3} placeholder="Cómo se evaluará con casos, entrevistas o roleplay"/></label>
      <p className={styles.muted}>Este envío crea una solicitud privada en el CRM Talent. No autoriza contactar personas, compartir expedientes ni emitir cobros.</p>
      <button type="submit" className={styles.primary}>{busy?'Registrando…':'Registrar solicitud privada'}</button>
     </fieldset>
    </form>
    {!canRequest&&<p>Tu rol permite consultar el catálogo, pero las solicitudes deben registrarlas los responsables autorizados de Talent.</p>}
    {!loading&&!permitted.length&&<p>Necesitas una cuenta cliente de Talent activa y permisos de operación en CRM. Configúrala en <Link href={'/talent/operaciones/'+organizationId}>Operaciones</Link>.</p>}
   </section>
  </section>
  <CandidateDirectory organizationId={organizationId} program={program} clientId={client} service={service} canRequest={canRequest}/>
  <section className={styles.footer}><h2>¿Qué sucede después?</h2><ol><li>Un responsable revisa la solicitud y los criterios del puesto oficial.</li><li>Garciloga identifica perfiles participantes y solicita el consentimiento para este proceso.</li><li>Solo se evalúan evidencias autorizadas. Las decisiones finales son humanas.</li><li>La presentación y cualquier oferta pasan por Hiring Room con permisos por empresa, vacante y candidato.</li></ol><div className={styles.links}><Link href={'/talent/'+organizationId+'/assessment'}>Interview OS y evaluaciones</Link><Link href={'/talent/'+organizationId+'/hiring'}>Hiring Room</Link></div></section>
 </main>;
}
