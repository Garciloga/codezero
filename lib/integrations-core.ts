/**
 * RV-3 · Connect avanzado (SCIM 2.0, webhooks firmados, HRIS/CRM, calendario, SSO). Lógica pura y
 * comprobable: cifrado de secretos, firma, direcciones privadas, SCIM y ocupado/libre desde ICS.
 */
import {createCipheriv,createDecipheriv,createHash,createHmac,randomBytes,timingSafeEqual} from 'node:crypto';

export const integrationsEnabled=(env:Record<string,string|undefined>=process.env)=>env.GARCILOGA_INTEGRATIONS_ENABLED==='1'&&env.GARCILOGA_TALENT_CORE_ENABLED==='1'&&!!env.GARCILOGA_INTEGRATIONS_KEY;
export const ssoEnabled=(env:Record<string,string|undefined>=process.env)=>env.GARCILOGA_SSO_ENABLED==='1';

// ── Secretos (AES-256-GCM, clave derivada de GARCILOGA_INTEGRATIONS_KEY) ──
const key=(secret:string|undefined)=>{if(!secret||secret.length<32)throw Error('INTEGRATIONS_KEY_MISSING');return createHash('sha256').update('garciloga-integrations-v1:'+secret).digest();};
export function seal(plain:string,secret=process.env.GARCILOGA_INTEGRATIONS_KEY){
 const iv=randomBytes(12),c=createCipheriv('aes-256-gcm',key(secret),iv);const body=Buffer.concat([c.update(plain,'utf8'),c.final()]);
 return 'v1.'+Buffer.concat([iv,c.getAuthTag(),body]).toString('base64url');
}
export function unseal(value:string,secret=process.env.GARCILOGA_INTEGRATIONS_KEY){
 if(!value.startsWith('v1.'))throw Error('SECRET_UNREADABLE');const raw=Buffer.from(value.slice(3),'base64url');
 const d=createDecipheriv('aes-256-gcm',key(secret),raw.subarray(0,12));d.setAuthTag(raw.subarray(12,28));
 return Buffer.concat([d.update(raw.subarray(28)),d.final()]).toString('utf8');
}

// ── Webhooks firmados (estilo Stripe: t=timestamp,v1=HMAC-SHA256(t.body)) ──
export const webhookSignature=(secret:string,timestamp:number,body:string)=>`t=${timestamp},v1=${createHmac('sha256',secret).update(`${timestamp}.${body}`).digest('hex')}`;
/** Reference verifier for receivers (documented); rejects signatures older than the tolerance. */
export function verifyWebhookSignature(secret:string,header:string,body:string,now=Date.now(),toleranceSec=300){
 const parts=Object.fromEntries(header.split(',').map(p=>p.split('=') as [string,string]));const t=Number(parts.t);
 if(!Number.isInteger(t)||Math.abs(now/1000-t)>toleranceSec||!/^[a-f0-9]{64}$/.test(parts.v1??''))return false;
 const expected=Buffer.from(webhookSignature(secret,t,body).split('v1=')[1],'hex');return timingSafeEqual(expected,Buffer.from(parts.v1,'hex'));
}
export const WEBHOOK_EVENTS={'member.joined':'Alta de persona','member.left':'Baja de persona','credential.awarded':'Credencial otorgada o renovada','training.attended':'Asistencia a sesión','project.completed':'Proyecto interno evaluado','compliance.overdue':'Requisito obligatorio vencido'} as const;

// ── Redes privadas (SSRF): IPv4/IPv6 reservadas ──
export function privateAddress(ip:string){
 const v4=ip.startsWith('::ffff:')?ip.slice(7):ip;
 if(/^\d+\.\d+\.\d+\.\d+$/.test(v4)){const [a,b]=v4.split('.').map(Number);
  return a===0||a===10||a===127||a>=224||a===169&&b===254||a===172&&b>=16&&b<=31||a===192&&b===168||a===100&&b>=64&&b<=127||a===192&&b===0||a===198&&(b===18||b===19);}
 const x=ip.toLowerCase();return x==='::'||x==='::1'||/^f[cd]/.test(x)||/^fe[89ab]/.test(x)||x.startsWith('ff')||x.startsWith('2001:db8');
}
export function publicHttpsUrl(raw:string){
 let u:URL;try{u=new URL(raw);}catch{return null;}
 if(u.protocol!=='https:'||u.username||u.password||(u.port&&u.port!=='443')||raw.length>2000)return null;
 const h=u.hostname.toLowerCase();if(!/\.[a-z]{2,}$/.test(h)||/\.(local|internal|localhost)$/.test(h)||h==='localhost')return null;
 return u;
}

// ── SCIM 2.0 ──
export const SCIM_USER='urn:ietf:params:scim:schemas:core:2.0:User',SCIM_LIST='urn:ietf:params:scim:api:messages:2.0:ListResponse',SCIM_ERROR='urn:ietf:params:scim:api:messages:2.0:Error',SCIM_PATCH='urn:ietf:params:scim:api:messages:2.0:PatchOp';
export type Identity={id:string;user_name:string;external_id:string|null;display_name:string|null;active:boolean;created_at:string;updated_at:string};
export const scimUser=(i:Identity,base:string)=>({schemas:[SCIM_USER],id:i.id,externalId:i.external_id??undefined,userName:i.user_name,displayName:i.display_name??undefined,
 emails:[{value:i.user_name,primary:true,type:'work'}],active:i.active,meta:{resourceType:'User',created:i.created_at,lastModified:i.updated_at,location:`${base}/Users/${i.id}`}});
export const scimError=(status:number,detail:string,scimType?:string)=>Response.json({schemas:[SCIM_ERROR],status:String(status),detail,...(scimType?{scimType}:{})},{status,headers:{'Content-Type':'application/scim+json'}});
/** Supports the filters identity providers actually send: userName eq "x" and externalId eq "x". */
export function scimFilter(f:string|null){
 if(!f)return null;const m=/^\s*(userName|externalId)\s+eq\s+"([^"]{1,200})"\s*$/i.exec(f);if(!m)return undefined;
 return {field:m[1].toLowerCase()==='username'?'user_name':'external_id',value:m[1].toLowerCase()==='username'?m[2].toLowerCase():m[2]} as const;
}
const bool=(v:unknown)=>typeof v==='boolean'?v:typeof v==='string'?v.toLowerCase()==='true':undefined;
/** Reads a SCIM User body (POST/PUT). The work/primary email wins over userName when userName is not an email. */
export function parseScimUser(body:unknown){
 if(!body||typeof body!=='object')return null;const b=body as Record<string,unknown>;
 const emails=Array.isArray(b.emails)?b.emails as {value?:unknown;primary?:unknown}[]:[];
 const email=String((emails.find(e=>e.primary===true)??emails[0])?.value??'');
 const userName=String(b.userName??'').trim().toLowerCase(),name=b.name as {formatted?:unknown;givenName?:unknown;familyName?:unknown}|undefined;
 const mail=/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(userName)?userName:email.trim().toLowerCase();
 if(!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(mail)||mail.length>200)return null;
 const display=String(b.displayName??name?.formatted??[name?.givenName,name?.familyName].filter(Boolean).join(' ')).trim().slice(0,200)||null;
 return {userName:mail,externalId:b.externalId==null?null:String(b.externalId).slice(0,200),displayName:display,active:bool(b.active)??true};
}
/** Applies PatchOp operations (Okta and Entra ID shapes) to the current values. Unknown paths are ignored. */
export function applyScimPatch(cur:{userName:string;externalId:string|null;displayName:string|null;active:boolean},body:unknown){
 const ops=(body as {Operations?:unknown})?.Operations;if(!Array.isArray(ops)||ops.length>50)return null;const next={...cur};
 for(const op of ops as {op?:unknown;path?:unknown;value?:unknown}[]){
  const kind=String(op.op??'').toLowerCase();if(!['replace','add','remove'].includes(kind))return null;
  const set=(path:string,value:unknown)=>{const p=path.toLowerCase();
   if(p==='active'){const v=bool(value);if(v!==undefined)next.active=v;}
   else if(p==='username'&&typeof value==='string')next.userName=value.trim().toLowerCase();
   else if(p==='externalid')next.externalId=value==null?null:String(value).slice(0,200);
   else if(p==='displayname')next.displayName=value==null?null:String(value).slice(0,200);};
  if(typeof op.path==='string')set(op.path,kind==='remove'?null:op.value);
  else if(op.value&&typeof op.value==='object')for(const [k,v] of Object.entries(op.value as Record<string,unknown>))set(k,v);
 }
 return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(next.userName)?next:null;
}

// ── ICS: bloques ocupados (sin títulos) ──
type Block={s:string;e:string};
const unfold=(t:string)=>t.replace(/\r?\n[ \t]/g,'');
/** UTC offset (minutes) of an IANA zone at a given instant, via Intl. */
function zoneOffset(zone:string,at:number){
 try{const p=Object.fromEntries(new Intl.DateTimeFormat('en-US',{timeZone:zone,hourCycle:'h23',year:'numeric',month:'2-digit',day:'2-digit',hour:'2-digit',minute:'2-digit',second:'2-digit'}).formatToParts(new Date(at)).map(x=>[x.type,x.value]));
  return (Date.UTC(+p.year,+p.month-1,+p.day,+p.hour,+p.minute,+p.second)-at)/60000;}catch{return null;}
}
function icsTime(line:string,fallbackZone:string){
 const [head,value]=[line.slice(0,line.indexOf(':')),line.slice(line.indexOf(':')+1).trim()];
 const m=/^(\d{4})(\d{2})(\d{2})(?:T(\d{2})(\d{2})(\d{2})(Z)?)?$/.exec(value);if(!m)return null;
 const local=Date.UTC(+m[1],+m[2]-1,+m[3],+(m[4]??0),+(m[5]??0),+(m[6]??0));
 if(m[7])return {t:local,allDay:false};
 const zone=/TZID=([^;:]+)/.exec(head)?.[1]??fallbackZone,off=zoneOffset(zone,local);
 return {t:off===null?local:local-off*60000,allDay:!m[4]};
}
const DAYS=['SU','MO','TU','WE','TH','FR','SA'];
/** Busy blocks in [from, from+days). Skips transparent/cancelled events; expands simple DAILY/WEEKLY rules. */
export function icsBusy(text:string,from:number,days=60,zone='America/Mexico_City'):Block[]{
 const end=from+days*86400000,out:Block[]=[];
 for(const raw of unfold(text).split('BEGIN:VEVENT').slice(1)){
  const ev=raw.split('END:VEVENT')[0],lines=ev.split(/\r?\n/);const get=(k:string)=>lines.find(l=>l.startsWith(k+':')||l.startsWith(k+';'));
  if(/^TRANSP:TRANSPARENT/m.test(ev)||/^STATUS:CANCELLED/m.test(ev)||/^RECURRENCE-ID/m.test(ev))continue;
  const st=get('DTSTART')&&icsTime(get('DTSTART')!,zone);if(!st)continue;
  const en=get('DTEND')?icsTime(get('DTEND')!,zone):null,dur=en?en.t-st.t:st.allDay?86400000:3600000;if(dur<=0||dur>60*86400000)continue;
  const exdates=new Set(lines.filter(l=>l.startsWith('EXDATE')).flatMap(l=>l.slice(l.indexOf(':')+1).split(',').map(v=>icsTime('X:'+v,zone)?.t)).filter(Boolean));
  const push=(s:number)=>{if(s<end&&s+dur>from&&!exdates.has(s))out.push({s:new Date(s).toISOString(),e:new Date(s+dur).toISOString()});};
  const rule=get('RRULE')?.slice(6);
  if(!rule){push(st.t);continue;}
  const r=Object.fromEntries(rule.split(';').map(x=>x.split('=') as [string,string]));
  if(!['DAILY','WEEKLY'].includes(r.FREQ))continue;
  const interval=Math.max(1,+(r.INTERVAL??1)),count=r.COUNT?+r.COUNT:Infinity,until=r.UNTIL?icsTime('X:'+r.UNTIL,zone)?.t??Infinity:Infinity;
  const byday=r.FREQ==='WEEKLY'&&r.BYDAY?r.BYDAY.split(',').map(d=>DAYS.indexOf(d.slice(-2))).filter(d=>d>=0):[new Date(st.t).getUTCDay()];
  let n=0;
  for(let i=0;i<800&&n<count;i++){
   const base=st.t+i*86400000;if(base>until||base>=end)break;
   const ok=r.FREQ==='DAILY'?i%interval===0:Math.floor(i/7)%interval===0&&byday.includes(new Date(base).getUTCDay());
   if(!ok)continue;n++;push(base);
  }
  if(out.length>500)break;
 }
 return out.slice(0,500);
}

// ── SSO ──
export const domainOf=(email:string)=>{const m=/^[^\s@]+@(([a-z0-9-]+\.)+[a-z]{2,})$/i.exec(email.trim());return m?m[1].toLowerCase():null;};
export const validDomain=(d:string)=>/^([a-z0-9-]+\.)+[a-z]{2,}$/.test(d)&&d.length<=200;
