/** RET-05: CRM retention alerts. Pure rules over aggregated signals; the cron job stores
 * them with a dedupe key so a repeated run never duplicates an open alert. */
export type AlertKind='renewal_due'|'contract_expired'|'low_seat_usage'|'team_inactive'|'learner_inactive'|'deal_stalled'|'workforce_reduction'|'customer_low_adoption'|'customer_activity_drop';
export type AlertSeverity='info'|'warning'|'critical';
export type RetentionAlert={kind:AlertKind;severity:AlertSeverity;organization_id:string|null;user_id:string|null;crm_account_id:string|null;dedupe_key:string;detail:Record<string,number|string|null>};
export const RETENTION_THRESHOLDS={renewalDays:30,lowUsageRatio:0.5,inactiveDays:14,teamInactiveRatio:0.4,stalledDays:7} as const;
export const ALERT_LABELS:Record<AlertKind,string>={
 workforce_reduction:'Reducción de plantilla',renewal_due:'Renovación próxima',contract_expired:'Contrato vencido',low_seat_usage:'Asientos sin usar',
 team_inactive:'Equipo con baja actividad',learner_inactive:'Alumno de pago inactivo',deal_stalled:'Oportunidad sin seguimiento',
 customer_low_adoption:'Cliente con baja adopción de la plataforma',customer_activity_drop:'Caída reciente de actividad de un cliente',
};
export type OrgSignal={organization_id:string;name:string;seat_limit:number;used:number;active:boolean;valid_until:string;members:{user_id:string;last_seen:string|null}[]};
export type LearnerSignal={user_id:string;plan_name:string;last_seen:string|null;created_at:string};
export type DealSignal={id:string;stage:string;next_step_at:string|null;updated_at:string};
const days=(from:string|null,now:number)=>from?Math.floor((now-Date.parse(from))/86400000):Infinity;
// Monthly bucket: an alert resolved this month reopens next month if the signal persists.
const bucket=(now:number)=>new Date(now).toISOString().slice(0,7);

export function retentionAlerts({orgs=[],learners=[],deals=[]}:{orgs?:OrgSignal[];learners?:LearnerSignal[];deals?:DealSignal[]},now=Date.now()):RetentionAlert[]{
 const out:RetentionAlert[]=[],T=RETENTION_THRESHOLDS,b=bucket(now);
 for(const o of orgs){
  if(!o.active)continue;
  const left=Math.ceil((Date.parse(o.valid_until)-now)/86400000);
  if(left<=0)out.push({kind:'contract_expired',severity:'critical',organization_id:o.organization_id,user_id:null,crm_account_id:null,dedupe_key:`contract_expired:${o.organization_id}:${o.valid_until.slice(0,10)}`,detail:{days:left}});
  else if(left<=T.renewalDays)out.push({kind:'renewal_due',severity:left<=7?'critical':'warning',organization_id:o.organization_id,user_id:null,crm_account_id:null,dedupe_key:`renewal_due:${o.organization_id}:${o.valid_until.slice(0,10)}`,detail:{days:left}});
  if(o.seat_limit>=5&&o.used/o.seat_limit<T.lowUsageRatio)out.push({kind:'low_seat_usage',severity:'warning',organization_id:o.organization_id,user_id:null,crm_account_id:null,dedupe_key:`low_seat_usage:${o.organization_id}:${b}`,detail:{used:o.used,seat_limit:o.seat_limit}});
  if(o.members.length>=3){
   const inactive=o.members.filter(m=>days(m.last_seen,now)>=T.inactiveDays).length;
   if(inactive/o.members.length>=T.teamInactiveRatio)out.push({kind:'team_inactive',severity:inactive/o.members.length>=0.7?'critical':'warning',organization_id:o.organization_id,user_id:null,crm_account_id:null,dedupe_key:`team_inactive:${o.organization_id}:${b}`,detail:{inactive,members:o.members.length}});
  }
 }
 for(const l of learners){
  if(l.plan_name==='free'||days(l.created_at,now)<T.inactiveDays)continue;
  const idle=days(l.last_seen,now);
  if(idle>=T.inactiveDays)out.push({kind:'learner_inactive',severity:idle>=30?'critical':'warning',organization_id:null,user_id:l.user_id,crm_account_id:null,dedupe_key:`learner_inactive:${l.user_id}:${b}`,detail:{days:Number.isFinite(idle)?idle:null,plan:l.plan_name}});
 }
 for(const d of deals){
  if(d.stage==='won'||d.stage==='lost')continue;
  const late=d.next_step_at?days(d.next_step_at,now):days(d.updated_at,now)-T.stalledDays;
  if(late<0)continue;
  const idle=d.next_step_at?late:late+T.stalledDays;
  out.push({kind:'deal_stalled',severity:idle>=14?'warning':'info',organization_id:null,user_id:null,crm_account_id:d.id,dedupe_key:`deal_stalled:${d.id}:${b}`,detail:{days:idle}});
 }
 return out;
}

