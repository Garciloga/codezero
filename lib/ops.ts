/** Lote 2 · F7/F8 pure helpers: connectors, templates and provider webhook verification. No I/O here. */
import {createHmac,timingSafeEqual} from 'node:crypto';
export type Connector={key:'resend'|'stripe'|'sat'|'supabase_scheduler'|'pac';label:string;purpose:string;env:string[];optional?:boolean};
// Credentials stay in Vercel/Vault; the panel only reports whether each one is present.
export const CONNECTORS:Connector[]=[
 {key:'resend',label:'Resend',purpose:'Envío de correo y eventos de entrega',env:['RESEND_API_KEY','RESEND_WEBHOOK_SECRET']},
 {key:'stripe',label:'Stripe',purpose:'Importación de saldo y payouts (solo lectura)',env:['STRIPE_SECRET_KEY']},
 {key:'sat',label:'SAT · consulta CFDI',purpose:'Estado público de CFDI',env:[]},
 {key:'supabase_scheduler',label:'Programador Supabase',purpose:'Llama /api/cron/ops cada 5 minutos',env:['GARCILOGA_BLOCK_A_WORKER_SECRET_20261021']},
 {key:'pac',label:'PAC · Facturama',purpose:'Timbrado CFDI (apagado hasta contratar)',env:['CFDI_PAC_USER','CFDI_PAC_PASSWORD'],optional:true}];
export function connectorStatus(env:Record<string,string|undefined>=process.env){
 return CONNECTORS.map(c=>{const missing=c.env.filter(k=>!env[k]);return {...c,configured:missing.length===0,missing};});
}
/** Per-provider request budget per minute; the runner stops a provider's jobs once it is spent. */
export const PROVIDER_LIMITS:Record<string,number>={resend:20,stripe:30,sat:20,connect:30};
export type JobKind='notify.dispatch'|'finance.daily'|'credentials.reminders'|'compliance.reminders'|'connect.deliver'|'connect.digest'|'webhook.deliver'|'integrations.sync'|'calendar.import';
export const JOB_PROVIDERS:Record<JobKind,string[]>={'notify.dispatch':['resend'],'finance.daily':['stripe','sat'],'credentials.reminders':[],'compliance.reminders':[],'connect.deliver':['connect'],'connect.digest':[],'webhook.deliver':[],'integrations.sync':[],'calendar.import':[]};
export const jobKindOk=(s:string):s is JobKind=>Object.hasOwn(JOB_PROVIDERS,s);

/** Resend signs webhooks with Svix: HMAC-SHA256 over «id.timestamp.body» using the base64 secret after «whsec_». */
export function verifyResendWebhook(secret:string,headers:{id:string|null;timestamp:string|null;signature:string|null},body:string,now=Date.now()){
 if(!secret?.startsWith('whsec_')||!headers.id||!headers.timestamp||!headers.signature)return false;
 const ts=Number(headers.timestamp);if(!Number.isInteger(ts)||Math.abs(now/1000-ts)>300)return false;
 let key:Buffer;try{key=Buffer.from(secret.slice(6),'base64');}catch{return false;}if(!key.length)return false;
 const expected=createHmac('sha256',key).update(`${headers.id}.${headers.timestamp}.${body}`).digest();
 return headers.signature.split(' ').some(part=>{const [version,value]=part.split(',');if(version!=='v1'||!value)return false;
  const given=Buffer.from(value,'base64');return given.length===expected.length&&timingSafeEqual(given,expected);});
}
export type DeliveryEvent={event_id:string;provider_id:string;type:string;occurred_at:string};
const TRACKED=new Set(['email.sent','email.delivered','email.delivery_delayed','email.bounced','email.complained']);
export function parseResendEvent(id:string,body:string):DeliveryEvent|null{
 let json:{type?:unknown;created_at?:unknown;data?:{email_id?:unknown;created_at?:unknown}};try{json=JSON.parse(body);}catch{return null;}
 if(typeof json?.type!=='string'||!TRACKED.has(json.type))return null;
 const provider=json.data?.email_id;if(typeof provider!=='string'||!/^[A-Za-z0-9-]{8,120}$/.test(provider))return null;
 const at=typeof json.created_at==='string'&&Number.isFinite(Date.parse(json.created_at))?new Date(json.created_at).toISOString():new Date().toISOString();
 return /^[A-Za-z0-9_.-]{3,120}$/.test(id)?{event_id:id,provider_id:provider,type:json.type,occurred_at:at}:null;
}
/** Plain-text templates. Values are single-line to keep headers and bodies free of injected lines. */
const line=(s:unknown)=>String(s??'').replace(/[\r\n]+/g,' ').trim().slice(0,300);
export const TEMPLATES={
 'finance.alert_digest':(v:{lines:string[];url:string})=>({subject:`Garciloga Finanzas: ${v.lines.length} aviso${v.lines.length===1?'':'s'} pendiente${v.lines.length===1?'':'s'}`,
  text:`Avisos de Finanzas de Garciloga:\n\n${v.lines.map(l=>'• '+line(l)).join('\n')}\n\nRevísalos en ${line(v.url)}.\nEste correo no autoriza pagos ni sustituye la revisión contable.`}),
 'ops.dead_letter':(v:{kind:string;error:string;url:string})=>({subject:`Garciloga Operación: trabajo ${line(v.kind)} sin completar`,
  text:`El trabajo ${line(v.kind)} agotó sus reintentos.\nÚltimo error: ${line(v.error)||'sin detalle'}\n\nRevísalo y reintenta desde ${line(v.url)}.`})
} as const;
export type TemplateKey=keyof typeof TEMPLATES;
export function render<K extends TemplateKey>(key:K,values:Parameters<typeof TEMPLATES[K]>[0]){return (TEMPLATES[key] as (v:typeof values)=>{subject:string;text:string})(values);}
/** Provider responses: 4xx (except 408/429) are permanent and go straight to the dead-letter state. */
export const retryableStatus=(status:number)=>status>=500||status===408||status===429;
