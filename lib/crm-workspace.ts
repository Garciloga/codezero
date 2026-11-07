/** CRM-02: pure, read-only derivations for the premium owner CRM workspace.
 * Every figure comes from a stored record; nothing is estimated except the
 * pipeline forecast already labelled as such by lib/crm. No function writes or
 * copies financial records: ledger figures are summed for display only. */
import {CRM_STAGES,type CrmStage} from './crm.ts';

export const CRM_VIEWS=['resumen','pipeline','cuentas','empresas','servicios','actividad'] as const;
export type CrmView=typeof CRM_VIEWS[number];
export const CRM_VIEW_LABELS:Record<CrmView,string>={resumen:'Resumen',pipeline:'Pipeline',cuentas:'Prospectos y clientes',empresas:'Empresas',servicios:'Suscripciones y servicios',actividad:'Actividad y tareas'};
export const parseCrmView=(v:unknown):CrmView=>(CRM_VIEWS as readonly string[]).includes(String(v))?v as CrmView:'resumen';

/** Prospect = not yet engaged; opportunity = active sales conversation; client = won. */
export const CRM_SEGMENTS=['prospectos','oportunidades','clientes','perdidos'] as const;
export type CrmSegment=typeof CRM_SEGMENTS[number];
export const CRM_SEGMENT_LABELS:Record<CrmSegment,string>={prospectos:'Prospectos',oportunidades:'Oportunidades',clientes:'Clientes',perdidos:'Perdidos'};
export function crmSegment(stage:CrmStage):CrmSegment{
 if(['lead','contacting','contacted','nurture'].includes(stage))return 'prospectos';
 if(['qualified','demo','proposal','negotiation','on_hold'].includes(stage))return 'oportunidades';
 return stage==='won'?'clientes':'perdidos';
}

export type CrmRow={id:string;name:string;stage:CrmStage;source:string;next_step_at:string|null;crm_contacts:{full_name:string|null;email:string|null;phone:string|null}[]};
export type CrmFilter={q?:string;stage?:string;source?:string;segment?:string};
/** Case- and accent-insensitive search over account name and contacts. */
const fold=(s:string)=>s.normalize('NFD').replace(/[̀-ͯ]/g,'').toLowerCase();
export function filterCrmRows<T extends CrmRow>(rows:T[],f:CrmFilter):T[]{
 const q=fold((f.q??'').trim().slice(0,120));
 return rows.filter(r=>{
  if(f.stage&&(CRM_STAGES as readonly string[]).includes(f.stage)&&r.stage!==f.stage)return false;
  if(f.source&&r.source!==f.source)return false;
  if(f.segment&&(CRM_SEGMENTS as readonly string[]).includes(f.segment)&&crmSegment(r.stage)!==f.segment)return false;
  if(!q)return true;
  return [r.name,...r.crm_contacts.flatMap(c=>[c.full_name,c.email,c.phone])].some(v=>v&&fold(v).includes(q));
 });
}

export type CrmTask={id:string;name:string;next_step:string|null;next_step_at:string;bucket:'vencida'|'hoy'|'semana'|'despues'};
/** Open follow-ups (next steps) of active opportunities, oldest first. */
export function crmTasks(rows:{id:string;name:string;stage:CrmStage;next_step:string|null;next_step_at:string|null}[],now=new Date()):CrmTask[]{
 const day=now.toISOString().slice(0,10),week=new Date(now.getTime()+7*864e5).toISOString().slice(0,10);
 return rows.filter(r=>r.stage!=='won'&&r.stage!=='lost'&&r.next_step_at&&Number.isFinite(Date.parse(r.next_step_at)))
  .map(r=>{const at=r.next_step_at!,d=at.slice(0,10);
   const bucket:CrmTask['bucket']=Date.parse(at)<now.getTime()&&d<day?'vencida':d===day?'hoy':d<=week?'semana':'despues';
   return {id:r.id,name:r.name,next_step:r.next_step,next_step_at:at,bucket};})
  .sort((a,b)=>Date.parse(a.next_step_at)-Date.parse(b.next_step_at));
}

export type Contract={organization_id:string;plan_name:string;seat_limit:number;valid_until:string;active:boolean};
export type TalentSub={organization_id:string;plan:string;status:string;current_period_end:string|null};
/** Contract and subscription health. Counts records; never infers revenue. */
export function serviceHealth(contracts:Contract[],subs:TalentSub[],now=new Date(),windowDays=60){
 const t=now.getTime(),limit=t+windowDays*864e5;
 const active=contracts.filter(c=>c.active&&Date.parse(c.valid_until)>=t);
 const renewals=active.filter(c=>Date.parse(c.valid_until)<=limit).sort((a,b)=>Date.parse(a.valid_until)-Date.parse(b.valid_until));
 const expired=contracts.filter(c=>c.active&&Date.parse(c.valid_until)<t);
 const inactive=contracts.filter(c=>!c.active);
 const subStatus:Record<string,number>={trialing:0,active:0,past_due:0,canceled:0,paused:0};
 for(const s of subs)subStatus[s.status]=(subStatus[s.status]??0)+1;
 const subRenewals=subs.filter(s=>(s.status==='active'||s.status==='trialing')&&s.current_period_end&&Date.parse(s.current_period_end)>=t&&Date.parse(s.current_period_end)<=limit);
 return {activeContracts:active.length,contractedSeats:active.reduce((n,c)=>n+c.seat_limit,0),renewals,expired,inactive:inactive.length,subStatus,subRenewals,cancellations:subStatus.canceled};
}

export type LedgerRow={kind:'income'|'expense';amount_net:number|string;iva_amount:number|string;withheld_isr:number|string;withheld_iva:number|string;status:string};
const c=(v:number|string|null|undefined)=>{const n=Number(v);return v==null||!Number.isFinite(n)?0:Math.round(n*100);};
/** Confirmed ledger entries only (voids excluded). Taxes are as recorded, not a tax return. */
export function ledgerTaxes(rows:LedgerRow[]){
 let ivaCharged=0,ivaPaid=0,withheld=0,income=0,expense=0,count=0;
 for(const r of rows){if(r.status!=='confirmed')continue;count++;
  if(r.kind==='income'){income+=c(r.amount_net);ivaCharged+=c(r.iva_amount);}
  else{expense+=c(r.amount_net);ivaPaid+=c(r.iva_amount);withheld+=c(r.withheld_isr)+c(r.withheld_iva);}}
 return {incomeCents:income,expenseCents:expense,marginCents:income-expense,ivaChargedCents:ivaCharged,ivaPaidCents:ivaPaid,withheldCents:withheld,count};
}
