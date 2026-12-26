/** Read-only Customer 360 adoption from verified, tenant-scoped events.
 * This is a partial usage indicator, NOT a complete customer health score.
 * It never treats assigned/active memberships as product usage. */
import type {RetentionAlert} from './retention-alerts';

export type CustomerUsageSnapshot={
 account_id:string; organization_id:string;
 closed_at:string|null; organization_created_at:string|null;
 enabled_members:number;
 active_7d:number; active_30d:number;
 active_previous_7d:number; active_previous_30d:number;
 clock_actions_30d:number; training_actions_30d:number; academy_actions_30d:number; time_off_actions_30d:number; course_decision_actions_30d:number; attendance_ack_actions_30d:number;
 last_observed_at:string|null; as_of:string;
};
export type AdoptionStatus='unknown'|'green'|'yellow'|'red';
export type AdoptionResult={
 status:AdoptionStatus;score:number|null;ratio7:number|null;ratio30:number|null;
 reason:string; recommendation:string; partial:true; declining:boolean;
};
const MILLISECONDS_PER_DAY=86400000;
const percent=(part:number,whole:number)=>Math.round(part/whole*100);
const validCount=(n:unknown)=>typeof n==='number'&&Number.isInteger(n)&&n>=0;
const unknown=(reason:string):AdoptionResult=>({
 status:'unknown',score:null,ratio7:null,ratio30:null,reason,
 recommendation:'Revisar implementación y fuentes de actividad antes de calificar el uso.',
 partial:true,declining:false,
});
export function evaluateCustomerAdoption(s:CustomerUsageSnapshot|null|undefined,now=Date.now()):AdoptionResult{
 if(!s)return unknown('La oportunidad no tiene una organización ganada y vinculada.');
 const fields=[s.enabled_members,s.active_7d,s.active_30d,s.active_previous_7d,s.active_previous_30d,s.clock_actions_30d,s.training_actions_30d,s.academy_actions_30d,s.time_off_actions_30d,s.course_decision_actions_30d,s.attendance_ack_actions_30d];
 if(fields.some(n=>!validCount(n))||!Number.isFinite(now))return unknown('No fue posible validar las métricas.');
 if(s.enabled_members===0)return unknown('No hay miembros habilitados para medir adopción.');
 if(s.active_7d>s.enabled_members||s.active_30d>s.enabled_members||
  s.active_previous_7d>s.enabled_members||s.active_previous_30d>s.enabled_members)
  return unknown('Las métricas requieren reconciliación con las membresías.');
 const since=s.closed_at??s.organization_created_at;
 if(!since||!Number.isFinite(Date.parse(since)))return unknown('No se conoce cuándo comenzó la relación.');
 if(now-Date.parse(since)<14*MILLISECONDS_PER_DAY)
  return unknown('Cuenta en los primeros 14 días de onboarding; no se emite riesgo prematuro.');
 if(s.active_30d===0&&s.active_previous_30d===0)
  return unknown('Sin acciones observadas en las fuentes instrumentadas durante 60 días.');
 const ratio7=percent(s.active_7d,s.enabled_members),ratio30=percent(s.active_30d,s.enabled_members);
 const score=Math.round(ratio30*0.7+ratio7*0.3);
 const status:AdoptionStatus=score>=70?'green':score>=35?'yellow':'red';
 const declining=s.active_previous_7d>=2&&s.active_7d*2<s.active_previous_7d;
 const reason=status==='red'?'Uso bajo en las acciones observadas de Clock-in, Time Off, aprendizaje, decisiones de formación y acuses de asistencia.':
  status==='yellow'?'Adopción parcial; conviene acompañar al cliente.':
  'Buena actividad en las fuentes instrumentadas.';
 return {
  status,score,ratio7,ratio30,reason,
  recommendation:status==='red'?'Contactar al champion y revisar onboarding, soporte y módulos contratados.':
   status==='yellow'?'Programar seguimiento para ampliar la adopción y revisar barreras.':
   'Mantener seguimiento y validar oportunidades de crecimiento sin afectar al cliente.',
  partial:true,declining,
 };
}

/** Alerts are only emitted when there is historical evidence, after onboarding grace.
 * Monthly dedupe follows retention_alerts' existing semantics. No emails or pushes. */
export function customerAdoptionAlerts(s:CustomerUsageSnapshot|null,now=Date.now()):RetentionAlert[]{
 const h=evaluateCustomerAdoption(s,now);
 if(!s||h.status==='unknown')return [];
 const bucket=new Date(now).toISOString().slice(0,7);
 const detail={active_7d:s.active_7d,active_30d:s.active_30d,enabled_members:s.enabled_members,score:h.score};
 const alerts:RetentionAlert[]=[];
 if(h.status==='red'||h.status==='yellow')alerts.push({
  kind:'customer_low_adoption',severity:h.status==='red'?'critical':'warning',
  organization_id:null,user_id:null,crm_account_id:s.account_id,
  dedupe_key:`customer_low_adoption:${s.account_id}:${bucket}`,detail,
 });
 if(h.declining)alerts.push({
  kind:'customer_activity_drop',severity:'warning',
  organization_id:null,user_id:null,crm_account_id:s.account_id,
  dedupe_key:`customer_activity_drop:${s.account_id}:${bucket}`,
  detail:{...detail,active_previous_7d:s.active_previous_7d},
 });
 return alerts;
}
