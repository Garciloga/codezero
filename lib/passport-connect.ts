/**
 * RV-3 · EXP-ENT-09 Skill Passport y EXP-ENT-08 Garciloga Connect (básico): tokens, allowlist de
 * webhooks, mensajes sin datos personales y feed ICS. Las reglas se repiten en SQL.
 */
import {createHash,randomBytes} from 'node:crypto';

export const newToken=()=>randomBytes(32).toString('hex');
export const tokenHash=(token:string)=>createHash('sha256').update(token).digest('hex');
export const validToken=(t:unknown):t is string=>typeof t==='string'&&/^[a-f0-9]{64}$/.test(t);

export const CONNECT_EVENTS={'training.scheduled':'Nuevas sesiones de formación','project.published':'Nuevos proyectos internos','compliance.digest':'Resumen semanal de formación obligatoria (sin nombres)'} as const;
export type ConnectEvent=keyof typeof CONNECT_EVENTS;
export const PROVIDERS={slack:'Slack',teams:'Microsoft Teams'} as const;
export type Provider=keyof typeof PROVIDERS;

/** Same allowlist as SQL. Blocks any other host so the runner can never be pointed at internal addresses. */
export function allowedWebhook(provider:string,raw:string){
 let u:URL;try{u=new URL(raw);}catch{return false;}
 if(u.protocol!=='https:'||u.username||u.password||(u.port&&u.port!=='443')||raw.length>600)return false;
 if(provider==='slack')return u.hostname==='hooks.slack.com'&&/^\/services\/[A-Za-z0-9/_-]+$/.test(u.pathname);
 if(provider==='teams')return /^([a-z0-9-]+\.)+(webhook\.office\.com|logic\.azure\.com|environment\.api\.powerplatform\.com)$/.test(u.hostname);
 return false;
}
export function parseConnectorForm(f:{provider:unknown;label:unknown;url:unknown;events:unknown[]}){
 const provider=String(f.provider??''),label=String(f.label??'').trim(),url=String(f.url??'').trim();
 const events=[...new Set(f.events.map(String))].filter(e=>e in CONNECT_EVENTS);
 if(!(provider in PROVIDERS)||label.length<2||label.length>80||!events.length||events.length!==new Set(f.events.map(String)).size||!allowedWebhook(provider,url))return null;
 return {provider:provider as Provider,label,url,events};
}
/** Body for each provider. Slack incoming webhooks take {text}; Teams workflows accept an Adaptive Card. */
export function webhookBody(provider:Provider,text:string,link:string){
 if(provider==='slack')return {text:`${text}\n<${link}|Abrir en Garciloga>`};
 return {type:'message',attachments:[{contentType:'application/vnd.microsoft.card.adaptive',content:{$schema:'http://adaptivecards.io/schemas/adaptive-card.json',type:'AdaptiveCard',version:'1.4',
  body:[{type:'TextBlock',text,wrap:true}],actions:[{type:'Action.OpenUrl',title:'Abrir en Garciloga',url:link}]}}]};
}

export const passportDays=(v:unknown)=>{const n=Number(v);return Number.isInteger(n)&&[7,30,90,180,365].includes(n)?n:null;};
export const PASSPORT_STATUS:Record<string,string>={valid:'Vigente',expired:'Vencida',revoked:'Revocada',renewed:'Renovada'};

// ── ICS (RFC 5545) ──
const icsText=(s:string)=>s.replace(/\\/g,'\\\\').replace(/;/g,'\\;').replace(/,/g,'\\,').replace(/\r?\n/g,'\\n');
const icsDate=(iso:string)=>new Date(iso).toISOString().replace(/[-:]/g,'').replace(/\.\d{3}/,'');
/** Folds lines at 75 octets as RFC 5545 requires. */
const fold=(line:string)=>{const out:string[]=[];let cur='',bytes=0;for(const ch of line){const b=Buffer.byteLength(ch);if(bytes+b>(out.length?74:75)){out.push(cur);cur='';bytes=0;}cur+=ch;bytes+=b;}out.push(cur);return out.join('\r\n ');};
export type FeedSession={id:string;title:string;starts_at:string;ends_at:string;location:string|null;status:string;updated_at:string};
export function buildIcs(sessions:readonly FeedSession[],appUrl:string){
 const lines=['BEGIN:VCALENDAR','VERSION:2.0','PRODID:-//Garciloga//Agenda de formacion//ES','CALSCALE:GREGORIAN','METHOD:PUBLISH','X-WR-CALNAME:Garciloga · formación'];
 for(const s of sessions)lines.push('BEGIN:VEVENT',`UID:${s.id}@garciloga`,`DTSTAMP:${icsDate(s.updated_at)}`,`DTSTART:${icsDate(s.starts_at)}`,`DTEND:${icsDate(s.ends_at)}`,
  `SUMMARY:${icsText(s.title)}`,...(s.location?[`LOCATION:${icsText(s.location)}`]:[]),`STATUS:${s.status==='cancelled'?'CANCELLED':'CONFIRMED'}`,`URL:${appUrl}`,'END:VEVENT');
 lines.push('END:VCALENDAR');
 return lines.map(fold).join('\r\n')+'\r\n';
}
