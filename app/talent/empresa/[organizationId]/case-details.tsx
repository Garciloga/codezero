'use client';
import LocalizedClient from "../../../components/localization/client";
import {useCallback,useState,type FormEvent} from 'react';
import { Button, Checkbox, Select, TextArea } from "../../../ui";
type Shortlist={linkId:string;name:string;skills:string[]};
type Offer={id:string;link_id:string;job_title:string;salary_cents:number;currency:string;salary_period:string;proposed_start_date:string|null;guarantee_days:number;terms:string;status:string;candidate_decision:'pending'|'accepted'|'declined'};
type Hire={id:string;linkId:string|null;startDate:string;guaranteeEndAt:string|null;status:string;hiredAt:string};
type Feedback={id:string;link_id:string;decision:string;note:string;created_at:string};
type Followup={id:string;hireId:string;kind:string;summary:string;createdAt:string};
type Fee={id:string;kind:string;dueWhen:string;description:string;amountCents:number;currency:string;status:string};
type Invoice={id:string;milestoneId:string;mode:string;state:string;amountCents:number;currency:string;taxCents:number|null;totalCents:number|null;refundedCents:number;sentAt:string|null};
type Agreement={id:string;version:number;position_title:string;fee_cents:number;currency:string;fee_model:string;terms:string;terms_sha:string;status:string;proposed_at:string;resolved_at:string|null};
type State={offers:Offer[];hires:Hire[];feedback:Feedback[];followups:Followup[];fees:Fee[];invoices:Invoice[];agreements:Agreement[];requestStatus:string;closureKind:string|null;closedAt:string|null};
export default function TalentCaseDetails({organizationId,requestId,shortlist}:{organizationId:string;requestId:string;shortlist:Shortlist[]}){
 const [open,setOpen]=useState(false),[loading,setLoading]=useState(false),[busy,setBusy]=useState(false);
 const [data,setData]=useState<State|null>(null),[error,setError]=useState(''),[result,setResult]=useState('');
 const endpoint='/api/talent/empresa/'+encodeURIComponent(organizationId)+'/cases';
 const load=useCallback(async()=>{
  setLoading(true);setError('');
  try{
   const response=await fetch(endpoint+'?requestId='+encodeURIComponent(requestId),{cache:'no-store'});
   const body=await response.json();
   if(!response.ok)throw Error(body.code??'TALENT_UNAVAILABLE');
   setData(body as State);
  }catch{setError('No se pudo consultar el estado de tu servicio. Intenta nuevamente.');}
  finally{setLoading(false);}
 },[endpoint,requestId]);
 const post=async(payload:Record<string,unknown>)=>{
  if(busy)return;setBusy(true);setError('');setResult('');
  try{
   const response=await fetch(endpoint,{method:'POST',headers:{'Content-Type':'application/json'},
    body:JSON.stringify({requestId,...payload})});
   const body=await response.json();
   if(!response.ok)throw Error(body.code??'TALENT_UNAVAILABLE');
   setResult('Tu respuesta quedó registrada. Garciloga coordinará el siguiente paso.');
   await load();
  }catch(e){setError(e instanceof Error&&e.message==='TALENT_GUARANTEE_EXPIRED'?
   'La garantía de este caso ha vencido. Contacta directamente a Garciloga.':
   'No se pudo guardar la respuesta. Verifica el estado del proceso.');}
  finally{setBusy(false);}
 };
 const name=(id:string|null)=>id?shortlist.find(x=>x.linkId===id)?.name??'Candidato privado':'Candidato privado';
 const payment=(cents:number,code:string)=>new Intl.NumberFormat('es-MX',{style:'currency',currency:code}).format(Number(cents)/100);
 return <LocalizedClient><section style={{marginTop:18,padding:16,border:'1px solid #a3b8ae',borderRadius:16,display:'grid',gap:12}}>
  <Button variant="secondary" aria-expanded={open} onClick={()=>{setOpen(v=>!v);if(!open)void load();}}>
    {open?'Ocultar seguimiento':'Ver decisiones, ofertas, contratación y garantías'}
  </Button>
  {open&&<>
   <h3>Seguimiento empresarial del headhunting</h3>
   <p>Garciloga coordina personalmente la evaluación y presentación. Puedes solicitar entrevistas, informar tu decisión y autorizar ofertas, sin acceder a la información privada de contacto.</p>
   {loading&&<p role="status">Cargando expediente empresarial…</p>}
   {error&&<p role="alert">{error}</p>}{result&&<p role="status">{result}</p>}
   {data&&<>
    {data.requestStatus==='completed'&&<section className="card" aria-label="Resultado del encargo" style={{display:'grid',gap:8}}>
     <h4>Resultado final del servicio</h4>
     <p><strong>{data.closureKind==='filled'?'Todas las plazas cubiertas':
      data.closureKind==='partially_filled'?'Cobertura parcial':
      data.closureKind==='unfilled'?'Vacante cerrada sin contratación':
      data.closureKind==='evaluations_delivered'?'Evaluaciones entregadas':'Cierre registrado'}</strong></p>
     {data.closedAt&&<small>Fecha de cierre: {new Date(data.closedAt).toLocaleDateString('es-MX')}</small>}
     <p>Las garantías y los compromisos financieros vigentes se siguen administrando por separado.</p>
    </section>}
    {shortlist.length>0&&<section style={{display:'grid',gap:14}}>
     <h4>Decisiones sobre los candidatos presentados</h4>
     {shortlist.map(c=><form key={c.linkId} onSubmit={(event:FormEvent<HTMLFormElement>)=>{
      event.preventDefault();const f=new FormData(event.currentTarget);
      void post({action:'feedback',linkId:c.linkId,decision:String(f.get('decision')),note:String(f.get('note'))});
     }} style={{padding:14,border:'1px solid #b4c8bf',borderRadius:12,display:'grid',gap:10}}>
      <strong>{c.name}</strong>
      <Select label="Tu respuesta" name="decision" options={[{ id: "interview", label: "Solicitar entrevista con Garciloga" }, { id: "advance", label: "Solicitar siguiente filtro" }, { id: "request_details", label: "Solicitar más información" }, { id: "select", label: "Seleccionar como finalista" }, { id: "decline", label: "Descartar para este proceso" }]} />
      <TextArea label="Justificación y observaciones" name="note" maxLength={1500} minLength={8} placeholder="Qué necesitas confirmar o qué factores observaste" isRequired rows={3} />
      <Button variant="secondary" type="submit" disabled={busy}>Enviar decisión a Garciloga</Button>
     </form>)}
    </section>}
    {data.feedback.length>0&&<section>
     <h4>Historial de decisiones empresariales</h4>
     <ul>{data.feedback.map(x=><li key={x.id}><strong>{name(x.link_id)} · {x.decision}</strong>: {x.note} <small>{new Date(x.created_at).toLocaleDateString('es-MX')}</small></li>)}</ul>
    </section>}
    {data.offers.length>0&&<section style={{display:'grid',gap:12}}>
     <h4>Ofertas coordinadas por Garciloga</h4>
     {data.offers.map(x=><article key={x.id} style={{padding:14,border:'1px solid #b4c8bf',borderRadius:12,display:'grid',gap:8}}>
      <strong>{x.job_title} · {name(x.link_id)}</strong>
      <p>Remuneración propuesta: {payment(x.salary_cents,x.currency)} por {x.salary_period==='month'?'mes':'año'}.</p>
      <p>Fecha de inicio propuesta: {x.proposed_start_date??'Por acordar'}. Garantía: {x.guarantee_days} días.</p>
      <p>Condiciones: {x.terms}</p><p>Estado: <strong>{x.status}</strong></p>
       {['authorized','hired'].includes(x.status)&&<p>Respuesta privada del candidato: <strong>{x.candidate_decision==='accepted'?'Aceptó':x.candidate_decision==='declined'?'Rechazó':'Pendiente'}</strong></p>}
      {x.status==='presented'&&<div style={{display:'flex',gap:8,flexWrap:'wrap'}}>
       <Button disabled={busy} onClick={()=>void post({action:'authorize_offer',offerId:x.id,confirmed:true})}>
        Autorizar expresamente la oferta</Button>
       <form style={{display:'grid',gap:8,minWidth:'min(100%,240px)'}} onSubmit={(event:FormEvent<HTMLFormElement>)=>{
        event.preventDefault();const form=new FormData(event.currentTarget);
        void post({action:'decline_offer',offerId:x.id,confirmed:true,reason:String(form.get('reason')??'').trim()});
       }}>
        <TextArea label="Motivo de rechazo o punto a renegociar" name="reason" maxLength={2000} minLength={8} isRequired rows={2} />
        <Button variant="secondary" type="submit" disabled={busy}>Rechazar con motivo</Button>
       </form>
      </div>}
      {x.status==='authorized'&&<p>Autorización recibida. Garciloga confirmará personalmente la contratación cuando se cierre el acuerdo.</p>}
     </article>)}
    </section>}
    {data.agreements?.length>0&&<section style={{display:'grid',gap:12}}>
     <h4>Contrato y condiciones del servicio de Garciloga Talent</h4>
     <p>Estos términos regulan el servicio que contrata tu empresa con Garciloga, no el contrato laboral del candidato. La aceptación queda registrada en el expediente, pero no es una firma electrónica certificada.</p>
     {data.agreements.map((a,index)=><article key={a.id} style={{padding:14,border:'1px solid #b4c8bf',borderRadius:12,display:'grid',gap:10}}>
      <strong>Versión {a.version} · {a.status==='accepted'?'Aceptada':a.status==='declined'?'Rechazada':'Pendiente de tu decisión'}</strong>
      <p>Servicio: {a.position_title} · Honorarios: {payment(a.fee_cents,a.currency)} antes de impuestos · Modelo: {a.fee_model}</p>
      <p style={{whiteSpace:'pre-wrap'}}>{a.terms}</p>
      {a.resolved_at&&<p>Respuesta registrada: {new Date(a.resolved_at).toLocaleString('es-MX')}</p>}
      {a.status==='accepted'&&<p><a href={'/api/talent/empresa/'+encodeURIComponent(organizationId)+
       '/agreement?requestId='+encodeURIComponent(requestId)+'&agreementId='+encodeURIComponent(a.id)}>
       Descargar constancia de términos aceptados (TXT)</a></p>}
      {index===0&&a.status==='proposed'&&<form style={{display:'grid',gap:10}} onSubmit={(event:FormEvent<HTMLFormElement>)=>{
       event.preventDefault();const f=new FormData(event.currentTarget);
       void post({action:'accept_agreement',agreementId:a.id,termsSha:a.terms_sha,confirmed:f.get('confirmed')==='on'});
      }}>
       <Checkbox name="confirmed" isRequired>He leído y acepto expresamente estos términos en representación de mi empresa.</Checkbox>
       <Button type="submit" disabled={busy}>Aceptar condiciones de servicio</Button>
      </form>}
      {index===0&&a.status==='proposed'&&<form style={{display:'grid',gap:10}} onSubmit={(event:FormEvent<HTMLFormElement>)=>{
       event.preventDefault();const f=new FormData(event.currentTarget);
       void post({action:'decline_agreement',agreementId:a.id,termsSha:a.terms_sha,confirmed:true,note:String(f.get('note'))});
      }}>
       <TextArea label="Motivo para renegociar o rechazar" name="note" maxLength={2000} minLength={8} isRequired rows={3} />
       <Button variant="secondary" type="submit" disabled={busy}>Rechazar y solicitar nueva versión</Button>
      </form>}
     </article>)}
    </section>}
    {data.fees.length>0&&<section style={{display:'grid',gap:12}}>
     <h4>Honorarios del servicio y comprobantes de Stripe</h4>
     <p>Los importes siguientes son honorarios profesionales de Garciloga, no remuneración de los candidatos. Stripe calcula los impuestos conforme a la configuración fiscal aplicable. No se emiten CFDI desde esta vista.</p>
     {data.fees.map(fee=>{
      const invoice=data.invoices.find(inv=>inv.milestoneId===fee.id);
      return <article key={fee.id} style={{padding:14,border:'1px solid #b4c8bf',borderRadius:12,display:'grid',gap:8}}>
       <strong>{fee.description} · {payment(fee.amountCents,fee.currency)} antes de impuestos</strong>
       <p>Concepto: {fee.kind==='success'?'Por contratación':fee.kind==='retainer'?'Anticipo':fee.kind==='interim'?'Entrega intermedia':'Monto fijo'} · Estado: {fee.status}</p>
       {invoice&&<><p>Factura Stripe {invoice.mode==='test'?'de prueba':'real'} · Estado: <strong>{invoice.state}</strong>{invoice.sentAt?' · Notificada':''}</p>
        {invoice.taxCents!=null&&<p>Impuestos calculados por Stripe: {payment(invoice.taxCents,invoice.currency)}</p>}
        {invoice.totalCents!=null&&<p>Total: {payment(invoice.totalCents,invoice.currency)}</p>}
        {invoice.refundedCents>0&&<p>Reembolsado: {payment(invoice.refundedCents,invoice.currency)}</p>}
        {['open','payment_failed','paid'].includes(invoice.state)&&<a
         href={'/api/talent/empresa/'+encodeURIComponent(organizationId)+'/payment?invoiceId='+encodeURIComponent(invoice.id)}
         target="_blank" rel="noopener noreferrer">Abrir factura y comprobante en Stripe {invoice.mode==='test'?'TEST':'LIVE'}</a>}
        {invoice.mode==='test'&&<p><small>Entorno sandbox: no se realiza ningún movimiento bancario real.</small></p>}
       </>}
      </article>;
     })}
    </section>}
    {data.hires.length>0&&<section style={{display:'grid',gap:12}}>
     <h4>Incorporación, seguimiento y reemplazos</h4>
     {data.hires.map(h=><article key={h.id} style={{padding:14,border:'1px solid #b4c8bf',borderRadius:12,display:'grid',gap:10}}>
      <strong>{name(h.linkId)} · {h.status}</strong>
      <p>Fecha de inicio: {h.startDate}. Garantía vigente hasta: {h.guaranteeEndAt??'No contratada'}.</p>
      <form onSubmit={(event:FormEvent<HTMLFormElement>)=>{
       event.preventDefault();const f=new FormData(event.currentTarget);void post({action:'posthire_feedback',hireId:h.id,note:String(f.get('note'))});
      }} style={{display:'grid',gap:8}}>
       <TextArea label="Retroalimentación de incorporación" name="note" maxLength={2000} minLength={8} placeholder="Seguimiento de onboarding y primeros resultados" isRequired rows={2} />
       <Button variant="secondary" type="submit" disabled={busy}>Enviar seguimiento a Garciloga</Button>
      </form>
      {h.guaranteeEndAt&&h.guaranteeEndAt>=new Date().toISOString().slice(0,10)&&
       ['onboarding','active','exited'].includes(h.status)&&
       <form onSubmit={(event:FormEvent<HTMLFormElement>)=>{
        event.preventDefault();const f=new FormData(event.currentTarget);
        void post({action:'replacement',hireId:h.id,note:String(f.get('reason'))});
       }} style={{display:'grid',gap:8}}>
        <TextArea label="Solicitud de reemplazo dentro de la garantía" name="reason" maxLength={2000} minLength={8} placeholder="Razón específica y antecedentes que Garciloga debe revisar" isRequired rows={3} />
        <Button variant="secondary" type="submit" disabled={busy}>Solicitar evaluación de reemplazo</Button>
       </form>}
      {data.followups.filter(x=>x.hireId===h.id).map(x=><p key={x.id}>
       <strong>{x.kind}</strong> · {x.summary} <small>{new Date(x.createdAt).toLocaleDateString('es-MX')}</small>
      </p>)}
     </article>)}
    </section>}
    {!shortlist.length&&!data.offers.length&&!data.hires.length&&<p>Todavía no hay candidatos presentados. Garciloga registrará aquí los avances que puedan compartirse contigo.</p>}
   </>}
  </>}
 </section></LocalizedClient>;
}
