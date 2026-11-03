import Link from 'next/link';
import {notFound,redirect} from 'next/navigation';
import {revalidatePath} from 'next/cache';
import {createAdminSupabase} from '../../../../lib/admin';
import {operationsStaff} from '../../../../lib/operations-server';
import {supportSession} from '../../../../lib/support-session';
import {isUuid} from '../../../../lib/workspace-sandbox';
export const dynamic='force-dynamic';
const labels:Record<string,string>={requested:'Nueva solicitud',quoted:'Cotizada',approved:'Servicio aprobado',in_progress:'Búsqueda en curso',shortlist_ready:'Shortlist lista',completed:'Concluida',rejected:'Rechazada',canceled:'Cancelada'};
const next:Record<string,string[]>={requested:['quoted','rejected','canceled'],quoted:['rejected','canceled'],approved:['in_progress','canceled'],in_progress:['shortlist_ready','canceled'],shortlist_ready:['completed','in_progress','canceled'],completed:[],rejected:[],canceled:[]};
async function changeStatus(form:FormData){
 'use server';
 const staff=await operationsStaff();
 if(!staff||staff.profile.role!=='owner'||await supportSession())notFound();
 const id=String(form.get('requestId')??''),status=String(form.get('status')??'');
 const quote=String(form.get('quoteTerms')??'').trim(),note=String(form.get('ownerNotes')??'').trim();
 if(!isUuid(id)||!labels[status]||quote.length>4000||note.length>4000)redirect('/admin/crm/talent?result=invalid');
 const admin=createAdminSupabase();
 const prior=await admin.from('talent_employer_requests').select('id,status,quote_terms').eq('id',id).maybeSingle();
 if(prior.error||!prior.data)redirect('/admin/crm/talent?result=failed');
 if(!next[prior.data.status]?.includes(status))redirect('/admin/crm/talent?result=invalid');
 if(status==='quoted'&&quote.length<10)redirect('/admin/crm/talent?result=invalid');
 const changed=await admin.from('talent_employer_requests').update({
  status,quote_terms:status==='quoted'?quote:prior.data.quote_terms,
  owner_notes:note||null,handled_by:staff.user.id,updated_at:new Date().toISOString()
 }).eq('id',id).eq('status',prior.data.status).select('id').maybeSingle();
 if(changed.error||!changed.data)redirect('/admin/crm/talent?result=failed');
 const event=await admin.from('talent_employer_request_events').insert({
  request_id:id,actor_id:staff.user.id,old_status:prior.data.status,new_status:status,note:note||null
 });
 revalidatePath('/admin/crm/talent');
 redirect('/admin/crm/talent?result='+(event.error?'audit_failed':'saved'));
}
type RequestRow={id:string;organization_id:string;requested_by:string;position_title:string;service_kind:string;openings:number;requirements:string[];competencies:string[];responsibilities:string[];observable_criteria:string[];status:string;quote_terms:string|null;owner_notes:string|null;created_at:string};
export default async function TalentRequestsInCrm({searchParams}:{searchParams:Promise<{result?:string}>}){
 const staff=await operationsStaff();
 if(!staff||staff.profile.role!=='owner'||await supportSession())notFound();
 const admin=createAdminSupabase();
 const [requests,companies,people]=await Promise.all([
  admin.from('talent_employer_requests').select('id,organization_id,requested_by,position_title,service_kind,openings,requirements,competencies,responsibilities,observable_criteria,status,quote_terms,owner_notes,created_at').order('created_at',{ascending:false}).limit(200),
  admin.from('organizations').select('id,name').limit(300),
  admin.from('profiles').select('id,full_name,email').limit(300),
 ]);
 if(requests.error||companies.error||people.error)throw Error('TALENT_EMPLOYER_CRM_UNAVAILABLE');
 const byOrg=new Map((companies.data??[]).map(o=>[o.id,o.name]));
 const byPerson=new Map((people.data??[]).map(p=>[p.id,p]));
 const {result}=await searchParams;
 return <main className="wrap"><header>
  <p><Link href="/admin/crm">CRM</Link> · <Link href="/admin/talent/sourcing">Sourcing privado</Link></p>
  <h1>Solicitudes de Garciloga Talent</h1>
  <p>Área exclusiva del propietario. Las empresas solicitan un servicio; tú decides el alcance, los honorarios y el comienzo del headhunting. Una propuesta cotizada debe ser aceptada expresamente por la empresa antes de autorizar el servicio. Ninguna solicitud crea un cargo, candidato o vacante pública.</p></header>
  {result&&<p role="status">{result==='saved'?'Solicitud actualizada.':result==='audit_failed'?'Estado actualizado; falta registrar auditoría, revisar antes de avanzar.':'No se pudo guardar la transición.'}</p>}
  <section className="card"><h2>Encargos recibidos · {requests.data?.length??0}</h2>
   {!requests.data?.length?<p>Todavía no hay solicitudes.</p>:
    <div style={{display:'grid',gap:18}}>{(requests.data as RequestRow[]).map(r=>{
     const person=byPerson.get(r.requested_by),options=next[r.status]??[];
     return <article className="card" key={r.id} style={{minWidth:0,overflowWrap:'anywhere'}}>
      <p><strong>{r.position_title}</strong> · {labels[r.status]??r.status}</p>
      <p><small>Referencia: <code>{r.id}</code></small></p>\n      <p><strong>Empresa:</strong> {byOrg.get(r.organization_id)??r.organization_id} · <strong>Contrataciones:</strong> {r.openings}</p>
      <p><strong>Solicitante:</strong> {person?.full_name??'Representante empresarial'}{person?.email?' · '+person.email:''}</p>
      <p><strong>Servicio:</strong> {r.service_kind==='both'?'Headhunting integral':r.service_kind==='evaluation'?'Evaluación':'Búsqueda y shortlist'}</p>
      <p><strong>Fecha:</strong> {new Date(r.created_at).toLocaleString('es-MX')}</p>
      <details><summary>Ver brief empresarial completo</summary>
       <h3>Requisitos</h3><ul>{r.requirements.map((v,i)=><li key={i}>{v}</li>)}</ul>
       <h3>Competencias</h3><ul>{r.competencies.map((v,i)=><li key={i}>{v}</li>)}</ul>
       <h3>Responsabilidades</h3><ul>{r.responsibilities.map((v,i)=><li key={i}>{v}</li>)}</ul>
       <h3>Criterios observables</h3><ul>{r.observable_criteria.map((v,i)=><li key={i}>{v}</li>)}</ul>
      </details>
      {r.quote_terms&&<p><strong>Propuesta:</strong> {r.quote_terms}</p>}
      {r.owner_notes&&<p><strong>Notas privadas:</strong> {r.owner_notes}</p>}
      {options.length>0&&<form action={changeStatus} style={{display:'grid',gap:10,maxWidth:650,marginTop:16}}>
       <input type="hidden" name="requestId" value={r.id}/>
       <label>Próxima etapa<select name="status" required>{options.map(s=><option key={s} value={s}>{labels[s]}</option>)}</select></label>
       {r.status==='requested'&&<label>Propuesta comercial (necesaria para cotizar)<textarea name="quoteTerms" maxLength={4000} rows={3} placeholder="Honorarios, alcance, anticipo, hitos, condiciones y vigencia"/></label>}
       <label>Nota privada del propietario<textarea name="ownerNotes" maxLength={4000} defaultValue={r.owner_notes??''} rows={2}/></label>
       <button className="btn" type="submit">Actualizar solicitud</button>
      </form>}
     </article>;
    })}</div>}
  </section>
  <p>Presenta candidatos únicamente mediante el proceso privado con consentimiento. La automatización de Stripe, impuestos e hitos queda fuera de esta entrega hasta su certificación.</p>
 </main>;
}
