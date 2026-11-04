import Link from 'next/link';
import {notFound,redirect} from 'next/navigation';
import {revalidatePath} from 'next/cache';
import {operationsStaff} from '../../../../../lib/operations-server';
import {supportSession} from '../../../../../lib/support-session';
import {createAdminSupabase} from '../../../../../lib/admin';
import {isOdUuid,OD_BRIEF_FIELDS} from '../../../../../lib/talent/on-demand';

export const dynamic='force-dynamic';
export const metadata={title:'Harkat · Talent On Demand',robots:{index:false,follow:false},referrer:'no-referrer'};
const nextStates:Record<string,string[]>={requested:['quoted','rejected'],quoted:['quoted','rejected'],approved:['in_progress','canceled'],in_progress:['canceled'],shortlist_ready:[],hired:[],completed:[],canceled:[],rejected:[]};
async function manage(form:FormData){
 'use server';
 const staff=await operationsStaff();
 if(!staff||staff.profile.role!=='owner'||await supportSession())notFound();
 if(process.env.TALENT_ON_DEMAND_ENABLED!=='1')notFound();
 const id=String(form.get('id')??''),status=String(form.get('status')??'');
 if(!isOdUuid(id)||!['quoted','rejected','in_progress','canceled'].includes(status))
  redirect('/admin/crm/talent/on-demand?result=invalid');
 const admin=createAdminSupabase();
 const {data:prior,error}=await admin.from('talent_od_requests')
  .select('id,modality,status,quote_version,quoted_fee_cents').eq('id',id).maybeSingle();
 if(error||!prior||!nextStates[prior.status]?.includes(status))
  redirect('/admin/crm/talent/on-demand?result=invalid');
 const details:Record<string,unknown>={status,last_changed_by:staff.user.id,updated_at:new Date().toISOString()};
 if(status==='quoted'){
  const fee=String(form.get('fee')??''),terms=String(form.get('terms')??'').trim();
  if(!/^\d{1,9}(\.\d{1,2})?$/.test(fee)||Number(fee)<=0||
    terms.length<20||terms.length>4000)redirect('/admin/crm/talent/on-demand?result=invalid');
  details.quoted_fee_cents=Math.round(Number(fee)*100);
  details.quoted_currency=String(form.get('currency'))==='USD'?'USD':'MXN';
  details.quoted_fee_model=prior.modality==='headhunting'?'success':'fixed';
  details.quote_terms=terms;
  details.quote_version=prior.quote_version+1;
  details.quoted_at=new Date().toISOString();
 }
 if(status==='in_progress'){
  const startedAt=new Date();
  details.started_at=startedAt.toISOString();
  details.deadline_at=prior.modality==='headhunting'?
   new Date(startedAt.getTime()+30*86400000).toISOString():null;
 }
 const changed=await admin.from('talent_od_requests').update(details)
  .eq('id',id).eq('status',prior.status).eq('quote_version',prior.quote_version)
  .select('id').maybeSingle();
 if(changed.error||!changed.data)redirect('/admin/crm/talent/on-demand?result=conflict');
 revalidatePath('/admin/crm/talent/on-demand');
 redirect('/admin/crm/talent/on-demand?result=saved');
}
type Row={id:string;account_id:string;modality:string;position_title:string;openings:number;status:string;quote_terms:string|null;quoted_fee_cents:number|null;quoted_currency:string|null;created_at:string;confidentiality:string;salary_min:number;salary_max:number;salary_currency:string;brief:Record<string,string>;started_at:string|null;deadline_at:string|null};
export default async function OwnerQueue({searchParams}:{searchParams:Promise<{result?:string}>}){
 const staff=await operationsStaff();
 if(!staff||staff.profile.role!=='owner'||await supportSession())notFound();
 if(process.env.TALENT_ON_DEMAND_ENABLED!=='1')notFound();
 const admin=createAdminSupabase();
 const [accounts,requests]=await Promise.all([
  admin.from('talent_od_accounts').select('id,company_name,legal_name,tax_id,industry,website,contact_name,contact_role,contact_email,contact_phone').limit(500),
  admin.from('talent_od_requests').select('id,account_id,modality,position_title,openings,status,quote_terms,quoted_fee_cents,quoted_currency,created_at,confidentiality,salary_min,salary_max,salary_currency,brief,started_at,deadline_at')
   .order('created_at',{ascending:false}).limit(200)
 ]);
 if(accounts.error||requests.error)throw Error('TALENT_OD_OWNER_QUEUE_UNAVAILABLE');
 const ids=(requests.data??[]).map(r=>r.id);
 const prefs=ids.length?await admin.from('talent_od_interview_preferences')
  .select('request_id,platform,meeting_url,time_zone,availability,interviewers,notes,updated_at')
  .in('request_id',ids).limit(200):{data:[],error:null};
 if(prefs.error)throw Error('TALENT_OD_INTERVIEWS_UNAVAILABLE');
 const byInterview=new Map((prefs.data??[]).map(x=>[x.request_id,x]));
 const byAccount=new Map((accounts.data??[]).map(a=>[a.id,a]));
 const {result}=await searchParams;
 return <main className="wrap" style={{maxWidth:1300}}>
  <p><Link href="/admin/crm">Harkat</Link> · <Link href="/admin/crm/talent">Talent empresarial</Link></p>
  <h1>Garciloga Talent · On Demand</h1>
  <p>Bandeja exclusiva del propietario. Los clientes crean solicitudes y aceptan condiciones; tú apruebas viabilidad, precio, términos y avance. No se cobran pagos ni se publican candidatos desde esta pantalla.</p>
  {result&&<p role="status">{result==='saved'?'Cambio registrado.':'No se completó la transición. Verifica que la cotización no haya cambiado.'}</p>}
  {!requests.data?.length?<p>No hay solicitudes de clientes On Demand.</p>:
   <div className="grid">{(requests.data as Row[]).map(r=><section className="card" key={r.id}>
    <p className="muted">{new Date(r.created_at).toLocaleDateString('es-MX')} · {r.modality==='headhunting'?'HeadHunting por éxito':'Talent por uso'}</p>
    <h2>{r.position_title}</h2>
    <p>{r.openings} plaza(s) · <strong>{r.status}</strong></p>
    {r.modality==='headhunting'&&r.status==='approved'&&<p><strong>Compromiso aún no iniciado.</strong> Se contabilizan 30 días naturales desde que confirmes el inicio operativo.</p>}
    {r.modality==='headhunting'&&r.deadline_at&&<p><strong>Entrega objetivo:</strong> {new Date(r.deadline_at).toLocaleDateString('es-MX')} · {
       Math.max(0,Math.ceil((new Date(r.deadline_at).getTime()-Date.now())/86400000))
      } día(s) restantes para presentar 3–5 candidatos calificados y autorizados.
      {new Date(r.deadline_at).getTime()<Date.now()&&<strong> Plazo objetivo vencido: revisar compromisos y contactar al cliente.</strong>}</p>}
    <p>Empresa: <strong>{byAccount.get(r.account_id)?.company_name??'Cuenta no disponible'}</strong></p>
    <p>Responsable: {byAccount.get(r.account_id)?.contact_name??'—'} · {byAccount.get(r.account_id)?.contact_email??'—'}</p>
    <details><summary><strong>Expediente completo y datos del cliente</strong></summary>
     <p>Empresa fiscal: {byAccount.get(r.account_id)?.legal_name??'—'} · Identificación fiscal: {byAccount.get(r.account_id)?.tax_id??'—'}</p>
     <p>Sector: {byAccount.get(r.account_id)?.industry??'—'} · Contacto: {byAccount.get(r.account_id)?.contact_phone??'—'}</p>
     <p>Confidencialidad: <strong>{r.confidentiality}</strong></p>
     <p>Sueldo mensual bruto esperado: {r.salary_min}–{r.salary_max} {r.salary_currency}</p>
     <dl>{OD_BRIEF_FIELDS.map(([key,label])=><div key={key}>
      <dt><strong>{label}</strong></dt><dd style={{whiteSpace:'pre-wrap'}}>{r.brief?.[key]||'No especificado'}</dd>
     </div>)}</dl>
    </details>
    {['requested','quoted'].includes(r.status)&&<form action={manage} className="grid">
     <input type="hidden" name="id" value={r.id}/><input type="hidden" name="status" value="quoted"/>
     <label>Honorarios propuestos (antes de impuestos)<input type="number" step="0.01" name="fee" min="1" required
       defaultValue={r.quoted_fee_cents?String(r.quoted_fee_cents/100):''}/></label>
     <label>Moneda<select name="currency" defaultValue={r.quoted_currency??'MXN'}><option>MXN</option><option>USD</option></select></label>
     <label>Condiciones comerciales (no modificar después de aceptación)
      <textarea name="terms" minLength={20} maxLength={4000} required rows={5}
       defaultValue={r.quote_terms??(r.modality==='headhunting'?
        'Honorarios únicamente por contratación verificada. Meta: presentar 3 a 5 perfiles con consentimiento dentro de 30 días naturales desde el inicio operativo confirmado. Sujeto a viabilidad, garantía y política de cancelación acordadas.':
        'Servicio de evaluaciones bajo autorización expresa y precio por proyecto, sin suscripción recurrente. No incluye búsqueda ni contratación de candidatos.')}/></label>
     <button type="submit" className="btn accent">Emitir {r.status==='quoted'?'nueva versión de ':''}cotización</button>
    </form>}
    {nextStates[r.status]?.filter(s=>s!=='quoted').map(s=><form key={s} action={manage}>
     <input type="hidden" name="id" value={r.id}/><input type="hidden" name="status" value={s}/>
     <button type="submit" className="btn secondary">
      {s==='in_progress'?'Confirmar inicio operativo':s==='rejected'?'Rechazar solicitud':'Cancelar servicio'}
     </button>
    </form>)}
    {byInterview.get(r.id)&&<details>
     <summary><strong>Preferencias de entrevistas del cliente</strong></summary>
     <p><strong>Plataforma:</strong> {byInterview.get(r.id)?.platform} · <strong>Huso horario:</strong> {byInterview.get(r.id)?.time_zone}</p>
     <p><strong>Disponibilidad:</strong> {byInterview.get(r.id)?.availability}</p>
     <p><strong>Entrevistadores:</strong> {byInterview.get(r.id)?.interviewers}</p>
     <p><strong>Indicaciones:</strong> {byInterview.get(r.id)?.notes||'Ninguna'}</p>
     {byInterview.get(r.id)?.meeting_url&&<p><a href={byInterview.get(r.id)?.meeting_url} rel="noopener noreferrer" target="_blank">Abrir enlace empresarial de entrevista</a></p>}
     <p className="muted">Preferencias solamente. Ninguna reunión está confirmada hasta coordinar a la persona candidata.</p>
    </details>}
    {r.status==='in_progress'&&<p>En curso. La entrega de candidatos y la facturación siguen pendientes de su integración segura.</p>}
   </section>)}</div>}
 </main>;
}
