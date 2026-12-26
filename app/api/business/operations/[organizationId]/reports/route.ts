import {opsContext,directory,nameOf} from '../../../../../../lib/business-operations/server';
import {toCsv,hoursBetween,coverageRisks,riskScore,riskLevel,onboardingProgress,deadlineState} from '../../../../../../lib/business-operations/domain.mjs';

export const dynamic='force-dynamic';
/** Reportes CSV por módulo. Lectura con RLS del usuario; sólo líderes. Neutraliza fórmulas. */
export async function GET(req:Request,{params}:{params:Promise<{organizationId:string}>}){
 const {organizationId}=await params;
 const c=await opsContext(organizationId);if(!c||!c.lead)return new Response(null,{status:404});
 const mod=new URL(req.url).searchParams.get('module');const org=c.ctx.organizationId;
 const members=await directory(c);const n=(id:string|null)=>nameOf(members,id);
 let headers:string[],rows:Record<string,unknown>[];
 if(mod==='handoff'){
  const {data,error}=await c.supabase.from('business_ops_handoffs').select('id,title,client_ref,status,from_user,to_user,from_department,to_department,due_at,created_at,sent_at,received_at,closed_at,response_note').eq('organization_id',org).order('created_at').limit(10000);
  if(error)return new Response(null,{status:503});
  headers=['id','titulo','cliente','estado','saliente','entrante','depto_saliente','depto_entrante','fecha_limite','plazo','creada','enviada','recibida','cerrada','horas_envio_a_recepcion','horas_envio_a_cierre','motivo'];
  rows=(data??[]).map(h=>({id:h.id,titulo:h.title,cliente:h.client_ref,estado:h.status,saliente:n(h.from_user),entrante:n(h.to_user),depto_saliente:h.from_department,depto_entrante:h.to_department,fecha_limite:h.due_at,plazo:deadlineState(h.due_at,{done:['closed','cancelled'].includes(h.status)}),creada:h.created_at,enviada:h.sent_at,recibida:h.received_at,cerrada:h.closed_at,horas_envio_a_recepcion:hoursBetween(h.sent_at,h.received_at),horas_envio_a_cierre:hoursBetween(h.sent_at,h.closed_at),motivo:h.response_note}));
 }else if(mod==='operations'){
  const {data,error}=await c.supabase.from('business_ops_tasks').select('id,title,status,priority,assignee_id,workflow_id,due_at,completed_at,requires_approval,approved_by,escalation_level').eq('organization_id',org).order('created_at').limit(20000);
  if(error)return new Response(null,{status:503});
  headers=['id','tarea','estado','prioridad','responsable','proceso','fecha_limite','completada','a_tiempo','requiere_aprobacion','aprobada_por','escalacion'];
  rows=(data??[]).map(x=>({id:x.id,tarea:x.title,estado:x.status,prioridad:x.priority,responsable:n(x.assignee_id),proceso:x.workflow_id,fecha_limite:x.due_at,completada:x.completed_at,a_tiempo:x.completed_at&&x.due_at?(Date.parse(x.completed_at)<=Date.parse(x.due_at)?'si':'no'):'',requiere_aprobacion:x.requires_approval?'si':'no',aprobada_por:x.approved_by?n(x.approved_by):'',escalacion:x.escalation_level}));
 }else if(mod==='onboarding'){
  const [o,t]=await Promise.all([c.supabase.from('business_ops_onboardings').select('id,employee_id,position_key,start_date,status,integration_confirmed_at').eq('organization_id',org).limit(5000),c.supabase.from('business_ops_onboarding_tasks').select('onboarding_id,phase,done_at').eq('organization_id',org).limit(50000)]);
  if(o.error||t.error)return new Response(null,{status:503});
  headers=['id','colaborador','puesto','inicio','estado','avance_pct','dia1','d30','d60','d90','integracion_confirmada'];
  rows=(o.data??[]).map(x=>{const p=onboardingProgress((t.data??[]).filter(y=>y.onboarding_id===x.id));const f=(k:'day1'|'d30'|'d60'|'d90')=>`${p.phases[k].done}/${p.phases[k].total}`;return {id:x.id,colaborador:n(x.employee_id),puesto:x.position_key,inicio:x.start_date,estado:x.status,avance_pct:p.percent,dia1:f('day1'),d30:f('d30'),d60:f('d60'),d90:f('d90'),integracion_confirmada:x.integration_confirmed_at};});
 }else if(mod==='coverage'){
  const [r,a]=await Promise.all([c.supabase.from('business_ops_critical_roles').select('*').eq('organization_id',org).limit(2000),c.supabase.from('business_ops_absences').select('user_id,starts_on,ends_on').eq('organization_id',org).limit(5000)]);
  if(r.error||a.error)return new Response(null,{status:503});
  headers=['id','puesto','departamento','criticidad','titular','suplentes','competencias','riesgos','nivel'];
  rows=(r.data??[]).map(x=>{const risks=coverageRisks(x,{absences:a.data??[]});return {id:x.id,puesto:x.name,departamento:x.department,criticidad:x.criticality,titular:n(x.holder_id),suplentes:x.backup_ids.map(n).join(' / '),competencias:x.competencies.join(' / '),riesgos:risks.join(' / '),nivel:riskLevel(riskScore(x,risks))};});
 }else return new Response(null,{status:400});
 return new Response(toCsv(headers,rows),{headers:{'Content-Type':'text/csv; charset=utf-8','Content-Disposition':`attachment; filename="business-ops-${mod}-${new Date().toISOString().slice(0,10)}.csv"`,'Cache-Control':'private, no-store'}});
}
