import {hasConsent} from './consent.ts';
import type {Candidate} from './model.ts';
export type OutreachTask={id:string;candidate_id:string;owner:string;channel:'email'|'phone'|'event'|'referral_intro';note:string;due_at:string;status:'pending'|'done'|'cancelled';created_at:string};
/**
 * Prospección humana: crea una tarea para una persona del equipo. No envía nada.
 * Requiere consentimiento de contacto vigente y que no esté en suppression list.
 */
export function planOutreach(c:Candidate,owner:string,channel:OutreachTask['channel'],note:string,dueAt:string,id:string,now=new Date()):OutreachTask{
 if(!hasConsent(c,'contact',now))throw Error('NO_CONTACT_CONSENT');
 const due=Date.parse(dueAt);if(Number.isNaN(due)||due<now.getTime()-60000)throw Error('INVALID_DUE');
 return {id,candidate_id:c.id,owner,channel,note:String(note).slice(0,1000),due_at:new Date(due).toISOString(),status:'pending',created_at:now.toISOString()};
}
export function dueReminders(tasks:OutreachTask[],candidates:Candidate[],now=new Date()){
 const ok=new Map(candidates.map(c=>[c.id,hasConsent(c,'contact',now)]));
 return tasks.filter(t=>t.status==='pending'&&Date.parse(t.due_at)<=now.getTime()).map(t=>({...t,blocked:!ok.get(t.candidate_id)}));
}
/** Cancela tareas pendientes tras revocación o supresión. */
export function cancelForCandidate(tasks:OutreachTask[],candidateId:string){return tasks.map(t=>t.candidate_id===candidateId&&t.status==='pending'?{...t,status:'cancelled' as const}:t);}
export type Referral={referrer:string;candidate_name:string;referee_confirmed:boolean;evidence:string};
/** Referral: el referido NO se contacta hasta que confirme por sí mismo (no se crea consentimiento por terceros). */
export function acceptReferral(r:Referral){
 if(!r.referee_confirmed)return {status:'awaiting_referee' as const,contactable:false};
 if(String(r.evidence??'').trim().length<4)throw Error('CONSENT_EVIDENCE_REQUIRED');
 return {status:'confirmed' as const,contactable:true};
}
/** Derivación a candidato por invitación: el prospecto se convierte solo si acepta la invitación. */
export function inviteToApply(c:Candidate,token:string,now=new Date()){
 if(!hasConsent(c,'contact',now))throw Error('NO_CONTACT_CONSENT');
 if(c.status!=='prospect')throw Error('INVALID_STATUS');
 return {...c,status:'invited' as const,invitation:{token,issued_at:now.toISOString(),expires_at:new Date(now.getTime()+14*86400000).toISOString()}};
}
export function acceptInvitation(c:Candidate&{invitation?:{token:string;expires_at:string}},token:string,now=new Date()){
 if(c.status!=='invited'||!c.invitation||c.invitation.token!==token||Date.parse(c.invitation.expires_at)<=now.getTime())throw Error('INVITATION_INVALID');
 return {...c,status:'candidate' as const,invitation:undefined};
}
