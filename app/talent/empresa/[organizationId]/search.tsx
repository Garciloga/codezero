'use client';
import LocalizedClient from "../../../components/localization/client";
import {useEffect,useMemo,useRef,useState,type FormEvent} from 'react';
import Link from 'next/link';
import published from '../../../../lib/position-curricula/published.json';
import styles from './search.module.css';
import TalentCaseDetails from './case-details';
import { Button, Checkbox, Select, TextArea, TextField } from "../../../ui";
type Service='evaluation'|'presentation'|'both';
type RequestRow={id:string;position_title:string;service_kind:Service;openings:number;status:string;created_at:string;quote_terms:string|null;quoted_fee_cents:number|null;quoted_currency:string|null;quoted_fee_model:string|null};
const modes:Record<Service,string>={evaluation:'Evaluación de talento reclutado por Garciloga',presentation:'Búsqueda y presentación de shortlist',both:'Headhunting integral · búsqueda, evaluación y presentación'};
const statuses:Record<string,string>={requested:'En revisión',quoted:'Cotización emitida',approved:'Servicio autorizado',in_progress:'Búsqueda en proceso',shortlist_ready:'Candidatos presentados',completed:'Concluido',rejected:'No aceptado',canceled:'Cancelado'};
const lines=(s:string)=>[...new Set(s.split('\n').map(x=>x.trim()).filter(Boolean))].slice(0,40);
export default function EnterpriseSearch({organizationId,organizationName}:{organizationId:string;organizationName:string}){
 const [rows,setRows]=useState<RequestRow[]>([]);
 const [shortlists,setShortlists]=useState<Record<string,{linkId:string;name:string;skills:string[];evidence:{kind:string;title:string;summary:string;source:string}[]}[]>>({});
 const [billing,setBilling]=useState<Record<string,{state:string;netCents:number;taxCents:number|null;totalCents:number|null}>>({});
 const [loading,setLoading]=useState(true),[busy,setBusy]=useState(false),[error,setError]=useState('');
 const [search,setSearch]=useState(''),[program,setProgram]=useState(''),[service,setService]=useState<Service>('both');
 const [saved,setSaved]=useState<string|null>(null);
 const last=useRef<{fingerprint:string;key:string}|null>(null);
 const endpoint='/api/talent/empresa/'+organizationId+'/requests';
 useEffect(()=>{let active=true;
  fetch(endpoint,{cache:'no-store'}).then(async response=>{const result=await response.json();if(!response.ok)throw Error(result.code??'UNAVAILABLE');if(active){setRows(result.requests??[]);setShortlists(result.shortlists??{});setBilling(result.billing??{});}})
   .catch(()=>{if(active)setError('No se pudo cargar el historial de solicitudes. Puede faltar la migración de Talent para empresas.');})
   .finally(()=>{if(active)setLoading(false);});
  return()=>{active=false;};
 },[endpoint]);
 const positions=useMemo(()=>published.filter(p=>(p.title+' '+p.key).toLowerCase().includes(search.toLowerCase())),[search]);
 async function submit(event:FormEvent<HTMLFormElement>){
  event.preventDefault();if(busy||!program)return;
  const form=new FormData(event.currentTarget),pick=(k:string)=>String(form.get(k)??'').trim();
  const selected=published.find(p=>p.key===program);if(!selected)return;
  const request={
   positionKey:selected.key,service,openings:Number(pick('openings')),
   requirements:lines(pick('requirements')),competencies:lines(pick('competencies')),
   responsibilities:lines(pick('responsibilities')),observableCriteria:lines(pick('observableCriteria')),
  };
  const fingerprint=JSON.stringify(request);
  const idempotent=last.current?.fingerprint===fingerprint?last.current:{fingerprint,key:crypto.randomUUID()};
  last.current=idempotent;
  setBusy(true);setError('');setSaved(null);
  try{
   const result=await fetch(endpoint,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({...request,requestKey:idempotent.key})});
   const response=await result.json();
   if(!result.ok)throw Error(response.code??'UNAVAILABLE');
   setSaved(response.id);last.current=null;
   setRows(previous=>[{id:response.id,position_title:selected.title,service_kind:service,openings:request.openings,status:'requested',created_at:new Date().toISOString(),quote_terms:null,quoted_fee_cents:null,quoted_currency:null,quoted_fee_model:null},...previous.filter(r=>r.id!==response.id)]);
  }catch(e){
   const code=e instanceof Error?e.message:'UNAVAILABLE';
   setError(code==='TALENT_FORBIDDEN'?'Solo los administradores de esta empresa pueden solicitar el servicio.':code==='RATE_LIMITED'?'Has alcanzado el límite de solicitudes.':code==='TALENT_IDEMPOTENCY_CONFLICT'?'El registro cambió durante un reintento; vuelve a crear una solicitud.':'No se pudo confirmar la solicitud. Revisa el estado antes de volver a enviarla.');
  }finally{setBusy(false);}
 }
 async function acceptQuote(id:string){
  if(busy)return;
  setBusy(true);setError('');
  try{
   const res=await fetch(endpoint,{method:'POST',headers:{'Content-Type':'application/json'},
    body:JSON.stringify({action:'accept_quote',requestId:id,confirmed:true})});
   const body=await res.json();
   if(!res.ok)throw Error(body.code??'UNAVAILABLE');
   setRows(previous=>previous.map(item=>item.id===id?{...item,status:'approved'}:item));
  }catch{setError('No se confirmó la aceptación. Revisa la solicitud y vuelve a intentarlo.');}
  finally{setBusy(false);}
 }
 return <LocalizedClient><main className={styles.page} aria-busy={busy||loading}>
  <header className={styles.hero}><p className={styles.eyebrow}>GARCILOGA TALENT · EMPRESAS</p><h1>Solicita talento especializado.</h1>
   <p>Empresa: <strong>{organizationName}</strong>. Selecciona una de las posiciones que cubre Garciloga y contrata nuestro servicio. El headhunting, filtros, entrevistas y presentación los realiza personalmente Garciloga. No existe directorio de personas ni registro espontáneo.</p>
   <div className={styles.steps}><span>01 · Posición</span><span>02 · Solicitud</span><span>03 · Cotización y acuerdo</span><span>04 · Búsqueda privada</span><span>05 · Presentación autorizada</span></div>
  </header>
  <section className={styles.layout}>
   <section className={styles.card} aria-labelledby="catalogo">
    <h2 id="catalogo">Catálogo de posiciones</h2><p className={styles.muted}>Especialidades oficiales publicadas en Garciloga. No se muestran perfiles personales ni vacantes de terceros.</p>
    <TextField label="Buscar posición" placeholder="Ej. Customer Success, Product Specialist" value={search} onChange={e=>setSearch(e)} />
    <div className={styles.roles}>{positions.map(p=><button className={program===p.key?styles.active:''} type="button" key={p.key} onClick={()=>{setProgram(p.key);setSaved(null);last.current=null;}} aria-pressed={program===p.key}>{p.title}</button>)}</div>
    {!positions.length&&<p>No hay posiciones coincidentes en el catálogo actual.</p>}
   </section>
   <section className={styles.card} aria-labelledby="solicitud">
    <h2 id="solicitud">Solicitar headhunting a Garciloga</h2>
    {error&&<p role="alert" className={styles.error}>{error}</p>}
    {saved&&<div className={styles.confirm} role="status"><h3>Solicitud registrada</h3><p>Tu solicitud llegará a la bandeja privada del CRM de Garciloga. El propietario revisará tus requisitos, realizará la cotización y definirá los honorarios antes de comenzar la búsqueda.</p><p>Referencia: <code>{saved}</code></p></div>}
    {saved&&<Button onClick={()=>{setSaved(null);last.current=null;}}>Nueva solicitud</Button>}
    <form onSubmit={submit}>
     <fieldset disabled={busy||!program||!!saved}>
      <TextField label="Posición solicitada" value={published.find(p=>p.key===program)?.title??'Selecciona una posición'} />
      <Select label="Servicio" value={String(service)} onChange={e=>setService(e as Service)} options={[{ id: String("both"), label: modes.both }, { id: String("presentation"), label: modes.presentation }, { id: String("evaluation"), label: modes.evaluation }]} />
      <TextField label="Número de contrataciones" name="openings" defaultValue="1" isRequired inputMode="numeric" />
      <TextArea label="Requisitos del puesto (uno por línea)" name="requirements" maxLength={12000} minLength={3} isRequired rows={3} />
      <TextArea label="Competencias esperadas (una por línea)" name="competencies" maxLength={12000} minLength={3} isRequired rows={3} />
      <TextArea label="Responsabilidades principales (una por línea)" name="responsibilities" maxLength={12000} minLength={3} isRequired rows={3} />
      <TextArea label="Criterios de evaluación (uno por línea)" name="observableCriteria" maxLength={12000} minLength={3} isRequired rows={3} />
      <p className={styles.muted}>La solicitud no implica contratación ni cargos automáticos. Garciloga te enviará una propuesta comercial. Los candidatos solo se presentan después de obtener su consentimiento específico.</p>
      <Button type="submit">{busy?'Registrando…':'Solicitar cotización'}</Button>
     </fieldset>
    </form>
   </section>
  </section>
  <section className={styles.footer}><h2>Mis solicitudes empresariales</h2>
   {loading?<p role="status">Consultando tu historial…</p>:!rows.length?<p>No hay solicitudes registradas todavía.</p>:
   <ul>{rows.map(r=><li key={r.id}><strong>{r.position_title}</strong> · {r.openings} contratación(es) · {statuses[r.status]??r.status} <small>{new Date(r.created_at).toLocaleDateString('es-MX')}</small>{r.quoted_fee_cents!=null&&<p><strong>Honorarios propuestos:</strong> {new Intl.NumberFormat('es-MX',{style:'currency',currency:r.quoted_currency??'MXN'}).format(r.quoted_fee_cents/100)} · {r.quoted_fee_model==='success'?'Al contratar':r.quoted_fee_model==='retainer'?'Anticipo':r.quoted_fee_model==='hybrid'?'Mixto':'Monto fijo'} · antes de impuestos.</p>}
    {r.quote_terms&&<p>Propuesta: {r.quote_terms}</p>}
    {billing[r.id]&&<section className={styles.confirm}>
      <h4>Factura de prueba con Stripe Tax</h4>
      <p><strong>Estado:</strong> {billing[r.id].state==='paid'?'Pagada en sandbox (no real)':billing[r.id].state==='open'?'Disponible para pagar en sandbox':billing[r.id].state==='draft'?'Borrador interno':billing[r.id].state==='preparing'?'En preparación':billing[r.id].state}</p>
      {billing[r.id].taxCents!=null&&<p>Impuestos calculados por Stripe: {new Intl.NumberFormat('es-MX',{style:'currency',currency:r.quoted_currency??'MXN'}).format((billing[r.id].taxCents??0)/100)}</p>}
      {billing[r.id].totalCents!=null&&<p>Total de prueba: {new Intl.NumberFormat('es-MX',{style:'currency',currency:r.quoted_currency??'MXN'}).format((billing[r.id].totalCents??0)/100)}</p>}
      {billing[r.id].state==='open'&&<a href={'/api/talent/empresa/'+organizationId+'/test-payment?requestId='+encodeURIComponent(r.id)} target="_blank" rel="noopener noreferrer">Abrir factura de prueba en Stripe</a>}
      <p><small>Pruebas únicamente. Ningún movimiento aquí confirma un cobro real ni genera CFDI.</small></p>
    </section>}
    {(shortlists[r.id]?.length??0)>0&&<section className={styles.confirm}>
     <h3>Personas presentadas por Garciloga</h3>
     <p>Estas personas aceptaron expresamente compartir sus habilidades con tu empresa. La disponibilidad puede cambiar si retiran su autorización.</p>
     <ul>{shortlists[r.id].map((candidate,index)=><li key={index}>
      <strong>{candidate.name}</strong><p>{candidate.skills.join(', ')}</p>
      {candidate.evidence.length>0&&<section aria-label="Evidencias revisadas">
       <h4>Entrevistas y evidencias compartidas con autorización</h4>
       <ul>{candidate.evidence.map((item,j)=><li key={j}>
        <strong>{item.title}</strong> · {item.kind==='roleplay'?'Roleplay de práctica':item.kind==='assessment'?'Evaluación':'Entrevista'}
        <p>{item.summary}</p>
        {item.source==='talent06'&&<small>Simulación sintética, revisada por una persona; no predice desempeño laboral.</small>}
       </li>)}</ul>
      </section>}
      <p>Para entrevistas, evaluaciones y condiciones de contratación, contacta directamente a Garciloga. No se proporcionan datos personales de contacto. Las recomendaciones no toman decisiones automáticas de contratación.</p>
     </li>)}</ul>
    </section>}
    {['approved','in_progress','shortlist_ready','completed'].includes(r.status)&&
     <TalentCaseDetails organizationId={organizationId} requestId={r.id} shortlist={shortlists[r.id]??[]}/>}
    {r.status==='quoted'&&r.quote_terms&&r.quoted_fee_cents&&<form onSubmit={e=>{e.preventDefault();void acceptQuote(r.id);}}>
      <Checkbox isRequired>He leído y acepto expresamente la propuesta comercial y sus condiciones.</Checkbox>
      <Button type="submit" disabled={busy}>Aceptar propuesta comercial</Button>
    </form>}</li>)}</ul>}
   <p className={styles.muted}>El seguimiento del servicio y las shortlists autorizadas se coordinan directamente con Garciloga. Los candidatos invitados conservan control sobre sus datos y consentimiento.</p>
   <div className={styles.links}><Link href="/talent">Conocer el servicio Talent</Link></div>
  </section>
 </main></LocalizedClient>;
}
