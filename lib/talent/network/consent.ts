import {DEFAULT_CONSENT_DAYS,MAX_CONSENT_DAYS,type Candidate,type Consent,type LegalBasis,type Purpose,PURPOSES,LEGAL_BASES} from './model.ts';
const DAY=86400000;
export function grantConsent(purpose:Purpose,basis:LegalBasis,evidence:string,now=new Date(),days=DEFAULT_CONSENT_DAYS):Consent{
 if(!PURPOSES.includes(purpose)||!LEGAL_BASES.includes(basis))throw Error('INVALID_CONSENT');
 if(!evidence||evidence.trim().length<4)throw Error('CONSENT_EVIDENCE_REQUIRED');
 // Reutilizar CV/assessment o compartir con partner exige consentimiento expreso.
 if(['reuse_cv','reuse_assessment','share_with_partner'].includes(purpose)&&basis!=='consent')throw Error('EXPLICIT_CONSENT_REQUIRED');
 const d=Math.min(Math.max(1,Math.floor(days)),MAX_CONSENT_DAYS);
 return {purpose,basis,evidence:evidence.trim().slice(0,300),granted_at:now.toISOString(),expires_at:new Date(now.getTime()+d*DAY).toISOString(),withdrawn_at:null};
}
export function consentActive(c:Consent,now=new Date()){return !c.withdrawn_at&&Date.parse(c.expires_at)>now.getTime()&&Date.parse(c.granted_at)<=now.getTime();}
export function hasConsent(candidate:Pick<Candidate,'consents'|'status'>,purpose:Purpose,now=new Date()){
 if(candidate.status==='suppressed')return false;
 return candidate.consents.some(c=>c.purpose===purpose&&consentActive(c,now));
}
/** Retirada de permiso: todas las finalidades (o una) quedan retiradas desde ya. */
export function withdrawConsent(consents:Consent[],purpose:Purpose|'all',now=new Date()):Consent[]{
 return consents.map(c=>(purpose==='all'||c.purpose===purpose)&&!c.withdrawn_at?{...c,withdrawn_at:now.toISOString()}:c);
}
/** Consentimientos que caducan pronto (para pedir renovación por invitación, nunca automática). */
export function expiringConsents(candidates:Candidate[],withinDays=30,now=new Date()){
 const limit=now.getTime()+withinDays*DAY;
 return candidates.flatMap(c=>c.status==='suppressed'?[]:c.consents.filter(k=>consentActive(k,now)&&Date.parse(k.expires_at)<=limit).map(k=>({candidate_id:c.id,purpose:k.purpose,expires_at:k.expires_at})));
}
export function expiredConsents(candidates:Candidate[],now=new Date()){
 return candidates.flatMap(c=>c.consents.filter(k=>!k.withdrawn_at&&Date.parse(k.expires_at)<=now.getTime()).map(k=>({candidate_id:c.id,purpose:k.purpose})));
}
