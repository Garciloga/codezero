import 'server-only';
import {contactHash,normalizeEmail} from './network/identity.ts';
import {hasConsent} from './network/consent.ts';
import type {Candidate} from './network/model.ts';
export function candidateShareEligible(c:Candidate|null|undefined,now=new Date()){
 return !!c&&c.status!=='suppressed'&&hasConsent(c,'talent_pool',now);
}
export function candidateInviteEligible(c:Candidate|null|undefined,now=new Date()){
 return candidateShareEligible(c,now)&&!!c&&hasConsent(c,'contact',now)&&!!c.email_hash;
}
export function candidateOwnsInvitation(email:string|null|undefined,c:Candidate|null|undefined){
 const normalized=normalizeEmail(email??'');
 return !!normalized&&!!c?.email_hash&&contactHash(normalized)===c.email_hash;
}
export const invitationStatuses=['invited','accepted','declined','revoked'] as const;
export const candidatePrivacyVersion='talent-employer-sharing-v1';
