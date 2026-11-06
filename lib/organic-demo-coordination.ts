/** Commercial demo handoff. These are manually reported coordination steps:
 * NOT provider availability, calendar booking, video link creation or attendance proof. */
export const DEMO_STATES=['requested','reviewing','proposal_ready','shared_manual','accepted_link','confirmed_manual','completed_manual','cancelled'] as const;
export type DemoState=typeof DEMO_STATES[number];
export const DEMO_LABELS:Record<DemoState,string>={
 requested:'Solicitud recibida',
 reviewing:'En revisión',
 proposal_ready:'Horario preparado (sin enviar)',
 shared_manual:'Lista para compartir manualmente · sin envío confirmado',
 accepted_link:'Interesado aceptó la propuesta · sin reserva',
 confirmed_manual:'Confirmación declarada por el equipo',
 completed_manual:'Resultado registrado por el equipo',
 cancelled:'Cerrada sin cita',
};
export type DemoCoordination={
 state:DemoState;proposed_at:string|null;
 calendar_reference:string|null;outcome:string|null;
 updated_at:string|null;
 history:{from:DemoState;to:DemoState;at:string;actor:string}[];
};
export type DemoAction='review'|'prepare'|'mark_shared'|'confirm_manual'|'complete'|'cancel';
export type DemoInput={action:DemoAction;timeLocal:string;reference:string;outcome:string;affirmed:boolean};
const ACTIONS:Record<DemoState,readonly DemoAction[]>={
 requested:['review','cancel'],
 reviewing:['prepare','cancel'],
 proposal_ready:['prepare','mark_shared','cancel'],
 shared_manual:['confirm_manual','cancel'],
 accepted_link:['confirm_manual','cancel'],
 confirmed_manual:['complete','cancel'],
 completed_manual:[],
 cancelled:[],
};
const isState=(value:unknown):value is DemoState=>typeof value==='string'&&(DEMO_STATES as readonly string[]).includes(value);
const uuid=/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

export function demoCoordination(detail:Record<string,unknown>|null|undefined):DemoCoordination{
 const d=detail?.demo_coordination;
 const o=d&&typeof d==='object'&&!Array.isArray(d)?d as Record<string,unknown>:{};
 const state=isState(o.state)?o.state:'requested';
 const history=Array.isArray(o.history)?o.history.filter((v):v is DemoCoordination['history'][number]=>{
  if(!v||typeof v!=='object')return false;
  const h=v as Record<string,unknown>;
  return isState(h.from)&&isState(h.to)&&typeof h.at==='string'&&typeof h.actor==='string'&&(uuid.test(h.actor)||h.actor==='prospect_link');
 }).slice(-20):[];
 return {
  state,proposed_at:typeof o.proposed_at==='string'?o.proposed_at:null,
  calendar_reference:typeof o.calendar_reference==='string'?o.calendar_reference:null,
  outcome:typeof o.outcome==='string'?o.outcome:null,
  updated_at:typeof o.updated_at==='string'?o.updated_at:null,
  history,
 };
}
export function demoAllowedActions(detail:Record<string,unknown>|null|undefined){
 return ACTIONS[demoCoordination(detail).state];
}
export function parseDemoInput(input:Record<string,string>):DemoInput|null{
 const action=input.action;
 if(!['review','prepare','mark_shared','confirm_manual','complete','cancel'].includes(action))return null;
 const timeLocal=(input.timeLocal??'').trim();
 const reference=(input.reference??'').trim();
 const outcome=(input.outcome??'').trim();
 if(timeLocal.length>16||reference.length>180||outcome.length>100)return null;
 return {action:action as DemoAction,timeLocal,reference,outcome,affirmed:input.affirmed==='yes'};
}
export function cdmxTimeToIso(local:string,now=Date.now()):string|null{
 // CDMX has observed UTC−06:00 year-round since the 2022 DST reform.
 // Explicit offset is intentional: never infer server region or user device TZ.
 if(!/^\d{4}-(0[1-9]|1[0-2])-(0[1-9]|[12]\d|3[01])T([01]\d|2[0-3]):[0-5]\d$/.test(local))return null;
 const utc=Date.parse(local+':00-06:00');
 if(!Number.isFinite(utc)||utc<now+30*60_000||utc>now+90*86400_000)return null;
 const roundtrip=new Intl.DateTimeFormat('sv-SE',{timeZone:'America/Mexico_City',year:'numeric',month:'2-digit',day:'2-digit',hour:'2-digit',minute:'2-digit',hourCycle:'h23'}).format(new Date(utc)).replace(' ','T');
 return roundtrip===local?new Date(utc).toISOString():null;
}
export function applyDemoAction(detail:Record<string,unknown>|null|undefined,input:DemoInput,actor:string,now=new Date()):Record<string,unknown>|null{
 if(!detail||detail.request_type!=='demo'||!uuid.test(actor))return null;
 const previous=demoCoordination(detail),from=previous.state;
 if(!ACTIONS[from].includes(input.action))return null;
 const next:DemoCoordination={...previous,history:[...previous.history].slice(-19)};
 switch(input.action){
  case 'review':next.state='reviewing';break;
  case 'prepare':{
   const proposed=cdmxTimeToIso(input.timeLocal,now.getTime());
   if(!proposed)return null;
   next.state='proposal_ready';next.proposed_at=proposed;next.calendar_reference=null;next.outcome=null;break;
  }
  case 'mark_shared':
   if(!next.proposed_at||Date.parse(next.proposed_at)<=now.getTime()||!input.affirmed)return null;
   next.state='shared_manual';break;
  case 'confirm_manual':
   if(!next.proposed_at||Date.parse(next.proposed_at)<=now.getTime()||!input.affirmed||
    !/^[\p{L}\p{N}][\p{L}\p{N} .:_/#-]{7,179}$/u.test(input.reference))return null;
   next.state='confirmed_manual';next.calendar_reference=input.reference;break;
  case 'complete':
   if(!next.proposed_at||Date.parse(next.proposed_at)>now.getTime()||!input.affirmed||!['held','no_show'].includes(input.outcome))return null;
   next.state='completed_manual';next.outcome=input.outcome;break;
  case 'cancel':
   next.state='cancelled';break;
 }
 next.updated_at=now.toISOString();
 next.history.push({from,to:next.state,at:next.updated_at,actor});
 return {...detail,demo_coordination:next};
}
/** Draft text for an operator to review/copy. Never sends, holds or books a time. */
export function demoProposalDraft(
 row:{contact_name:string|null;detail?:Record<string,unknown>|null},
 locale:'es'|'en'='es',now=Date.now(),
){
 const d=demoCoordination(row.detail);
 if(!['proposal_ready','shared_manual'].includes(d.state)||!d.proposed_at||Date.parse(d.proposed_at)<=now)return null;
 const clean=(row.contact_name??'').split(/\r|\n|\\+[rn]/)[0].replace(/[\u0000-\u001f\u007f]/g,' ').trim().split(/\s+/)[0].slice(0,48);
 const when=new Intl.DateTimeFormat(locale==='es'?'es-MX':'en-US',{
  timeZone:'America/Mexico_City',dateStyle:'full',timeStyle:'short',
 }).format(new Date(d.proposed_at));
 const text=locale==='es'
  ?['Hola'+(clean?' '+clean:'')+',','','Gracias por solicitar una demostración de Garciloga.',
    'Podemos proponerte el siguiente horario: '+when+' (hora de Ciudad de México).',
    'Por favor confírmanos si te funciona. Es una propuesta, no una reserva ni una reunión confirmada.',
    'La disponibilidad definitiva y el enlace de reunión se confirmarían por separado.','','Garciloga'].join('\n')
  :['Hello'+(clean?' '+clean:'')+',','','Thank you for requesting a Garciloga demo.',
    'We would like to propose: '+when+' (Mexico City time).',
    'Please let us know if this works for you. This is a proposal, not a booking or a confirmed meeting.',
    'Final availability and a meeting link would be confirmed separately.','','Garciloga'].join('\n');
 return {subject:locale==='es'?'Garciloga · propuesta de horario para demostración':'Garciloga · proposed demo time',text};
}

export function demoCoordinationSummary(rows:readonly {channel:string;detail?:Record<string,unknown>|null}[]){
 const counts=Object.fromEntries(DEMO_STATES.map(s=>[s,0])) as Record<DemoState,number>;
 for(const r of rows)if(r.channel==='web'&&r.detail?.request_type==='demo')counts[demoCoordination(r.detail).state]++;
 return {counts,total:Object.values(counts).reduce((a,b)=>a+b,0)};
}
