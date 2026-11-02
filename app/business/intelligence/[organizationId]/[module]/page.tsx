import Link from 'next/link';
import {notFound} from 'next/navigation';
import {requireOps} from '../../../../../lib/business-operations/server';
import {s,Card,Kpi,fmtDate} from '../../../operations/[organizationId]/ui';
import {addQualityReview,addCustomerObservation,addTalentOpportunity,expressTalentInterest,closeTalentOpportunity,addVoiceFeedback,addServiceRequest,updateServiceRequest} from '../actions';

type Props={params:Promise<{organizationId:string;module:string}>;searchParams:Promise<Record<string,string|string[]|undefined>>};
type Row=Record<string,any>;
const MODULES=[
 {id:'quality',title:'Quality',desc:'Revisión humana de tareas reales y decisiones de mejora; sin puntuaciones inventadas.'},
 {id:'customer-health',title:'Customer Health',desc:'Observaciones documentadas del estado operativo de clientes; no predice satisfacción.'},
 {id:'talent-match',title:'Talent Match',desc:'Oportunidades de desarrollo e interés voluntario; sin decisiones laborales automáticas.'},
 {id:'process-intelligence',title:'Process Intelligence',desc:'Indicadores de procesos basados únicamente en tareas registradas.'},
 {id:'voice',title:'Voice',desc:'Comentarios voluntarios: privados por defecto y compartidos solo con autorización.'},
 {id:'services',title:'Business Services',desc:'Solicitudes de servicio registradas y atendidas con trazabilidad, sin cobros automáticos.'}
] as const;
const TABLE:Record<string,string>={
 quality:'business_bi_quality_reviews','customer-health':'business_bi_customer_observations',
 'talent-match':'business_bi_talent_opportunities',voice:'business_bi_voice_feedback',services:'business_bi_service_requests'
};
const status=(x:unknown)=>String(x??'—').replaceAll('_',' ');
const trunc=(x:unknown,n=500)=>String(x??'').slice(0,n);
const H=({org}:{org:string})=><input type="hidden" name="org" value={org}/>;
export default async function IntelligenceModule({params,searchParams}:Props){
 const {organizationId,module}=await params;
 const c=await requireOps(organizationId,'intelligence');
 const mod=MODULES.find(m=>m.id===module);
 if(!mod)notFound();
 if(['quality','customer-health','process-intelligence'].includes(module)&&!c.lead)notFound();
 const org=c.ctx.organizationId,base='/business/intelligence/'+org;
 const search=await searchParams;
 const query=module==='process-intelligence'
  ?c.supabase.from('business_ops_tasks').select('id,status,due_at,completed_at,requires_approval,approved_by,created_at').eq('organization_id',org).limit(5000)
  :c.supabase.from(TABLE[module]).select('*').eq('organization_id',org).order('created_at',{ascending:false}).limit(100);
 const data=await query;
 const records=(data.data??[]) as Row[];
 const tasksQuery=module==='quality'&&c.lead?await c.supabase.from('business_ops_tasks').select('id,title').eq('organization_id',org).order('created_at',{ascending:false}).limit(100):null;
 const interestsQuery=module==='talent-match'?await c.supabase.from('business_bi_talent_interests').select('id,opportunity_id,user_id').eq('organization_id',org).limit(2000):null;
 const interests=(interestsQuery?.data??[]) as Row[];
 const error=data.error||tasksQuery?.error||interestsQuery?.error;
 const desc=mod.desc;
 const closed=records.filter(r=>r.status==='done'||r.status==='resolved').length;
 const overdue=records.filter(r=>r.due_at&&Date.parse(String(r.due_at))<Date.now()&&!['done','cancelled'].includes(r.status)).length;
 const awaiting=records.filter(r=>r.requires_approval&&r.status==='awaiting_approval').length;
 return <main className={s.shell}>
  <header className={s.header}><div><p className={s.eyebrow}>Garciloga Business Intelligence · {c.companyName}</p><h1 className={s.title}>{mod.title}</h1></div>
   <Link href={'/business/operations/'+org}>Business Operations</Link></header>
  <nav className={s.nav} aria-label="Módulos de inteligencia empresarial">{MODULES.map(m=><Link key={m.id} href={base+'/'+m.id} aria-current={module===m.id?'page':undefined}>{m.title}</Link>)}</nav>
  <p className={s.muted} role="note">{desc}</p>
  {search.ok==='1'&&<p className={s.alert} data-tone="ok" role="status">Registro guardado.</p>}
  {typeof search.error==='string'&&<p className={s.alert} data-tone="error" role="alert">No se pudo guardar el registro ({search.error}).</p>}
  {error&&<p className={s.alert} data-tone="error" role="alert">Datos no disponibles. Revisa la conexión o el esquema de QA.</p>}
  {module==='process-intelligence'&&<><div className={s.grid}>
    <Kpi label="Tareas observadas" value={records.length}/>
    <Kpi label="Completadas" value={closed}/>
    <Kpi label="Vencidas abiertas" value={overdue}/>
    <Kpi label="Pendientes de aprobación" value={awaiting}/>
    <Kpi label="Porcentaje completado" value={records.length?Math.round(100*closed/records.length)+'%':'Sin datos'}/>
   </div><Card title="Alcance y límites"><p className={s.muted}>Las cifras proceden de tareas empresariales visibles para tu organización. No equivalen a satisfacción, productividad individual ni retorno financiero.</p></Card></>}
  {module==='quality'&&c.lead&&<Card title="Registrar revisión verificable">
    {(tasksQuery?.data??[]).length?<form action={addQualityReview} className={s.form}><H org={org}/>
      <label>Tarea observada<select name="task_id" required>{(tasksQuery?.data??[]).map(t=><option key={t.id} value={t.id}>{t.title}</option>)}</select></label>
      <label>Resultado<select name="result"><option value="not_assessed">Sin evaluar</option><option value="passed">Cumple criterio</option><option value="needs_improvement">Requiere mejora</option></select></label>
      <label>Evidencia o motivo<textarea name="notes" required minLength={5} maxLength={4000}/></label>
      <button className={s.btn}>Guardar revisión</button></form>:<p className={s.muted}>Primero registra una tarea en Business Operations.</p>}
   </Card>}
  {module==='customer-health'&&c.lead&&<Card title="Registrar señal de cliente"><form action={addCustomerObservation} className={s.form}><H org={org}/>
   <label>Referencia de cliente<input name="client_ref" required minLength={2} maxLength={160}/></label>
   <label>Situación documentada<select name="status"><option value="unknown">Sin evaluar</option><option value="stable">Estable (revisión humana)</option><option value="attention">Requiere atención</option><option value="critical">Crítica</option></select></label>
   <label>Evidencia o fuente<textarea name="evidence_note" required minLength={5} maxLength={4000}/></label>
   <button className={s.btn}>Registrar observación</button></form></Card>}
  {module==='talent-match'&&c.lead&&<Card title="Crear oportunidad de desarrollo"><form action={addTalentOpportunity} className={s.form}><H org={org}/>
   <label>Nombre de la oportunidad<input name="title" required minLength={3} maxLength={160}/></label>
   <label>Puesto (clave opcional)<input name="position_key" pattern="[a-zA-Z0-9_-]{2,64}"/></label>
   <label>Habilidades solicitadas (separadas por comas)<input name="skills" maxLength={1000}/></label>
   <label>Contexto<textarea name="description" maxLength={4000}/></label>
   <button className={s.btn}>Publicar oportunidad interna</button></form></Card>}
  {module==='voice'&&<Card title="Expresar una observación"><p className={s.muted}>Tu autoría queda registrada. Si no marcas compartir, solamente tú podrás leerla. No se analizan emociones ni características personales.</p>
   <form action={addVoiceFeedback} className={s.form}><H org={org}/>
    <label>Comentario<textarea name="body" required minLength={10} maxLength={4000}/></label>
    <label><input type="checkbox" name="share_with_lead"/> Compartir explícitamente con líderes de mi organización</label>
    <button className={s.btn}>Guardar comentario</button></form></Card>}
  {module==='services'&&<Card title="Solicitar servicio empresarial"><form action={addServiceRequest} className={s.form}><H org={org}/>
    <label>Tipo de solicitud<select name="category"><option value="process">Proceso</option><option value="training">Formación</option><option value="integration">Integración</option><option value="other">Otro</option></select></label>
    <label>Asunto<input name="title" required minLength={3} maxLength={160}/></label>
    <label>Necesidad y alcance<textarea name="details" required minLength={10} maxLength={4000}/></label>
    <button className={s.btn}>Crear solicitud</button></form>
    <p className={s.muted}>Registrar la solicitud no genera un cobro, contrato, SLA ni autorización de compra.</p>
   </Card>}
  {module!=='process-intelligence'&&<Card title="Historial registrado">
   {records.length?<ul className={s.list}>{records.map((r)=><li key={String(r.id)} className={s.row}><div>
    <strong>{module==='quality'?trunc((tasksQuery?.data??[]).find(t=>t.id===r.task_id)?.title??'Tarea revisada'):module==='customer-health'?trunc(r.client_ref):module==='talent-match'?trunc(r.title):module==='voice'?'Comentario registrado':trunc(r.title)}</strong>
    <p className={s.muted}>{module==='voice'?trunc(r.body):module==='quality'?trunc(r.notes):module==='customer-health'?trunc(r.evidence_note):module==='talent-match'?trunc(r.description):trunc(r.details)}</p>
    <small className={s.muted}>{fmtDate(r.created_at,c.ctx.locale)} · {module==='voice'?(r.share_with_lead?'Compartido con líderes':'Privado'):status(r.status??r.result)}</small>
    {module==='talent-match'&&<p className={s.muted}>Habilidades: {Array.isArray(r.required_skills)?r.required_skills.join(', '):'—'} · {c.lead?'Intereses registrados: '+interests.filter(i=>i.opportunity_id===r.id).length:interests.some(i=>i.opportunity_id===r.id&&i.user_id===c.ctx.actorId)?'Interés registrado':'Sin interés registrado'}</p>}
   </div>
   {module==='talent-match'&&r.status==='open'&&!interests.some(i=>i.opportunity_id===r.id&&i.user_id===c.ctx.actorId)&&<form action={expressTalentInterest}><H org={org}/><input type="hidden" name="opportunity_id" value={r.id}/><button className={s.btn}>Me interesa</button></form>}
   {module==='talent-match'&&r.status==='open'&&c.lead&&<form action={closeTalentOpportunity}><H org={org}/><input type="hidden" name="opportunity_id" value={r.id}/><button className={s.btn}>Cerrar</button></form>}
   {module==='services'&&c.lead&&r.status!=='resolved'&&<form action={updateServiceRequest} className={s.inline}><H org={org}/><input type="hidden" name="record_id" value={r.id}/><select name="status" className={s.input} aria-label="Actualizar servicio"><option value="in_progress">En curso</option><option value="resolved">Resuelta</option></select><button className={s.btn}>Actualizar</button></form>}
   </li>)}</ul>:<p className={s.empty}>Aún no hay registros autorizados. No se muestran estadísticas simuladas.</p>}
  </Card>}
  <p className={s.muted}>Vista empresarial basada en datos autorizados de tu organización. Los resultados requieren validación humana y no automatizan decisiones sobre personas ni facturación.</p>
 </main>;
}
