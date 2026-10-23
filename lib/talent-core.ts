/**
 * RV-3 · EXP-ENT-03 Training Scheduler, EXP-ENT-04 Compliance Center, EXP-ENT-05 Internal Projects.
 * Pure state and form parsing; every rule is enforced again in SQL. Off unless the flag is "1".
 */
import {awardStatus,type Award} from './internal-credentials.ts';

export const talentCoreEnabled=(env:Record<string,string|undefined>=process.env)=>env.GARCILOGA_TALENT_CORE_ENABLED==='1';
export const ROLES=['owner','admin','manager','supervisor','learner'] as const;
export const MANAGER_ROLES=['owner','admin','manager','supervisor'];

// ── Compliance ──
export type Requirement={id:string;name:string;norm_label:string|null;credential_id:string;target_roles:string[];target_job_title:string|null;grace_days:number;active:boolean;created_at:string};
export type Member={user_id:string;role:string;job_title:string|null;member_kind?:string|null};
export type ComplianceStatus='compliant'|'expiring'|'due'|'overdue';
export const COMPLIANCE_LABELS:Record<ComplianceStatus,string>={compliant:'Cumple',expiring:'Por vencer',due:'En plazo',overdue:'Vencido'};

export function applies(r:Requirement,m:Member){
 if(!r.active||(m.member_kind??'employee')!=='employee')return false;
 if(r.target_roles.length&&!r.target_roles.includes(m.role))return false;
 return !r.target_job_title||(m.job_title??'').trim().toLowerCase()===r.target_job_title.trim().toLowerCase();
}
/** Status of one person for one requirement, from their awards of the linked credential. */
export function complianceStatus(r:Requirement,awards:readonly Award[],now=Date.now()):ComplianceStatus{
 const states=awards.filter(a=>a.credential_id===r.credential_id).map(a=>awardStatus(a,now));
 if(states.includes('active'))return 'compliant';
 if(states.includes('expiring'))return 'expiring';
 return Date.parse(r.created_at)+r.grace_days*86400000>now?'due':'overdue';
}
export function complianceMatrix(reqs:readonly Requirement[],members:readonly Member[],awards:readonly Award[],now=Date.now()){
 const byUser=new Map<string,Award[]>();for(const a of awards){const l=byUser.get(a.user_id)??[];l.push(a);byUser.set(a.user_id,l);}
 const rows=[] as {user_id:string;requirement_id:string;status:ComplianceStatus}[];
 for(const r of reqs)for(const m of members)if(applies(r,m))rows.push({user_id:m.user_id,requirement_id:r.id,status:complianceStatus(r,byUser.get(m.user_id)??[],now)});
 const counts:Record<ComplianceStatus,number>={compliant:0,expiring:0,due:0,overdue:0};for(const x of rows)counts[x.status]++;
 const rate=rows.length?Math.round((counts.compliant+counts.expiring)/rows.length*100):null;
 return {rows,counts,rate};
}
export function parseRequirementForm(f:{name:unknown;norm:unknown;credential:unknown;roles:unknown[];job_title:unknown;grace:unknown}){
 const name=String(f.name??'').trim(),norm=String(f.norm??'').trim(),credential=String(f.credential??''),job=String(f.job_title??'').trim(),grace=Number(f.grace);
 const roles=[...new Set(f.roles.map(String))];
 if(name.length<3||name.length>120||norm.length===1||norm.length>120||job.length===1||job.length>120||!Number.isInteger(grace)||grace<0||grace>180)return null;
 if(roles.some(r=>!(ROLES as readonly string[]).includes(r)))return null;
 return {name,norm:norm||null,credential,roles,job_title:job||null,grace};
}

// ── Scheduler ──
export type Slot={starts_at:string;ends_at:string};
export const overlaps=(a:Slot,b:Slot)=>Date.parse(a.starts_at)<Date.parse(b.ends_at)&&Date.parse(b.starts_at)<Date.parse(a.ends_at);
/** People who cannot take this slot: already enrolled elsewhere at the same time or declared unavailable. */
export function conflicts(slot:Slot&{id?:string},busy:readonly (Slot&{user_id:string;session_id?:string})[]){
 return new Set(busy.filter(b=>b.session_id!==slot.id&&overlaps(slot,b)).map(b=>b.user_id));
}
/** Parses datetime-local values in a known UTC offset (minutes, as Date#getTimezoneOffset). */
export function parseLocal(v:unknown,offsetMinutes:number){
 const s=String(v??'');if(!/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/.test(s)||!Number.isInteger(offsetMinutes)||Math.abs(offsetMinutes)>840)return null;
 const t=Date.parse(s+':00Z');return Number.isNaN(t)?null:new Date(t+offsetMinutes*60000).toISOString();
}
export function parseSessionForm(f:{title:unknown;starts:unknown;ends:unknown;tz:unknown;capacity:unknown;location:unknown},now=Date.now()){
 const title=String(f.title??'').trim(),location=String(f.location??'').trim(),capacity=Number(f.capacity),tz=Number(f.tz);
 const starts=parseLocal(f.starts,tz),ends=parseLocal(f.ends,tz);
 if(title.length<3||title.length>160||location.length>200||!Number.isInteger(capacity)||capacity<1||capacity>500||!starts||!ends)return null;
 const a=Date.parse(starts),b=Date.parse(ends);if(a<=now||b<=a||b-a>12*3600000)return null;
 return {title,location:location||null,capacity,starts,ends};
}

// ── Internal projects ──
export const PARTICIPATION_LABELS:Record<string,string>={applied:'Postulación enviada',accepted:'Participando',declined:'No avanzó',withdrawn:'Retirada',completed:'Completado'};
export const EVALUATION_LABELS:Record<string,string>={meets:'Cumple lo esperado',developing:'En desarrollo'};
export function parseProjectForm(f:{title:unknown;summary:unknown;skills:unknown;slots:unknown;hours:unknown}){
 const title=String(f.title??'').trim(),summary=String(f.summary??'').trim(),slots=Number(f.slots),hours=Number(f.hours);
 const skills=[...new Set(String(f.skills??'').split(',').map(s=>s.trim()).filter(Boolean))];
 if(title.length<3||title.length>160||summary.length<20||summary.length>2000||skills.length>10||skills.some(s=>s.length>60)||!Number.isInteger(slots)||slots<1||slots>50||!Number.isInteger(hours)||hours<1||hours>40)return null;
 return {title,summary,skills,slots,hours};
}

export const TALENT_ERRORS:Record<string,string>={INVALID_INPUT:'Revisa los datos del formulario.',FORBIDDEN:'No tienes permiso para esta acción.',FORBIDDEN_TARGET:'No puedes gestionar a esa persona.',
 NOT_FOUND:'No encontramos el registro.',NOT_CURRENT:'Ese registro ya no admite este cambio.',INVALID_CREDENTIAL:'Elige una credencial activa de tu empresa.',DUPLICATE_NAME:'Ya existe un registro con ese nombre.',
 PAST_DATE:'La fecha debe ser futura.',FULL:'No quedan lugares disponibles.',SCHEDULE_CONFLICT:'La persona ya tiene otra sesión o declaró indisponibilidad en ese horario.',ALREADY_ENROLLED:'Ya está inscrita o postulada.',
 SELF_REVIEW:'Nadie puede decidir ni evaluar su propia participación.',EVIDENCE_REQUIRED:'Primero la persona debe registrar su evidencia.',NOTE_REQUIRED:'Agrega una nota suficiente (mínimo indicado).',
 LIMIT_REACHED:'Alcanzaste el máximo de periodos declarados.',INVALID_ACTIVITIES:'La actividad ya no está disponible.',INVALID_STATUS:'Acción no válida.',DNS_PENDING:'Aún no encontramos el registro TXT en el DNS; puede tardar en propagarse.',SEAT_LIMIT:'No quedan asientos disponibles en el contrato.',SAVE_FAILED:'No se pudo guardar. Inténtalo de nuevo.'};
const KNOWN=Object.keys(TALENT_ERRORS).filter(k=>k!=='INVALID_INPUT'&&k!=='SAVE_FAILED'&&k!=='DUPLICATE_NAME')
 .sort((a,b)=>b.length-a.length);
/** Maps a Postgres error to a known code; longest match first so FORBIDDEN_TARGET wins over FORBIDDEN. */
export const talentError=(e:{message?:string;code?:string})=>e.code==='23505'?'DUPLICATE_NAME':KNOWN.find(k=>e.message?.includes(k))??'SAVE_FAILED';
