import Link from 'next/link';
import {notFound,redirect} from 'next/navigation';
import LocalizedContent from '../../../../components/localization/server';
import {getServerUser} from '../../../../../lib/supabase-server';
import {createAdminSupabase,requireAdmin} from '../../../../../lib/admin';
import {supportSession} from '../../../../../lib/support-session';
import {operationsEnabled} from '../../../../../lib/operations-feature';
import {CRM_STAGE_LABELS,CRM_SOURCE_LABELS,CRM_LOST_LABELS,formatMxn,crmCanMove,CRM_STAGES} from '../../../../../lib/crm';

export const dynamic='force-dynamic';

const uuid=/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const date=(s:string|null)=>s?new Intl.DateTimeFormat('es-MX',{timeZone:'America/Mexico_City',year:'numeric',month:'short',day:'numeric'}).format(new Date(s)):'Sin fecha';
type Activity={id:string;kind:string;body:string|null;metadata:Record<string,unknown>|null;created_at:string};
type Account={
 id:string;name:string;stage:keyof typeof CRM_STAGE_LABELS;source:keyof typeof CRM_SOURCE_LABELS;
 organization_id:string|null;expected_seats:number|null;expected_mxn_cents:number|null;
 next_step:string|null;next_step_at:string|null;lost_reason:string|null;
 created_at:string;updated_at:string;closed_at:string|null;
};

export default async function Cliente360({params}:{params:Promise<{accountId:string}>}){
 const {accountId}=await params;
 if(!uuid.test(accountId)||!operationsEnabled())notFound();
 const {data:{user}}=await getServerUser();
 if(!user)redirect('/login');
 if(await supportSession())notFound();
 let role='';
 try{role=(await requireAdmin(user.id)).role;}catch{notFound();}
 if(role!=='owner')notFound();
 const admin=createAdminSupabase();
 const [accountResult,contactsResult,activitiesResult,alertsResult]=await Promise.all([
  admin.from('crm_accounts').select('id,name,stage,source,organization_id,expected_seats,expected_mxn_cents,next_step,next_step_at,lost_reason,created_at,updated_at,closed_at').eq('id',accountId).maybeSingle(),
  admin.from('crm_contacts').select('id,full_name,email,phone').eq('account_id',accountId).order('created_at').limit(101),
  admin.from('crm_activities').select('id,kind,body,metadata,created_at').eq('account_id',accountId).order('created_at',{ascending:false}).limit(101),
  admin.from('retention_alerts').select('id,kind,severity,created_at,detail').eq('crm_account_id',accountId).is('resolved_at',null).order('created_at',{ascending:false}).limit(21),
 ]);
 if(accountResult.error||contactsResult.error||activitiesResult.error||alertsResult.error)throw Error('CRM_360_DATA_UNAVAILABLE');
 if(!accountResult.data)notFound();
 const a=accountResult.data as Account;
 const contacts=(contactsResult.data??[]).slice(0,100);
 const activities=(activitiesResult.data??[]).slice(0,100) as Activity[];
 const alerts=(alertsResult.data??[]).slice(0,20);
 const partial=(contactsResult.data?.length??0)>100||(activitiesResult.data?.length??0)>100||(alertsResult.data?.length??0)>20;
 let organization:{id:string;name:string;active:boolean}|null=null;
 let contract:{plan_name:string;seat_limit:number;active:boolean;valid_until:string}|null=null;
 if(a.organization_id){
  const [o,c]=await Promise.all([
   admin.from('organizations').select('id,name,active').eq('id',a.organization_id).maybeSingle(),
   admin.from('organization_contracts').select('plan_name,seat_limit,active,valid_until').eq('organization_id',a.organization_id).maybeSingle(),
  ]);
  if(o.error||c.error)throw Error('CRM_ORGANIZATION_UNAVAILABLE');
  organization=o.data;contract=c.data;
 }
 const done=a.stage==='won'||a.stage==='lost';
 const money=formatMxn(a.expected_mxn_cents);
 const crmHref='/admin/crm#account-'+accountId;
 return <LocalizedContent><main className="wrap admin-workspace">
  <div className="nav">
   <div><span className="pill">Privado · Propietario · CRM 360°</span><h1 translate="no">{a.name}</h1>
    <p className="muted">{CRM_STAGE_LABELS[a.stage]} · Origen: {CRM_SOURCE_LABELS[a.source]??'Otro'} · Creado: {date(a.created_at)}</p>
   </div>
   <div style={{display:'flex',flexWrap:'wrap',gap:8}}>
    <Link className="btn secondary" href="/admin/direccion">Dirección</Link>
    <Link className="btn secondary" href="/admin/crm">CRM</Link>
   </div>
  </div>
  {partial&&<p role="alert">La ficha contiene más historial del permitido en una sola consulta. Mostrando los registros más recientes, no la totalidad.</p>}
  <div className="grid grid4">
   <article className="card"><div className="muted">Valor comercial esperado</div><div className="stat">{money}</div><small className="muted">Estimación en MXN, no ingreso</small></article>
   <article className="card"><div className="muted">Asientos potenciales</div><div className="stat">{a.expected_seats??'—'}</div><small className="muted">Aún no facturados por esta oportunidad</small></article>
   <article className="card"><div className="muted">Etapa actual</div><div className="stat" style={{fontSize:'1.35rem'}}>{CRM_STAGE_LABELS[a.stage]}</div><small className="muted">{done?'Negocio cerrado':'Abierto para seguimiento'}</small></article>
   <article className="card"><div className="muted">Alertas de retención</div><div className="stat">{alerts.length}</div><small className="muted">Abiertas y asociadas a este prospecto</small></article>
  </div>
  <section className="grid grid2">
   <article className="card">
    <h2>Siguiente movimiento</h2>
    <p><b>{a.next_step||'Aún no hay una acción definida'}</b></p>
    <p>Fecha programada: <time>{date(a.next_step_at)}</time></p>
    {a.next_step_at&&!done&&new Date(a.next_step_at).getTime()<Date.now()&&<p role="alert">Seguimiento vencido.</p>}
    {a.lost_reason&&<p>Motivo de pérdida: {CRM_LOST_LABELS[a.lost_reason as keyof typeof CRM_LOST_LABELS]??'Otro'}</p>}
    <p className="muted">La transición de etapa y las notas se guardan mediante las reglas del CRM; no se modifican desde esta vista de consulta.</p>
    {!done&&<Link className="btn" href={crmHref}>Actualizar seguimiento en CRM</Link>}
   </article>
   <article className="card">
    <h2>Relación empresarial</h2>
    {!organization?<p>Sin organización cliente vinculada. No se infiere ninguna suscripción ni cobro de este prospecto.</p>:<>
      <p><b translate="no">{organization.name}</b> · {organization.active?'Activa':'Inactiva'}</p>
      {contract?<p>Contrato: {contract.plan_name} · {contract.seat_limit} asientos · {contract.active?'Activo':'Inactivo'} · Vigencia: {date(contract.valid_until)}</p>:<p>Sin contrato consultable.</p>}
      <Link className="btn secondary" href={'/admin/clients/'+organization.id}>Ver núcleo del cliente</Link>
    </>}
   </article>
  </section>
  <section className="card">
   <h2>Contactos</h2>
   {!contacts.length?<p>No hay contactos registrados.</p>:<div className="grid grid2">
    {contacts.map(c=><article className="card" key={c.id}><b translate="no">{c.full_name||'Contacto'}</b>
     {c.email&&<p translate="no">{c.email}</p>}{c.phone&&<p translate="no">{c.phone}</p>}
    </article>)}
   </div>}
  </section>
  <section className="card">
   <h2>Historial de actividades</h2>
   {!activities.length?<p>Sin actividades registradas.</p>:<ol style={{paddingInlineStart:24}}>
    {activities.map(e=><li key={e.id} style={{marginBlock:12}}>
      <b>{e.kind==='created'?'Prospecto creado':e.kind==='stage_change'?'Cambio de etapa':e.kind==='note'?'Nota':'Actividad'}</b>
      <span className="muted"> · {date(e.created_at)}</span>
      {e.kind==='stage_change'&&<p className="muted">{String(e.metadata?.from??'')} → {String(e.metadata?.to??'')}</p>}
      {e.body&&<p style={{whiteSpace:'pre-wrap',overflowWrap:'anywhere'}} translate="no">{e.body}</p>}
    </li>)}
   </ol>}
  </section>
  <section className="card"><h2>Alertas abiertas</h2>
   {!alerts.length?<p>Sin alertas pendientes de este registro.</p>:<ul>
    {alerts.map(x=><li key={x.id}>{x.kind} · Prioridad {x.severity} · {date(x.created_at)}</li>)}
   </ul>}
  </section>
 </main></LocalizedContent>;
}
