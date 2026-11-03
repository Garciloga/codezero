import Link from 'next/link';
import {notFound,redirect} from 'next/navigation';
import LocalizedContent from '../../../../components/localization/server';
import {getServerUser} from '../../../../../lib/supabase-server';
import {createAdminSupabase,requireAdmin} from '../../../../../lib/admin';
import {supportSession} from '../../../../../lib/support-session';
import {operationsEnabled} from '../../../../../lib/operations-feature';
import {StripeTaxKpis,StripeTaxTable,TAX_DOCUMENT_COLUMNS,type StoredTaxDocument} from '../../../../components/stripe-tax-breakdown';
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

export default async function Cliente360({params,searchParams}:{params:Promise<{accountId:string}>;searchParams:Promise<{result?:string}>}){
 const {accountId}=await params;
 const {result}=await searchParams;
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
 // Fiscal operations come only from Stripe snapshots linked to this verified organization.
 let taxDocs:StoredTaxDocument[]=[],taxPartial=false;
 if(a.organization_id){
  const t=await admin.from('finance_stripe_tax_documents').select(TAX_DOCUMENT_COLUMNS).eq('organization_id',a.organization_id).order('issued_at',{ascending:false}).limit(101);
  if(t.error)throw Error('CRM_TAX_UNAVAILABLE');
  taxDocs=((t.data??[]) as unknown as StoredTaxDocument[]).slice(0,100);taxPartial=(t.data?.length??0)>100;
 }
 const done=a.stage==='won'||a.stage==='lost';
 const money=formatMxn(a.expected_mxn_cents);
 const crmHref='/admin/crm#account-'+accountId;
 const transitions=CRM_STAGES.filter(stage=>crmCanMove(a.stage,stage));
 const linkedOptions=a.stage==='proposal'?await admin.from('organizations').select('id,name').order('name').limit(101):null;
 const companies=linkedOptions&&!linkedOptions.error?(linkedOptions.data??[]).slice(0,100):[];
 const companiesPartial=(linkedOptions?.data?.length??0)>100;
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
  {result&&<p role={result==='saved'?'status':'alert'}>{result==='saved'?'Cambio registrado y auditado.':'El cambio no pudo guardarse. Revisa la etapa y vuelve a intentarlo.'}</p>}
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
    {!done&&<details><summary>Registrar nota o próxima acción</summary>
      <form action="/api/admin/direccion/crm" method="post" style={{display:'grid',gap:10,maxWidth:520,paddingBlock:12}}>
       <input type="hidden" name="account_id" value={a.id}/><input type="hidden" name="action" value="note"/>
       <label>Nota de actividad (opcional)<textarea name="body" maxLength={2000} rows={3}/></label>
       <label>Próximo paso<input name="next_step" maxLength={300} placeholder="Ej. confirmar demostración"/></label>
       <label>Fecha para seguimiento<input name="next_step_at" type="date"/></label>
       <button className="btn">Guardar seguimiento</button>
      </form>
     </details>}
    {!!transitions.length&&<details><summary>Cambiar etapa comercial</summary>
      <p className="muted">Las transiciones se registran con historial. Una venta marcada como ganada no puede reabrirse.</p>
      <form method="post" action="/api/admin/direccion/crm" style={{display:'grid',gap:10,maxWidth:520,paddingBlock:12}}>
       <input type="hidden" name="account_id" value={a.id}/><input type="hidden" name="action" value="move"/>
       <label>Etapa destino<select name="stage">{transitions.map(x=><option key={x} value={x}>{CRM_STAGE_LABELS[x]}</option>)}</select></label>
       <label>Motivo de pérdida (solo al seleccionar Perdido)<select name="lost_reason">
        <option value="">Seleccionar cuando aplique</option>
        {Object.entries(CRM_LOST_LABELS).map(([key,label])=><option value={key} key={key}>{label}</option>)}
       </select></label>
       {a.stage==='proposal'&&<label>Organización asociada (al marcar Ganada)<select name="organization_id" defaultValue={a.organization_id??''}>
        <option value="">Sin vínculo comercial verificado</option>
        {companies.map(c=><option key={c.id} value={c.id}>{c.name}</option>)}
       </select></label>}
       {companiesPartial&&<p role="alert">Lista limitada a 100 organizaciones. Valida el vínculo antes de cerrarla.</p>}
       <label>Justificación opcional<textarea name="note" maxLength={2000} rows={2}/></label>
       <button className="btn secondary">Registrar cambio de etapa</button>
      </form>
     </details>}
    <p className="muted">Estas acciones usan el historial y las reglas transaccionales existentes. No crean cargos, planes ni suscripciones.</p>
   </article>
   <article className="card">
    <h2>Relación empresarial</h2>
    {!organization?<p>Sin organización cliente vinculada. No se infiere ninguna suscripción ni cobro de este prospecto.</p>:<>
      <p><b translate="no">{organization.name}</b> · {organization.active?'Activa':'Inactiva'}</p>
      {contract?<p>Contrato: {contract.plan_name} · {contract.seat_limit} asientos · {contract.active?'Activo':'Inactivo'} · Vigencia: {date(contract.valid_until)}</p>:<p>Sin contrato consultable.</p>}
      <p className="muted">Este contrato interno no confirma una factura o suscripción cobrada en Stripe. La conciliación requiere evidencia del pago y un identificador verificado.</p>
      <Link href="/internal/finance/stripe">Ver conciliación Stripe</Link>
      <Link className="btn secondary" href={'/admin/clients/'+organization.id}>Ver núcleo del cliente</Link>
    </>}
   </article>
  </section>
  {organization&&<section className="card">
   <h2>Desglose fiscal de operaciones (Stripe)</h2>
   <p className="muted">Subtotal, descuentos, impuestos y total tal como Stripe los calculó en cada factura, nota de crédito o pago. No se aplican tasas fijas ni se recalcula ningún impuesto.</p>
   <StripeTaxKpis docs={taxDocs}/>
   <StripeTaxTable docs={taxDocs}/>
   {taxPartial&&<p role="alert">Mostrando las 100 operaciones más recientes; los indicadores corresponden solo a ellas.</p>}
  </section>}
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
