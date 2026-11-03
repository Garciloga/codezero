import Link from 'next/link';
import {notFound,redirect} from 'next/navigation';
import {revalidatePath} from 'next/cache';
import {createAdminSupabase} from '../../../../lib/admin';
import {operationsStaff} from '../../../../lib/operations-server';
import {supportSession} from '../../../../lib/support-session';
import {isUuid} from '../../../../lib/workspace-sandbox';
import {candidateInviteEligible,candidateShareEligible} from '../../../../lib/talent/employer-shortlists';
import type {Candidate} from '../../../../lib/talent/network/model.ts';
export const dynamic='force-dynamic';
export const metadata={robots:{index:false,follow:false},referrer:'no-referrer'};
const labels:Record<string,string>={requested:'Nueva solicitud',quoted:'Cotizada',approved:'Servicio aprobado',in_progress:'Búsqueda en curso',shortlist_ready:'Shortlist lista',completed:'Concluida',rejected:'Rechazada',canceled:'Cancelada'};
const next:Record<string,string[]>={requested:['quoted','rejected','canceled'],quoted:['rejected','canceled'],approved:['in_progress','canceled'],in_progress:['shortlist_ready','canceled'],shortlist_ready:['completed','in_progress','canceled'],completed:[],rejected:[],canceled:[]};
async function changeStatus(form:FormData){
 'use server';
 const staff=await operationsStaff();
 if(!staff||staff.profile.role!=='owner'||await supportSession())notFound();
 const id=String(form.get('requestId')??''),status=String(form.get('status')??'');
 const quote=String(form.get('quoteTerms')??'').trim(),note=String(form.get('ownerNotes')??'').trim();
 const feeInput=String(form.get('quoteFee')??'').trim(),currency=String(form.get('quoteCurrency')??'MXN');
 const feeModel=String(form.get('quoteFeeModel')??'fixed');
 const feeValid=/^\d{1,9}(?:\.\d{1,2})?$/.test(feeInput)&&Number(feeInput)>0;
 const feeCents=feeValid?Math.round(Number(feeInput)*100):null;
 if(status==='quoted'&&(!feeValid||!['MXN','USD'].includes(currency)||!['fixed','success','retainer','hybrid'].includes(feeModel)))
   redirect('/admin/crm/talent?result=invalid');
 if(!isUuid(id)||!labels[status]||quote.length>4000||note.length>4000)redirect('/admin/crm/talent?result=invalid');
 const admin=createAdminSupabase();
 const prior=await admin.from('talent_employer_requests').select('id,status,quote_terms,quoted_fee_cents,quoted_currency,quoted_fee_model').eq('id',id).maybeSingle();
 if(prior.error||!prior.data)redirect('/admin/crm/talent?result=failed');
 if(!next[prior.data.status]?.includes(status))redirect('/admin/crm/talent?result=invalid');
 if(status==='quoted'&&quote.length<10)redirect('/admin/crm/talent?result=invalid');
 if(status==='shortlist_ready'){
  const published=await admin.from('talent_employer_candidate_links').select('id,candidate_id')
   .eq('request_id',id).eq('consent_status','accepted').not('published_at','is',null).limit(100);
  if(published.error||!published.data?.length)redirect('/admin/crm/talent?result=invalid');
  const ids=published.data.map(x=>x.candidate_id);
  const candidates=await admin.from('talent_network_candidates').select('id,status,consents').in('id',ids);
  if(candidates.error||!candidates.data?.some(x=>candidateShareEligible(x as Candidate)))redirect('/admin/crm/talent?result=invalid');
 }
 const changed=await admin.from('talent_employer_requests').update({
  status,quote_terms:status==='quoted'?quote:prior.data.quote_terms,
  quoted_fee_cents:status==='quoted'?feeCents:prior.data.quoted_fee_cents,
  quoted_currency:status==='quoted'?currency:prior.data.quoted_currency,
  quoted_fee_model:status==='quoted'?feeModel:prior.data.quoted_fee_model,
  owner_notes:note||null,handled_by:staff.user.id,changed_by:staff.user.id,updated_at:new Date().toISOString()
 }).eq('id',id).eq('status',prior.data.status).select('id').maybeSingle();
 if(changed.error||!changed.data)redirect('/admin/crm/talent?result=failed');
 revalidatePath('/admin/crm/talent');
 redirect('/admin/crm/talent?result=saved');
}
type RequestRow={id:string;organization_id:string;requested_by:string;position_title:string;service_kind:string;openings:number;requirements:string[];competencies:string[];responsibilities:string[];observable_criteria:string[];status:string;quote_terms:string|null;quoted_fee_cents:number|null;quoted_currency:string|null;quoted_fee_model:string|null;owner_notes:string|null;created_at:string};
export default async function TalentRequestsInCrm({searchParams}:{searchParams:Promise<{result?:string;invite?:string;inviteUrl?:string;case?:string}>}){
 const staff=await operationsStaff();
 if(!staff||staff.profile.role!=='owner'||await supportSession())notFound();
 const admin=createAdminSupabase();
 const [requests,companies,people,links,candidates,evidence,billings]=await Promise.all([
  admin.from('talent_employer_requests').select('id,organization_id,requested_by,position_title,service_kind,openings,requirements,competencies,responsibilities,observable_criteria,status,quote_terms,quoted_fee_cents,quoted_currency,quoted_fee_model,owner_notes,created_at').order('created_at',{ascending:false}).limit(200),
  admin.from('organizations').select('id,name').limit(300),
  admin.from('profiles').select('id,full_name,email').limit(300),
  admin.from('talent_employer_candidate_links').select('id,request_id,candidate_id,consent_status,published_at,invite_expires_at,evidence_sharing_granted_at,evidence_sharing_revoked_at').order('created_at',{ascending:false}).limit(1000),
  admin.from('talent_network_candidates').select('id,display_name,skills,email_hash,status,consents').order('created_at',{ascending:false}).limit(2000),
  admin.from('talent_employer_case_evidence').select('id,request_id,link_id,kind,source,title,summary,share_approved,reviewed_at').order('created_at',{ascending:false}).limit(1500),
  process.env.TALENT_EMPLOYER_STRIPE_QA_ENABLED==='1'&&process.env.VERCEL_ENV!=='production'?admin.from('talent_employer_test_invoices').select('request_id,state,stripe_invoice_id,quoted_fee_cents,tax_cents,total_cents').order('created_at',{ascending:false}).limit(200):Promise.resolve({data:[],error:null}),
 ]);
 if(requests.error||companies.error||people.error||links.error||candidates.error||evidence.error||billings.error)throw Error('TALENT_EMPLOYER_CRM_UNAVAILABLE');
 const byOrg=new Map((companies.data??[]).map(o=>[o.id,o.name]));
 const byPerson=new Map((people.data??[]).map(p=>[p.id,p]));
 const byCandidate=new Map((candidates.data??[]).map(x=>[x.id,x as Candidate]));
 const byBilling=new Map((billings.data??[]).map(x=>[x.request_id,x]));
 const availableCandidates=(candidates.data??[]).filter(x=>candidateInviteEligible(x as Candidate));

 const {result}=await searchParams;
 return <main className="wrap"><header>
  <p><Link href="/admin/crm">CRM</Link> · <Link href="/admin/talent/sourcing">Sourcing privado</Link> · <Link href="/admin/crm/talent/operaciones">Mesa de headhunting 360°</Link></p>
  <h1>Solicitudes de Garciloga Talent</h1>
  <p>Área exclusiva del propietario. Las empresas solicitan un servicio; tú decides el alcance, los honorarios y el comienzo del headhunting. Una propuesta cotizada debe ser aceptada expresamente por la empresa antes de autorizar el servicio. Ninguna solicitud crea un cargo, candidato o vacante pública.</p></header>
  {result&&<p role="status">{result==='saved'?'Solicitud actualizada.':result==='audit_failed'?'Estado actualizado; falta registrar auditoría, revisar antes de avanzar.':result==='invited'?'Invitación privada creada. Envía el enlace personalmente.':result==='published'?'Candidato compartido con consentimiento vigente.':result==='unpublished'?'Publicación retirada.':result==='evidence_recorded'?'Evidencia registrada.':result==='evidence_shared'?'Resumen compartido.':result==='evidence_unshared'?'Resumen retirado.':result==='billing_draft'?'Borrador Stripe de prueba preparado.':result==='billing_open'?'Factura de prueba finalizada.':'No se pudo guardar la transición.'}</p>}
  {result==='invited'&&<section className="card"><h2>Enlace de invitación confidencial</h2><p>Envíalo tú personalmente. Este enlace funciona únicamente con la cuenta verificada de la persona seleccionada.</p><code style={{overflowWrap:'anywhere'}}>{(await searchParams).inviteUrl??'/talent/consentimiento?token='+encodeURIComponent((await searchParams).invite??'')}</code><p>Al salir de esta pantalla no volverá a mostrarse el token.</p></section>}
  <section className="card"><h2>Encargos recibidos · {requests.data?.length??0}</h2>
   {!requests.data?.length?<p>Todavía no hay solicitudes.</p>:
    <div style={{display:'grid',gap:18}}>{(requests.data as RequestRow[]).map(r=>{
     const person=byPerson.get(r.requested_by),options=next[r.status]??[];
     const caseLinks=(links.data??[]).filter(x=>x.request_id===r.id),billing=byBilling.get(r.id);
     return <article className="card" key={r.id} style={{minWidth:0,overflowWrap:'anywhere'}}>
      <p><strong>{r.position_title}</strong> · {labels[r.status]??r.status}</p>
      <p><small>Referencia: <code>{r.id}</code></small></p>
      <p><Link href={'/admin/crm/talent/operaciones?case='+encodeURIComponent(r.id)}>Administrar búsqueda, entrevistas, ofertas y seguimiento de esta solicitud</Link></p>
      <p><strong>Empresa:</strong> {byOrg.get(r.organization_id)??r.organization_id} · <strong>Contrataciones:</strong> {r.openings}</p>
      <p><strong>Solicitante:</strong> {person?.full_name??'Representante empresarial'}{person?.email?' · '+person.email:''}</p>
      <p><strong>Servicio:</strong> {r.service_kind==='both'?'Headhunting integral':r.service_kind==='evaluation'?'Evaluación':'Búsqueda y shortlist'}</p>
      <p><strong>Fecha:</strong> {new Date(r.created_at).toLocaleString('es-MX')}</p>
      <details><summary>Ver brief empresarial completo</summary>
       <h3>Requisitos</h3><ul>{r.requirements.map((v,i)=><li key={i}>{v}</li>)}</ul>
       <h3>Competencias</h3><ul>{r.competencies.map((v,i)=><li key={i}>{v}</li>)}</ul>
       <h3>Responsabilidades</h3><ul>{r.responsibilities.map((v,i)=><li key={i}>{v}</li>)}</ul>
       <h3>Criterios observables</h3><ul>{r.observable_criteria.map((v,i)=><li key={i}>{v}</li>)}</ul>
      </details>
      {r.quoted_fee_cents!=null&&<p><strong>Honorarios propuestos:</strong> {new Intl.NumberFormat('es-MX',{style:'currency',currency:r.quoted_currency??'MXN'}).format(r.quoted_fee_cents/100)} ({r.quoted_fee_model??'fixed'}; antes de impuestos, no es pago recibido)</p>}
      {r.quote_terms&&<p><strong>Propuesta:</strong> {r.quote_terms}</p>}
      {r.owner_notes&&<p><strong>Notas privadas:</strong> {r.owner_notes}</p>}
      {process.env.TALENT_EMPLOYER_STRIPE_QA_ENABLED==='1'&&process.env.VERCEL_ENV!=='production'&&
       ['approved','in_progress','shortlist_ready','completed'].includes(r.status)&&
       <section className="card" style={{display:'grid',gap:8}}>
        <h3>Facturación de prueba · Stripe Tax</h3>
        <p>No se utiliza la llave live, no se generan ingresos reales, no se emite CFDI. Stripe calcula los impuestos al finalizar el borrador.</p>
        {billing?<div>
         <p><strong>Estado:</strong> {billing.state} · <strong>Factura Stripe:</strong> {billing.stripe_invoice_id??'Pendiente de creación'}</p>
         {billing.tax_cents!=null&&<p>Impuestos reportados por Stripe: {new Intl.NumberFormat('es-MX',{style:'currency',currency:r.quoted_currency??'MXN'}).format(Number(billing.tax_cents)/100)}</p>}
         {billing.total_cents!=null&&<p>Total de prueba: {new Intl.NumberFormat('es-MX',{style:'currency',currency:r.quoted_currency??'MXN'}).format(Number(billing.total_cents)/100)}</p>}
         {billing.state==='draft'&&<form action="/api/admin/crm/talent/billing" method="post">
          <input type="hidden" name="requestId" value={r.id}/><input type="hidden" name="action" value="finalize"/>
          <button className="btn secondary">Finalizar factura Stripe de prueba con impuestos calculados</button>
         </form>}
         {billing.state==='preparing'&&<p>Estado en preparación: no reintentar para evitar duplicar una factura; revisar reconciliación QA.</p>}
        </div>:<form action="/api/admin/crm/talent/billing" method="post" style={{display:'grid',gap:8,maxWidth:590}}>
         <input type="hidden" name="requestId" value={r.id}/><input type="hidden" name="action" value="prepare"/>
         <label>Correo de facturación de prueba<input type="email" name="billingEmail" required maxLength={200}/></label>
         <label>Calle y número de facturación<input name="billingLine1" required minLength={5} maxLength={160}/></label>
         <label>Ciudad<input name="billingCity" required minLength={2} maxLength={90}/></label>
         <label>Estado<input name="billingState" required minLength={2} maxLength={90}/></label>
         <label>Código postal de México<input name="billingPostalCode" required pattern="[0-9]{5}" maxLength={5}/></label>
         <button className="btn secondary">Preparar borrador de factura en Stripe TEST</button>
        </form>}
       </section>}

      {['in_progress','shortlist_ready'].includes(r.status)&&<section style={{display:'grid',gap:12,marginTop:12}}>
        <h3>Mi búsqueda privada y shortlist</h3>
        <p>Primero selecciona una persona de tu Talent Network autorizada para contacto. Garciloga envía personalmente su invitación. Solo después de su autorización explícita podrás compartir su perfil.</p>
        <form action="/api/admin/crm/talent/candidates" method="post" style={{display:'grid',gap:8,maxWidth:600}}>
         <input type="hidden" name="requestId" value={r.id}/><input type="hidden" name="action" value="invite"/>
         <label>Candidato contactable<select name="candidateId" required defaultValue="">
          <option value="">Selecciona una persona</option>
          {availableCandidates.filter(c=>!caseLinks.some(l=>l.candidate_id===c.id)).map(c=><option key={c.id} value={c.id}>{c.display_name} · {(c.skills??[]).slice(0,3).join(', ')}</option>)}
         </select></label>
         <button className="btn" disabled={!availableCandidates.some(c=>!caseLinks.some(l=>l.candidate_id===c.id))}>Generar invitación privada</button>
        </form>
        {caseLinks.length>0&&<ul>{caseLinks.map(link=>{
         const c=byCandidate.get(link.candidate_id),eligible=candidateShareEligible(c);
         return <li key={link.id} style={{padding:12,border:'1px solid var(--line, #7775)',borderRadius:12}}>
          <strong>{c?.display_name??'Persona no disponible'}</strong>
          {' · '}{link.consent_status==='accepted'?'Autorización registrada':link.consent_status==='invited'?'Esperando decisión':link.consent_status==='declined'?'Rechazó':link.consent_status==='revoked'?'Retiró permiso':'Sin permiso'}
          {link.published_at&&<strong> · Publicado</strong>}
          {!eligible&&<small> · No disponible por consentimiento general o supresión</small>}
          {link.consent_status==='accepted'&&<form method="post" action="/api/admin/crm/talent/candidates" style={{marginTop:8}}>
           <input type="hidden" name="requestId" value={r.id}/><input type="hidden" name="linkId" value={link.id}/>
           <input type="hidden" name="action" value={link.published_at?'unpublish':'publish'}/>
           <button className="btn secondary" disabled={!link.published_at&&!eligible}>{link.published_at?'Retirar de shortlist':'Presentar a esta empresa'}</button>
          </form>}
         {link.consent_status==='accepted'&&<section style={{display:'grid',gap:10,marginTop:14}}>
           <h4>Expediente de entrevistas, evaluación y roleplay</h4>
           <p>Solo tus síntesis revisadas; los resultados no producen selección ni rechazo automático.</p>
           <form method="post" action="/api/admin/crm/talent/evidence" style={{display:'grid',gap:8}}>
            <input name="requestId" type="hidden" value={r.id}/>
            <input name="linkId" type="hidden" value={link.id}/>
            <input name="action" type="hidden" value="record"/>
            <label>Etapa<select name="kind"><option value="interview">Entrevista</option><option value="assessment">Evaluación</option><option value="roleplay">Roleplay</option></select></label>
            <label>Origen<select name="source" defaultValue="manual">
              <option value="manual">Observación humana de Garciloga</option>
              <option value="talent_interview">Entrevista completada en Talent</option>
              <option value="talent05">Evaluación oficial Talent05, validación humana</option>
              <option value="talent06">Roleplay Talent06 revisado</option>
            </select></label>
            <label>Aplicación Talent (para fuentes nativas)<input name="applicationId" placeholder="UUID, opcional si es manual" maxLength={36}/></label>
            <label>ID de evidencia nativa (para fuentes nativas)<input name="sourceId" placeholder="UUID, opcional si es manual" maxLength={36}/></label>
            <label>Título<input name="title" required minLength={3} maxLength={180} placeholder="Entrevista por competencias"/></label>
            <label>Síntesis profesional revisada<textarea name="summary" required minLength={12} maxLength={2400} rows={3} placeholder="Habilidades observables y conclusiones; nunca datos sensibles"/></label>
            <button className="btn secondary">Registrar evidencia privada</button>
           </form>
           {(evidence.data??[]).filter(e=>e.link_id===link.id).map(e=><article key={e.id} style={{borderTop:'1px solid #8885',paddingTop:8}}>
             <strong>{e.title}</strong> · {e.kind==='assessment'?'Evaluación':e.kind==='roleplay'?'Roleplay':'Entrevista'}
             <p>{e.summary}</p>
             <p><small>{e.source==='manual'?'Síntesis manual':e.source==='talent05'?'Fuente Talent05':e.source==='talent06'?'Fuente Talent06':'Fuente de entrevista'} · {e.share_approved?'Presentada':'Privada'}</small></p>
             <form method="post" action="/api/admin/crm/talent/evidence">
              <input type="hidden" name="requestId" value={r.id}/><input type="hidden" name="linkId" value={link.id}/>
              <input type="hidden" name="evidenceId" value={e.id}/>
              <input type="hidden" name="action" value={e.share_approved?'unshare':'share'}/>
              <button className="btn secondary" disabled={!e.share_approved&&(!eligible||!link.published_at||!link.evidence_sharing_granted_at||!!link.evidence_sharing_revoked_at)}>
               {e.share_approved?'Retirar resumen':'Compartir resumen autorizado'}
              </button>
             </form>
           </article>)}
           {!link.evidence_sharing_granted_at||link.evidence_sharing_revoked_at?<p><small>La persona debe autorizar expresamente el uso de sus evidencias desde su invitación privada.</small></p>:null}
         </section>}
         </li>;
        })}</ul>}
      </section>}
      {options.length>0&&<form action={changeStatus} style={{display:'grid',gap:10,maxWidth:650,marginTop:16}}>
       <input type="hidden" name="requestId" value={r.id}/>
       <label>Próxima etapa<select name="status" required>{options.map(s=><option key={s} value={s}>{labels[s]}</option>)}</select></label>
       {r.status==='requested'&&<>
        <label>Honorarios propuestos (antes de IVA)<input name="quoteFee" type="number" step="0.01" min="0.01" max="999999999"/></label>
        <label>Moneda<select name="quoteCurrency"><option value="MXN">MXN</option><option value="USD">USD</option></select></label>
        <label>Modelo comercial<select name="quoteFeeModel"><option value="fixed">Monto fijo</option><option value="success">Al contratar</option><option value="retainer">Anticipo / Retainer</option><option value="hybrid">Mixto</option></select></label>
        <label>Propuesta comercial (necesaria para cotizar)<textarea name="quoteTerms" maxLength={4000} rows={3} placeholder="Alcance, anticipo, hitos, impuestos que calcula Stripe, condiciones y vigencia"/></label>
       </>}
       <label>Nota privada del propietario<textarea name="ownerNotes" maxLength={4000} defaultValue={r.owner_notes??''} rows={2}/></label>
       <button className="btn" type="submit">Actualizar solicitud</button>
      </form>}
     </article>;
    })}</div>}
  </section>
  <p>Presenta candidatos únicamente mediante el proceso privado con consentimiento. La automatización de Stripe, impuestos e hitos queda fuera de esta entrega hasta su certificación.</p>
 </main>;
}
