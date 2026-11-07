/** CRM-01: prospects, contacts and closed sales. Pure policy shared by UI, API and tests;
 * the database RPC enforces the same transitions so a client cannot skip them. */
export const CRM_STAGES=['lead','contacting','contacted','qualified','demo','proposal','negotiation','nurture','on_hold','won','lost'] as const;
export type CrmStage=typeof CRM_STAGES[number];
/** Main conversion path and temporary detours. All other stages remain part of the same account. */
export const CRM_MAIN_FLOW=['lead','contacting','contacted','qualified','demo','proposal','negotiation','won'] as const;
export const CRM_ALTERNATE_STAGES=['nurture','on_hold','lost'] as const;
export const CRM_STAGE_LABELS:Record<CrmStage,string>={
 lead:'Prospecto',contacting:'Intentando contactar',contacted:'Contactado',qualified:'Calificado',
 demo:'Demostración',proposal:'Propuesta enviada',negotiation:'Negociación',
 nurture:'Seguimiento futuro',on_hold:'En pausa',won:'Venta cerrada',lost:'Perdido'
};
export const CRM_SOURCES=['web','referral','event','outbound','linkedin','other'] as const;
export const CRM_SOURCE_LABELS:Record<typeof CRM_SOURCES[number],string>={web:'Sitio web',referral:'Recomendación',event:'Evento',outbound:'Prospección directa',linkedin:'LinkedIn',other:'Otro'};
export const CRM_LOST_REASONS=['price','timing','no_budget','competitor','no_response','not_fit','other'] as const;
export const CRM_LOST_LABELS:Record<typeof CRM_LOST_REASONS[number],string>={price:'Precio',timing:'No es el momento',no_budget:'Sin presupuesto',competitor:'Eligió otra opción',no_response:'Sin respuesta',not_fit:'No encaja',other:'Otro'};
const NEXT:Record<CrmStage,readonly CrmStage[]>={
 lead:['contacting','contacted','nurture','lost'],
 contacting:['contacted','nurture','on_hold','lost'],
 contacted:['qualified','demo','proposal','nurture','on_hold','lost'],
 qualified:['demo','proposal','nurture','on_hold','lost'],
 demo:['qualified','proposal','nurture','on_hold','lost'],
 proposal:['demo','negotiation','won','nurture','on_hold','lost'],
 negotiation:['proposal','won','nurture','on_hold','lost'],
 nurture:['contacting','contacted','qualified','demo','proposal','negotiation','on_hold','lost'],
 on_hold:['contacting','contacted','qualified','demo','proposal','negotiation','nurture','lost'],
 // Closed-won is immutable; closed-lost may start a fresh cycle with its history retained.
 won:[],lost:['lead'],
};
export const crmCanMove=(from:CrmStage,to:CrmStage)=>NEXT[from].includes(to);
export const isCrmStage=(value:unknown):value is CrmStage=>typeof value==='string'&&(CRM_STAGES as readonly string[]).includes(value);

export type CrmDeal={id:string;name:string;stage:CrmStage;expected_seats:number|null;expected_mxn_cents:number|null;next_step_at:string|null;updated_at:string;closed_at:string|null};
/** Pipeline summary in MXN cents. Weighted values are a forecast, never revenue. */
const WEIGHT:Record<CrmStage,number>={lead:0.05,contacting:0.08,contacted:0.15,qualified:0.25,demo:0.35,proposal:0.6,negotiation:0.75,nurture:0.03,on_hold:0.05,won:1,lost:0};
export function crmPipeline(deals:CrmDeal[],now=new Date()){
 const byStage=Object.fromEntries(CRM_STAGES.map(s=>[s,{count:0,cents:0}])) as Record<CrmStage,{count:number;cents:number}>;
 let weighted=0,overdue=0,wonThisMonth=0;
 const month=now.toISOString().slice(0,7);
 for(const d of deals){
  const cents=Math.max(0,d.expected_mxn_cents??0);byStage[d.stage].count++;byStage[d.stage].cents+=cents;
  if(d.stage!=='won'&&d.stage!=='lost'){weighted+=cents*WEIGHT[d.stage];if(d.next_step_at&&Date.parse(d.next_step_at)<now.getTime())overdue++;}
  if(d.stage==='won'&&d.closed_at?.slice(0,7)===month)wonThisMonth+=cents;
 }
 const closed=byStage.won.count+byStage.lost.count;
 return {byStage,weightedCents:Math.round(weighted),overdue,wonThisMonthCents:wonThisMonth,winRate:closed?byStage.won.count/closed:null};
}
export const formatMxn=(cents:number|null|undefined)=>cents==null?'—':new Intl.NumberFormat('es-MX',{style:'currency',currency:'MXN',maximumFractionDigits:0}).format(cents/100);

export type CrmInput={name:string;source:string;contact_name:string;contact_email:string;contact_phone:string;expected_seats:string;expected_mxn:string;next_step:string;next_step_at:string};
export function parseCrmAccount(input:CrmInput){
 const name=input.name.trim(),email=input.contact_email.trim().toLowerCase(),phone=input.contact_phone.replace(/[^\d+]/g,''),seats=input.expected_seats.trim(),mxn=input.expected_mxn.trim().replace(/[,\s$]/g,'');
 if(name.length<2||name.length>160)return null;
 if(!(CRM_SOURCES as readonly string[]).includes(input.source))return null;
 if(email&&!/^[^\s@]{1,64}@[^\s@]{1,190}\.[^\s@]{2,}$/.test(email))return null;
 if(phone&&!/^\+?\d{7,15}$/.test(phone))return null;
 if(seats&&!(/^\d{1,6}$/.test(seats)&&Number(seats)>=1))return null;
 if(mxn&&!/^\d{1,9}(\.\d{1,2})?$/.test(mxn))return null;
 if(input.next_step.length>300||input.contact_name.length>120)return null;
 if(input.next_step_at&&Number.isNaN(Date.parse(input.next_step_at)))return null;
 return {name,source:input.source,contact_name:input.contact_name.trim()||null,contact_email:email||null,contact_phone:phone||null,expected_seats:seats?Number(seats):null,expected_mxn_cents:mxn?Math.round(Number(mxn)*100):null,next_step:input.next_step.trim()||null,next_step_at:input.next_step_at?new Date(input.next_step_at).toISOString():null};
}
