/**
 * Bloque 3 · B3.5 · Credenciales internas. Estado puro de un otorgamiento. Es una credencial de la
 * empresa, no un certificado de Garciloga, y no cambia puesto, sueldo, permisos ni acceso.
 */
export const EXPIRING_DAYS=30;
export type Award={id:string;credential_id:string;user_id:string;awarded_at:string;expires_at:string;superseded_at:string|null;revoked_at:string|null};
export type AwardStatus='active'|'expiring'|'expired'|'revoked'|'superseded';
export const STATUS_LABELS:Record<AwardStatus,string>={active:'Vigente',expiring:'Por vencer',expired:'Vencida',revoked:'Revocada',superseded:'Renovada'};

export function awardStatus(a:Award,now=Date.now()):AwardStatus{
 if(a.revoked_at)return 'revoked';
 if(a.superseded_at)return 'superseded';
 const end=Date.parse(a.expires_at);
 if(end<=now)return 'expired';
 return end-now<=EXPIRING_DAYS*86400000?'expiring':'active';
}
export const daysLeft=(a:Award,now=Date.now())=>Math.ceil((Date.parse(a.expires_at)-now)/86400000);

/** Current award per credential and person (the one not superseded), with history count. */
export function currentAwards(awards:readonly Award[]){
 const out=new Map<string,{current:Award;history:number}>();
 for(const a of [...awards].sort((x,y)=>y.awarded_at.localeCompare(x.awarded_at))){
  const k=a.credential_id+'|'+a.user_id,seen=out.get(k);
  if(!seen)out.set(k,{current:a,history:1});else seen.history++;
 }
 return [...out.values()];
}
export function summarize(awards:readonly Award[],now=Date.now()){
 const counts:Record<AwardStatus,number>={active:0,expiring:0,expired:0,revoked:0,superseded:0};
 for(const {current} of currentAwards(awards))counts[awardStatus(current,now)]++;
 return counts;
}
export function parseCredentialForm(f:{name:unknown;description:unknown;months:unknown;activities:unknown[]}){
 const name=String(f.name??'').trim(),description=String(f.description??'').trim(),months=Number(f.months);
 const activities=[...new Set(f.activities.map(Number))].filter(n=>Number.isSafeInteger(n)&&n>0);
 if(name.length<3||name.length>120||description.length<10||description.length>1500||!Number.isInteger(months)||months<1||months>60||activities.length>10)return null;
 return {name,description,months,activities};
}
