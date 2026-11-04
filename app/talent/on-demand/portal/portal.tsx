'use client';
import {useEffect,useRef,useState,type FormEvent} from 'react';
import styles from './portal.module.css';
import EvaluationPanel from './evaluation-panel';
import publishedPositions from '../../../../lib/position-curricula/published.json';

type Account={id:string;company_name:string;contact_name:string;contact_email:string};
type TalentRequest={id:string;position_title:string;service:'headhunting_success'|'talent_per_use';status:string;confidentiality:string;openings:number;submitted_at:string;target_at:string|null;brief:Record<string,string>};
type Quote={id:string;request_id:string;model:string;percentage:number|null;amount_cents:number|null;currency:string;delivery_days:number;target_profiles_min:number;target_profiles_max:number;replacement_guarantee_days:number;special_terms:string;state:string;quote_hash:string};
type Profile={id:string;request_id:string;display_code:string;professional_summary:string;match_score:number|null;competency_summary:Record<string,unknown>};
type Feedback={id:string;profile_id:string;decision:string;note:string};
type Event={id:string;request_id:string;event_type:string;detail:string;created_at:string};
type Interview={id:string;request_id:string;profile_id:string;provider:string;meeting_url:string;start_at:string;end_at:string;status:string};
type TestPayment={request_id:string;purpose:string;net_cents:number;tax_cents:number|null;total_cents:number|null;currency:string;status:string;paid_at:string|null};
type PortalData={account:Account|null;requests:TalentRequest[];quotes:Quote[];profiles:Profile[];feedback:Feedback[];events:Event[];interviews:Interview[];payments:TestPayment[];testPaymentEnabled:boolean;paymentMode:'none'|'test'|'live'};
const empty:PortalData={account:null,requests:[],quotes:[],profiles:[],feedback:[],events:[],interviews:[],payments:[],testPaymentEnabled:false,paymentMode:'none'};
const fieldGroups=[
 {title:'Perfil y condiciones',items:[['department','Departamento'],['seniority','Nivel jerárquico'],['reason','Motivo de la vacante'],['employmentType','Tipo de contrato'],['workMode','Presencial, híbrido o remoto'],['location','Ubicación'],['schedule','Horario'],['benefits','Prestaciones'],['bonuses','Bonos y comisiones']]},
 {title:'Responsabilidades y evaluación',items:[['responsibilities','Responsabilidades y actividades *'],['requirements','Requisitos indispensables *'],['competencies','Competencias esperadas *'],['tools','Herramientas y tecnologías'],['yearsExperience','Experiencia requerida'],['industryExperience','Industrias relevantes'],['languages','Idiomas'],['certifications','Estudios y certificaciones']]},
 {title:'Cultura, impacto y equipo',items:[['culture','Cultura y estilo de liderazgo'],['reportingLine','A quién reportará'],['teamSize','Personas a cargo'],['success30','Resultados esperados a 30 días'],['success60','Resultados esperados a 60 días'],['success90','Resultados esperados a 90 días']]},
 {title:'Entrevistas, confidencialidad y búsqueda',items:[['interviewProcess','Etapas y entrevistadores'],['decisionMaker','Responsable de la decisión'],['idealStart','Fecha ideal de ingreso'],['urgency','Urgencia y costo de vacante'],['pastSearch','Intentos anteriores de reclutamiento'],['targetCompanies','Industrias o empresas objetivo'],['restrictedCompanies','Restricciones de acercamiento'],['confidentialInstructions','Instrucciones de confidencialidad'],['other','Otras observaciones']]},
] as const;
const accountFields=[['companyName','Nombre comercial *'],['legalName','Razón social *'],['taxId','RFC / identificador fiscal'],['industry','Industria'],['companySize','Tamaño de la empresa'],['website','Sitio web'],['country','País'],['city','Ciudad'],['contactName','Responsable *'],['contactTitle','Puesto del responsable'],['contactEmail','Correo de cuenta verificado *'],['contactPhone','Teléfono']] as const;
const statuses:Record<string,string>={submitted:'Solicitud recibida',reviewing:'En revisión',quoted:'Propuesta disponible',payment_pending:'Esperando pago verificado',accepted:'Servicio autorizado',sourcing:'En búsqueda',shortlist:'Perfiles presentados',interviews:'Entrevistas',hired:'Contratación registrada',closed:'Concluido',canceled:'Cancelado'};
const formatDate=(value:string)=>new Date(value).toLocaleDateString('es-MX',{day:'numeric',month:'short',year:'numeric'});
const currency=(cents:number)=>new Intl.NumberFormat('es-MX',{style:'currency',currency:'MXN'}).format(cents/100);

export default function Portal(){
 const [data,setData]=useState<PortalData>(empty),[loading,setLoading]=useState(true),[busy,setBusy]=useState(false);
 const [error,setError]=useState(''),[success,setSuccess]=useState('');
 const [mode,setMode]=useState<'headhunting_success'|'talent_per_use'>('headhunting_success');
 const keyRef=useRef<string>('');
 async function refresh(){
  const result=await fetch('/api/talent/on-demand',{cache:'no-store',credentials:'same-origin'});
  const body=await result.json();if(!result.ok)throw Error(body.code??'UNAVAILABLE');
  setData(body as PortalData);
 }
 useEffect(()=>{let live=true;fetch('/api/talent/on-demand',{cache:'no-store'}).then(async r=>{const body=await r.json();if(!r.ok)throw Error(body.code);if(live)setData(body);}).catch(()=>{if(live)setError('No fue posible cargar Talent. Verifica la configuración del servicio.');}).finally(()=>{if(live)setLoading(false);});return()=>{live=false;};},[]);
 async function send(payload:Record<string,unknown>,successMessage:string){
  if(busy)return false;
  setBusy(true);setError('');setSuccess('');
  try{
   const result=await fetch('/api/talent/on-demand',{method:'POST',headers:{'Content-Type':'application/json'},credentials:'same-origin',body:JSON.stringify(payload)});
   const body=await result.json();
   if(!result.ok)throw Error(body.code??'UNAVAILABLE');
   await refresh();setSuccess(successMessage);return true;
  }catch(e){setError('No se pudo guardar el cambio: '+(e instanceof Error?e.message:'UNAVAILABLE')+'. No se realizó ningún cobro.');return false;}
  finally{setBusy(false);}
 }
 async function openCheckout(requestId:string,mode:'test'|'live'){
  if(busy)return;setBusy(true);setError('');setSuccess('');
  try{
   const result=await fetch(mode==='live'?'/api/talent/on-demand/payments/live/checkout':'/api/talent/on-demand/payments/checkout',{method:'POST',
    credentials:'same-origin',headers:{'Content-Type':'application/json'},
    body:JSON.stringify({requestId})});
   const json=await result.json();
   if(!result.ok)throw Error(json.code??'CHECKOUT_UNAVAILABLE');
   const target=new URL(String(json.url));
   if(json.mode!==mode||target.protocol!=='https:'||target.hostname!=='checkout.stripe.com')
    throw Error('UNTRUSTED_PAYMENT_URL');
   window.location.assign(target.href);
  }catch(e){setError('No se pudo abrir el Checkout de Stripe: '+(e instanceof Error?e.message:'UNAVAILABLE'));}
  finally{setBusy(false);}
 }
 async function register(event:FormEvent<HTMLFormElement>){
  event.preventDefault();const form=new FormData(event.currentTarget);
  const payload:Record<string,unknown>={action:'register',authorized:form.get('authorized')==='on',privacyAccepted:form.get('privacyAccepted')==='on'};
  for(const [key] of accountFields)payload[key]=String(form.get(key)??'').trim();
  await send(payload,'Cuenta empresarial registrada. Ya puedes solicitar una búsqueda o evaluación.');
 }
 async function requestService(event:FormEvent<HTMLFormElement>){
  event.preventDefault();const form=new FormData(event.currentTarget);
  const brief:Record<string,string>={};
  for(const group of fieldGroups)for(const [key] of group.items)brief[key]=String(form.get(key)??'').trim();
  if(!keyRef.current)keyRef.current=crypto.randomUUID();
  const saved=await send({
   action:'request',requestKey:keyRef.current,service:mode,
   positionTitle:String(form.get('positionTitle')??''),openings:Number(form.get('openings')),
   confidentiality:String(form.get('confidentiality')??'confidential'),
   salaryMin:Number(form.get('salaryMin')),salaryMax:Number(form.get('salaryMax')),
   brief,introAccepted:form.get('introAccepted')==='on',
  },'Solicitud recibida. Revisaremos su viabilidad antes de ofrecer condiciones comerciales.');
  if(saved)keyRef.current='';
 }
 async function feedback(event:FormEvent<HTMLFormElement>,requestId:string,profileId:string){
  event.preventDefault();const form=new FormData(event.currentTarget);
  await send({action:'feedback',requestId,profileId,decision:String(form.get('decision')),note:String(form.get('note')??'')},'Tu respuesta quedó registrada para nuestro equipo.');
 }
 return <main className={styles.page} aria-busy={busy||loading}>
  <header className={styles.header}>
   <p className={styles.eyebrow}>GARCILOGA TALENT · PORTAL PARA EMPRESAS</p>
   <h1>Tu talento, tus decisiones.</h1>
   <p className={styles.muted}>Headhunting gestionado por Garciloga y servicios Talent por uso, sin contratar la suite completa. Para suscripciones empresariales utiliza el acceso habitual de Talent.</p>
  </header>
  {error&&<p role="alert" className={styles.alert}>{error}</p>}
  {success&&<p role="status" className={styles.ok}>{success}</p>}
  {loading?<p>Cargando tu expediente…</p>:!data.account?
   <section className={styles.card}><h2>01 · Registra tu empresa</h2>
    <p className={styles.muted}>Este registro no crea una suscripción. Solo la persona autorizada podrá consultar las vacantes y candidatos de esta cuenta.</p>
    <form onSubmit={register}><div className={styles.fields}>{accountFields.map(([key,label])=>
     <label key={key}>{label}<input name={key} maxLength={254} type={key==='contactEmail'?'email':'text'} required={['companyName','legalName','contactName','contactEmail'].includes(key)} defaultValue={key==='country'?'México':''}/></label>)}</div>
     <p className={styles.check}><input type="checkbox" name="authorized" required/> Declaro que tengo autoridad para solicitar y contratar servicios en nombre de esta empresa.</p>
     <p className={styles.check}><input type="checkbox" name="privacyAccepted" required/> He leído el <a href="/privacy" target="_blank" rel="noreferrer">Aviso de privacidad</a> y acepto el tratamiento de los datos proporcionados.</p>
     <div className={styles.actions}><button className={styles.primary} disabled={busy}>Crear cuenta empresarial</button></div>
    </form>
   </section>:
   <>
    <section className={styles.card}><div className={styles.meta}><h2>{data.account.company_name}</h2><span className={styles.tag}>Cuenta On Demand</span></div>
     <p className={styles.muted}>Responsable: {data.account.contact_name} · {data.account.contact_email}. La cuenta no desbloquea módulos ni implica cargos automáticos.</p>
    </section>
    <section className={styles.card}><h2>02 · Nueva solicitud</h2>
     <p className={styles.muted}>Puedes mantener hasta dos solicitudes activas. Cada vacante tiene expediente, propuesta, seguimiento y condiciones independientes.</p>
     <form onSubmit={requestService}>
      <div className={styles.fields}>
       <label className={styles.full}>¿Qué servicio necesitas?<select value={mode} onChange={e=>setMode(e.target.value as typeof mode)}>
        <option value="headhunting_success">HeadHunting On Demand · honorarios al contratar</option>
        {data.paymentMode!=='none'&&<option value="talent_per_use">Talent On Demand · evaluación y herramientas por uso</option>}
       </select></label>
       <label>Posición del catálogo Garciloga *<select name="positionTitle" required>
        {publishedPositions.map(p=><option key={p.key} value={p.title}>{p.title}</option>)}
       </select></label>
       <label>Expediente de contratación<select name="openings" defaultValue="1"><option value="1">1 vacante</option></select></label>
       <p className={styles.muted}>Puedes abrir hasta dos vacantes independientes en esta cuenta. Cada contratación genera su propio compromiso y honorarios.</p>
       <label>Confidencialidad<select name="confidentiality" defaultValue="confidential"><option value="public">Se puede identificar la empresa</option><option value="confidential">Confidencial</option><option value="strict">Estrictamente reservada</option></select></label>
       <label>Sueldo bruto mensual mínimo (MXN) *<input type="number" name="salaryMin" min="0" max="50000000" defaultValue="25000" required/></label>
       <label>Sueldo bruto mensual máximo (MXN) *<input type="number" name="salaryMax" min="0" max="50000000" defaultValue="45000" required/></label>
      </div>
      {fieldGroups.map(group=><details className={styles.details} key={group.title} open={group.title==='Responsabilidades y evaluación'}>
       <summary>{group.title}</summary><div className={styles.fields}>{group.items.map(([key,label])=>
        <label key={key}>{label}<textarea name={key} maxLength={2000} minLength={['responsibilities','requirements'].includes(key)?10:undefined} required={['responsibilities','requirements','competencies'].includes(key)} placeholder="Describe criterios observables y condiciones específicas…" rows={2}/></label>)}</div>
      </details>)}
      <p className={styles.check}><input type="checkbox" name="introAccepted" required/> Autorizo el análisis de viabilidad de esta solicitud. Entiendo que la búsqueda inicia después de que Garciloga confirma el inicio operativo, una vez aceptadas la cotización, alcance y condiciones de servicio; no existe compromiso de contratación garantizada.</p>
      <div className={styles.actions}><button className={styles.primary} disabled={busy||data.requests.filter(r=>!['closed','canceled'].includes(r.status)).length>=2}>Enviar solicitud para evaluación</button></div>
      {mode==='headhunting_success'?<p className={styles.muted}>Sin anticipo. El objetivo de 3–5 perfiles en 30 días se confirma por vacante viable en la orden aceptada; los honorarios se devengan según el contrato cuando ocurre la contratación verificada.</p>:<p className={styles.muted}>El precio de Talent por uso se presenta antes de activar evaluaciones o herramientas. Esta solicitud no habilita funcionalidades de pago ni genera cargos.</p>}
     </form>
    </section>
    <section className={styles.section}><h2 className={styles.sectionTitle}>Mis solicitudes ({data.requests.length})</h2>
     {!data.requests.length&&<p className={styles.muted}>Todavía no hay búsquedas registradas.</p>}
     {data.requests.map(item=>{
      const quote=data.quotes.find(q=>q.request_id===item.id);
      const profiles=data.profiles.filter(p=>p.request_id===item.id);
      return <article className={styles.card} key={item.id}>
       <div className={styles.meta}><h2>{item.position_title}</h2><span className={styles.tag}>{statuses[item.status]??item.status}</span></div>
       <p className={styles.muted}>{item.service==='headhunting_success'?'HeadHunting por éxito':'Talent por uso'} · {item.openings} plaza(s) · Enviada el {formatDate(item.submitted_at)} · {item.confidentiality==='public'?'Pública':'Confidencial'}</p>
       {item.target_at&&<p><strong>Fecha objetivo de entrega:</strong> {formatDate(item.target_at)}</p>}
       {quote&&<div className={styles.profile}>
        <strong>Propuesta comercial · {quote.state==='accepted'?'Aceptada':'Revisar y aceptar'}</strong>
        <p>{quote.model==='success_percentage'?quote.percentage+'% sobre sueldo bruto anual, sujeto a contrato':currency(quote.amount_cents??0)+' por servicio contratado, antes de impuestos'}</p>
        <p>{quote.target_profiles_min}–{quote.target_profiles_max} perfiles · {quote.delivery_days} días de entrega · {quote.replacement_guarantee_days} días de garantía de reposición, según alcance</p>
        {quote.special_terms&&<p>{quote.special_terms}</p>}
        {quote.state==='offered'&&<form onSubmit={e=>{e.preventDefault();void send({action:'accept_quote',requestId:item.id,quoteId:quote.id,quoteHash:quote.quote_hash,agreed:true},item.service==='headhunting_success'?'Orden aceptada; Garciloga confirmará el inicio operativo del compromiso de 30 días.':'Se aceptó la cotización. El servicio se activará después de validar el pago.');}}>
         <p className={styles.check}><input type="checkbox" required/> Cuento con autorización para aceptar estos honorarios y las condiciones especiales, además de los <a target="_blank" rel="noreferrer" href="/terms">Términos del servicio</a>.</p>
         <button className={styles.primary} disabled={busy}>Aceptar cotización y activar servicio</button>
        </form>}
       </div>}
       {data.paymentMode!=='none'&&(['payment_pending','hired'].includes(item.status))&&
        <div className={styles.profile}>
         <strong>{data.paymentMode==='live'?'Pago seguro con Stripe · Servicio por uso / contratación':'Stripe Test · Servicio por uso / contratación'}</strong>
         <p className={styles.muted}>{data.paymentMode==='live'?'Se realizará un cargo real únicamente si confirmas el pago en Stripe. Impuestos calculados por Stripe. El CFDI se tramita por separado.':'Solo transacciones de prueba. Ningún pago real ni CFDI se emite desde esta opción.'}</p>
         {data.payments.find(p=>p.request_id===item.id)?.status==='paid'?
          <p>{data.paymentMode==='live'?'Pago verificado':'Pago de prueba verificado'}. {(()=>{
           const payment=data.payments.find(p=>p.request_id===item.id);
           return payment?.total_cents!=null&&payment.tax_cents!=null
            ?'Importe neto: '+currency(payment.net_cents)+' · impuestos: '+currency(payment.tax_cents)+' · total: '+currency(payment.total_cents)
            :'Impuestos pendientes de confirmación de Stripe.';
          })()} La factura fiscal y conciliación comercial requieren revisión.</p>:
          <button type="button" className={styles.secondary} disabled={busy}
           onClick={()=>void openCheckout(item.id,data.paymentMode==='live'?'live':'test')}>{data.paymentMode==='live'?'Revisar condiciones y pagar con Stripe':'Revisar y pagar en Stripe Test'}</button>}
        </div>}
       {item.service==='talent_per_use'&&quote?.state==='accepted'&&
        <EvaluationPanel requestId={item.id} paid={data.payments.some(p=>p.request_id===item.id&&p.status==='paid')}/>}
       {profiles.length>0&&<div className={styles.section}><h3>Perfiles autorizados ({profiles.length})</h3>
        {profiles.map(p=><div className={styles.profile} key={p.id}>
         <div className={styles.meta}><strong>{p.display_code}</strong><span className={styles.tag}>{p.match_score===null?'Evaluación pendiente':p.match_score+'% de ajuste ponderado'}</span></div>
         <p>{p.professional_summary}</p>
         {Array.isArray(p.competency_summary?.items)&&<details className={styles.details}>
          <summary>Ver mapa de competencias y evidencias</summary>
          <ul>{p.competency_summary.items.map((r:{name:string;weight:number;score:number;evidence:string},i:number)=><li key={i}>
           <strong>{r.name}:</strong> {r.score}/100 · Peso {r.weight}% — {r.evidence}
          </li>)}</ul>
         </details>}
         {data.interviews.filter(e=>e.profile_id===p.id&&e.request_id===item.id&&e.status==='scheduled').map(e=>
          <section key={e.id} className={styles.profile} aria-label="Entrevista agendada">
           <p><strong>Entrevista confirmada</strong> · {e.provider==='google_meet'?'Google Meet':e.provider==='microsoft_teams'?'Microsoft Teams':'Zoom'}</p>
           <p>{new Date(e.start_at).toLocaleString('es-MX',{dateStyle:'medium',timeStyle:'short'})} a {new Date(e.end_at).toLocaleTimeString('es-MX',{timeStyle:'short'})}</p>
           <a href={e.meeting_url} target="_blank" rel="noopener noreferrer">Unirme a la reunión</a>
          </section>)}
         <form className={styles.fields} onSubmit={event=>{void feedback(event,item.id,p.id);}}>
          <label>Acción solicitada<select name="decision"><option value="interview">Solicitar entrevista</option><option value="advance">Continuar evaluación</option><option value="decline">Descartar con motivo</option></select></label>
          <label>Observaciones<textarea name="note" maxLength={2000} rows={2}/></label>
          <div><button className={styles.secondary} disabled={busy}>Enviar respuesta</button></div>
         </form>
         {data.feedback.filter(f=>f.profile_id===p.id).map(f=><p className={styles.muted} key={f.id}>Respuesta registrada: {f.decision}{f.note?' · '+f.note:''}</p>)}
        </div>)}
       </div>}
       <details className={styles.details}><summary>Historial de seguimiento</summary>
        {data.events.filter(e=>e.request_id===item.id).map(e=><p className={styles.muted} key={e.id}>{formatDate(e.created_at)} · {e.detail}</p>)}
       </details>
      </article>;
     })}
    </section>
   </>}
 </main>;
}