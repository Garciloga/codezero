'use client';
import {useEffect,useRef,useState,type FormEvent} from 'react';
import Link from 'next/link';
import published from '../../../lib/position-curricula/published.json';
import {OD_BRIEF_FIELDS,type OnDemandMode} from '../../../lib/talent/on-demand';

type Account={id:string;company_name:string;legal_name:string;tax_id:string;industry:string;company_size:string;website:string;contact_name:string;contact_role:string;contact_email:string;contact_phone:string};
type Case={id:string;modality:OnDemandMode;position_title:string;openings:number;status:string;quote_terms:string|null;quoted_fee_cents:number|null;quoted_currency:string|null;quoted_fee_model:string|null;quote_version:number;accepted_at:string|null;deadline_at:string|null;created_at:string};
type InterviewPreference={request_id:string;platform:string;meeting_url:string;time_zone:string;availability:string;interviewers:string;notes:string;updated_at:string};
const labels:Record<string,string>={requested:'Recibida · pendiente de revisión',quoted:'Cotización lista para revisar',approved:'Propuesta aceptada',in_progress:'Búsqueda en curso',shortlist_ready:'Perfiles disponibles',hired:'Contratación reportada',completed:'Concluida',rejected:'No aceptada',canceled:'Cancelada'};
const money=(amount:number,currency:string)=>new Intl.NumberFormat('es-MX',{style:'currency',currency:currency==='USD'?'USD':'MXN'}).format(amount);
const accountFields=[
 ['companyName','Nombre comercial','company_name'],
 ['legalName','Razón social','legal_name'],
 ['taxId','RFC o identificación fiscal','tax_id'],
 ['industry','Industria','industry'],
 ['companySize','Tamaño de la empresa','company_size'],
 ['website','Sitio web (https://...)','website'],
 ['contactName','Nombre del responsable','contact_name'],
 ['contactRole','Cargo del responsable','contact_role'],
 ['contactPhone','Teléfono de contacto','contact_phone']
] as const;
const endpoint='/api/talent/on-demand';
export default function OnDemandWorkspace(){
 const [account,setAccount]=useState<Account|null>(null);
 const [requests,setRequests]=useState<Case[]>([]);
 const [interviewPrefs,setInterviewPrefs]=useState<Record<string,InterviewPreference>>({});
 const [loading,setLoading]=useState(true),[busy,setBusy]=useState(false);
 const [editing,setEditing]=useState(false),[error,setError]=useState(''),[notice,setNotice]=useState('');
 const [modality,setModality]=useState<OnDemandMode>('headhunting');
 const [position,setPosition]=useState(published[0]?.key??'');
 const [confirmed,setConfirmed]=useState<Record<string,boolean>>({});
 const keyRef=useRef<{fingerprint:string;id:string}|null>(null);
 async function refreshInterviews(){
  const res=await fetch('/api/talent/on-demand/interviews',{cache:'no-store',credentials:'same-origin'});
  if(!res.ok)return;
  const json=await res.json() as {preferences?:InterviewPreference[]};
  setInterviewPrefs(Object.fromEntries((json.preferences??[]).map(x=>[x.request_id,x])));
 }
 useEffect(()=>{void refreshInterviews().catch(()=>{});},[]);
 async function saveInterview(event:FormEvent<HTMLFormElement>,requestId:string){
  event.preventDefault();if(busy)return;
  const form=new FormData(event.currentTarget);
  const payload={requestId,platform:String(form.get('platform')??'google_meet'),
   meetingUrl:String(form.get('meetingUrl')??''),timeZone:String(form.get('timeZone')??'America/Mexico_City'),
   availability:String(form.get('availability')??''),interviewers:String(form.get('interviewers')??''),
   notes:String(form.get('notes')??'')};
  setBusy(true);setError('');setNotice('');
  try{
   const res=await fetch('/api/talent/on-demand/interviews',{method:'POST',credentials:'same-origin',
    headers:{'Content-Type':'application/json'},body:JSON.stringify(payload)});
   if(!res.ok)throw Error('INTERVIEW_UNAVAILABLE');
   await refreshInterviews();
   setNotice('Preferencias de entrevista registradas para coordinar contigo. Aún no es una cita confirmada.');
  }catch{setError('No se pudieron guardar las preferencias de entrevista. Verifica el enlace seguro y los horarios.');}
  finally{setBusy(false);}
 }
 async function refresh(){
  const res=await fetch(endpoint,{cache:'no-store',credentials:'same-origin'});
  const body=await res.json();
  if(!res.ok)throw Error(body.code??'TALENT_UNAVAILABLE');
  setAccount(body.account??null);
  setRequests(body.requests??[]);
 }
 useEffect(()=>{let mounted=true;
  fetch(endpoint,{cache:'no-store',credentials:'same-origin'}).then(async res=>{
   const body=await res.json();if(!res.ok)throw Error(body.code??'TALENT_UNAVAILABLE');
   if(mounted){setAccount(body.account??null);setRequests(body.requests??[]);}
  }).catch(()=>{if(mounted)setError('No pudimos cargar tus solicitudes. Confirma que Talent On Demand esté activado y su base de datos preparada.');})
   .finally(()=>{if(mounted)setLoading(false);});return()=>{mounted=false;};
 },[]);
 const post=async(body:unknown)=>{
  const res=await fetch(endpoint,{method:'POST',headers:{'Content-Type':'application/json'},
   credentials:'same-origin',body:JSON.stringify(body)});
  const json=await res.json();
  if(!res.ok)throw Error(json.code??'TALENT_UNAVAILABLE');
  return json;
 };
 async function saveAccount(event:FormEvent<HTMLFormElement>){
  event.preventDefault();if(busy)return;
  const data=new FormData(event.currentTarget),details:Record<string,string>={};
  for(const [field] of accountFields)details[field]=String(data.get(field)??'').trim();
  setBusy(true);setError('');setNotice('');
  try{await post({action:'account',details});await refresh();setEditing(false);setNotice('Información empresarial guardada.');}
  catch{setError('No se pudo guardar la empresa. Revisa los campos y los datos fiscales.');}
  finally{setBusy(false);}
 }
 async function submitRequest(event:FormEvent<HTMLFormElement>){
  event.preventDefault();if(busy||!position)return;
  const formEl=event.currentTarget;
  const form=new FormData(formEl);
  const brief:Record<string,string>={};
  for(const [field] of OD_BRIEF_FIELDS)brief[field]=String(form.get(field)??'').trim();
  const details={
   modality,positionKey:position,openings:Number(form.get('openings')??1),
   confidentiality:String(form.get('confidentiality')??'confidential'),
   salaryMin:Number(form.get('salaryMin')??0),salaryMax:Number(form.get('salaryMax')??0),
   currency:String(form.get('currency')??'MXN'),brief
  };
  const fingerprint=JSON.stringify(details);
  const previous=keyRef.current?.fingerprint===fingerprint?keyRef.current:{fingerprint,id:crypto.randomUUID()};
  keyRef.current=previous;
  setBusy(true);setError('');setNotice('');
  try{await post({action:'request',details:{...details,requestKey:previous.id}});
   keyRef.current=null;await refresh();setNotice('Solicitud registrada. Garciloga revisará viabilidad y honorarios antes de iniciar el servicio.');
   formEl.reset();
  }catch(e){
   const code=e instanceof Error?e.message:'TALENT_UNAVAILABLE';
   setError(code==='IDEMPOTENCY_CONFLICT'?'El envío cambió. Vuelve a cargar el expediente.':
    code==='INVALID_BRIEF'?'Completa requisitos, competencias, responsabilidades, entrevistas y salario válidos.':
    code==='TALENT_UNAVAILABLE'?'La solicitud no se confirmó. Puede que ya tengas dos búsquedas activas; revisa tu historial.':
    'No pudimos registrar la solicitud. Revisa tu historial antes de reintentar.');
  }finally{setBusy(false);}
 }
 async function cancelRequest(row:Case){
  if(busy)return;
  setBusy(true);setError('');setNotice('');
  try{await post({action:'cancel',requestId:row.id});await refresh();
   setNotice('Solicitud cancelada antes de formalizar el contrato.');}
  catch{setError('No se pudo cancelar. Si ya existe una orden aceptada, solicita el cierre directamente a Garciloga.');}
  finally{setBusy(false);}
 }
 async function acceptQuote(row:Case){
  if(!confirmed[row.id]||busy)return;
  setBusy(true);setError('');setNotice('');
  try{await post({action:'accept_quote',requestId:row.id,version:row.quote_version,confirmed:true});
   await refresh();setConfirmed(old=>({...old,[row.id]:false}));
   setNotice('Propuesta aceptada. Tu expediente registra la fecha y el compromiso aplicable.');}
  catch{setError('La cotización cambió o ya no está disponible. Vuelve a revisar sus condiciones.');}
  finally{setBusy(false);}
 }
 if(loading)return <main className="wrap"><h1>Garciloga Talent · On Demand</h1><p role="status">Cargando tu cuenta…</p></main>;
 return <main className="wrap" style={{maxWidth:1280,paddingBlock:24}}>
  <header className="card" style={{marginBottom:18}}>
   <p className="muted">GARCILOGA TALENT · EMPRESAS</p>
   <h1>Talent On Demand</h1>
   <p>Headhunting por contratación exitosa o herramientas de evaluación por proyecto, sin suscripción a toda la suite. Las propuestas y los precios se confirman antes del servicio.</p>
   <p><Link href="/garciloga-talent">Conocer Talent</Link> · <Link href="/talent/planes">Talent Empresarial</Link></p>
  </header>
  {error&&<div className="card" role="alert"><p>{error}</p><button type="button" onClick={()=>setError('')}>Cerrar aviso</button></div>}
  {notice&&<div className="card" role="status"><p>{notice}</p></div>}
  <section className="card" style={{marginBottom:18}}>
   <h2>1 · Tu empresa</h2>
   {account&&!editing?<><p><strong>{account.company_name}</strong> · {account.contact_name} ({account.contact_email})</p>
    <button className="btn secondary" type="button" onClick={()=>setEditing(true)}>Actualizar datos</button></>:
   <form onSubmit={saveAccount} className="grid">
    <p>La cuenta empresarial no requiere comprar Academia, Prisma ni una suscripción Talent.</p>
    <div className="grid" style={{gridTemplateColumns:'repeat(auto-fit,minmax(220px,1fr))',gap:12}}>
     {accountFields.map(([key,label,column])=><label key={key}><strong>{label}</strong>
      <input name={key} defaultValue={account?.[column]??''} type={key==='website'?'url':'text'}
       required={['companyName','contactName','contactRole'].includes(key)} maxLength={250} disabled={busy}/></label>)}
    </div>
    <p className="muted">Debes tener facultades para contratar el servicio y usar datos empresariales verídicos.</p>
    <div><button className="btn accent" type="submit" disabled={busy}>{busy?'Guardando…':'Guardar empresa'}</button>
    {account&&<button type="button" className="btn secondary" disabled={busy} onClick={()=>setEditing(false)}>Cancelar</button>}</div>
   </form>}
  </section>
  {account&&<section className="card" style={{marginBottom:18}}>
   <h2>2 · Solicitar una vacante</h2>
   <p className="muted">Hasta dos búsquedas activas por cuenta. Cada vacante cuenta con su propio expediente, propuesta y condiciones.</p>
   <form onSubmit={submitRequest} className="grid">
    <fieldset disabled={busy} style={{border:0,padding:0,margin:0,display:'grid',gap:14}}>
     <label><strong>Modalidad</strong>
      <select value={modality} onChange={e=>setModality(e.target.value as OnDemandMode)}>
       <option value="headhunting">HeadHunting On Demand · Garciloga busca y evalúa</option>
       <option value="talent_on_demand">Talent On Demand · evaluación y herramientas por uso</option>
      </select>
     </label>
     <label><strong>Posición del catálogo</strong>
      <select value={position} onChange={e=>setPosition(e.target.value)} required>
       {published.map(p=><option key={p.key} value={p.key}>{p.title}</option>)}
      </select>
     </label>
     <div className="grid" style={{gridTemplateColumns:'repeat(auto-fit,minmax(180px,1fr))',gap:12}}>
      <label><strong>Contrataciones</strong><input name="openings" type="number" min="1" max="2" defaultValue="1" required/></label>
      <label><strong>Confidencialidad</strong><select name="confidentiality" defaultValue="confidential">
       <option value="public">No confidencial</option><option value="confidential">Confidencial</option>
       <option value="strict">Estrictamente reservada</option>
      </select></label>
      <label><strong>Sueldo mensual mínimo (bruto)</strong><input name="salaryMin" type="number" min="1" defaultValue="20000" required/></label>
      <label><strong>Sueldo mensual máximo (bruto)</strong><input name="salaryMax" type="number" min="1" defaultValue="40000" required/></label>
      <label><strong>Moneda</strong><select name="currency"><option>MXN</option><option>USD</option></select></label>
     </div>
     <details open><summary><strong>Funciones, competencias y proceso de entrevistas</strong></summary>
      <div className="grid" style={{marginTop:12,gap:12}}>
       {OD_BRIEF_FIELDS.filter(([field])=>['department','seniority','reason','employmentType','workMode','location','schedule','responsibilities','requirements','competencies','interviews'].includes(field)).map(([key,label])=>
        <label key={key}><strong>{label}</strong><textarea name={key} rows={2} maxLength={1500}
         required={['requirements','responsibilities','competencies','interviews'].includes(key)}
         placeholder="Describe los criterios observables y las necesidades reales de la vacante."/></label>)}
      </div>
     </details>
     <details><summary><strong>Condiciones, cultura, objetivos y privacidad</strong></summary>
      <div className="grid" style={{marginTop:12,gap:12}}>
       {OD_BRIEF_FIELDS.filter(([field])=>!['department','seniority','reason','employmentType','workMode','location','schedule','responsibilities','requirements','competencies','interviews'].includes(field)).map(([key,label])=>
        <label key={key}><strong>{label}</strong><textarea name={key} rows={2} maxLength={1500}/></label>)}
      </div>
     </details>
     <p>El envío es una solicitud de cotización. Garciloga revisa viabilidad, contrato y honorarios; no se inicia el plazo de 30 días ni se realiza ningún cobro al enviar.</p>
     <button type="submit" className="btn accent" disabled={busy}>{busy?'Enviando…':'Enviar solicitud de cotización'}</button>
    </fieldset>
   </form>
  </section>}
  {account&&<section className="card">
   <h2>3 · Mis solicitudes</h2>
   {!requests.length?<p>No tienes vacantes registradas.</p>:<div className="grid" style={{gap:14}}>
    {requests.map(row=><article className="card" key={row.id}>
     <p className="muted">{row.modality==='headhunting'?'HeadHunting On Demand':'Talent On Demand'} · {new Date(row.created_at).toLocaleDateString('es-MX')}</p>
     <h3>{row.position_title}</h3>
     <p>{row.openings} plaza(s) · <strong>{labels[row.status]??row.status}</strong></p>
     {row.deadline_at&&<p>Fecha objetivo para presentación de 3–5 perfiles: <strong>{new Date(row.deadline_at).toLocaleDateString('es-MX')}</strong>. No se garantiza contratación.</p>}
     {row.status==='quoted'&&row.quote_terms&&<div>
      <h4>Revisa la propuesta antes de contratar</h4>
      <p style={{whiteSpace:'pre-wrap'}}>{row.quote_terms}</p>
      {row.quoted_fee_cents!=null&&<p><strong>{money(row.quoted_fee_cents/100,row.quoted_currency??'MXN')}</strong> antes de impuestos ·
       {row.quoted_fee_model==='success'?' pago por contratación exitosa':' pago por servicio autorizado'}</p>}
      <label><input type="checkbox" checked={!!confirmed[row.id]} onChange={e=>setConfirmed(s=>({...s,[row.id]:e.target.checked}))}/>
       Tengo autoridad para contratar, revisé los honorarios y acepto estas condiciones.
      </label>
      <p><button type="button" className="btn accent" disabled={busy||!confirmed[row.id]} onClick={()=>void acceptQuote(row)}>Aceptar propuesta</button></p>
     </div>}
     {['requested','quoted'].includes(row.status)&&<p><button type="button" className="btn secondary" disabled={busy}
      onClick={()=>void cancelRequest(row)}>Cancelar solicitud sin contrato</button></p>}
     {row.status==='approved'&&<p>Tu solicitud quedó autorizada. Garciloga confirmará el inicio operativo.</p>}
     {row.status==='in_progress'&&<p>Garciloga está realizando la búsqueda o evaluación. Los perfiles se compartirán solo con consentimiento específico y verificado.</p>}
     {['approved','in_progress','shortlist_ready'].includes(row.status)&&
      <form key={row.id+'-'+(interviewPrefs[row.id]?.updated_at??'new')} className="grid"
       onSubmit={e=>void saveInterview(e,row.id)} style={{gap:9}}>
       <h4>Coordinar entrevistas</h4>
       <p className="muted">Comparte disponibilidad y plataforma. Garciloga confirmará cada sesión solo después de la autorización del candidato; guardar esto no reserva una cita.</p>
       <label>Plataforma preferida<select name="platform" defaultValue={interviewPrefs[row.id]?.platform??'google_meet'}>
        <option value="google_meet">Google Meet</option><option value="teams">Microsoft Teams</option>
        <option value="zoom">Zoom</option><option value="other">Otra plataforma</option>
       </select></label>
       <label>Enlace empresarial (opcional)<input type="url" name="meetingUrl" maxLength={600}
        defaultValue={interviewPrefs[row.id]?.meeting_url??''} placeholder="https://meet.google.com/..."/></label>
       <label>Zona horaria<input name="timeZone" maxLength={90} required defaultValue={interviewPrefs[row.id]?.time_zone??'America/Mexico_City'}/></label>
       <label>Horarios disponibles y fecha tentativa<textarea name="availability" minLength={10} maxLength={1200}
        rows={2} required defaultValue={interviewPrefs[row.id]?.availability??''}/></label>
       <label>Entrevistadores empresariales<textarea name="interviewers" minLength={2} maxLength={500}
        rows={2} required defaultValue={interviewPrefs[row.id]?.interviewers??''}/></label>
       <label>Indicaciones adicionales<textarea name="notes" maxLength={1500} rows={2}
        defaultValue={interviewPrefs[row.id]?.notes??''}/></label>
       <button className="btn secondary" type="submit" disabled={busy}>Guardar preferencias de entrevista</button>
      </form>}
    </article>)}
   </div>}
   <p className="muted">Este portal no permite buscar candidatos de forma pública. Garciloga controla las presentaciones y la privacidad de las personas.</p>
  </section>}
 </main>;
}
