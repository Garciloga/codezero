import 'server-only';
import type {createAdminSupabase} from '../admin';
import {candidateShareEligible} from './employer-shortlists';
import type {Candidate} from './network/model.ts';

type Db=ReturnType<typeof createAdminSupabase>;
export async function consentedOdInvitations(db:Db,requestIds:string[]){
 if(!requestIds.length)return new Map<string,{candidateId:string;acceptedAt:string}>();
 const now=new Date().toISOString();
 const list=await db.from('talent_od_candidate_invites')
  .select('id,candidate_id,accepted_at').in('request_id',requestIds)
  .eq('status','accepted').is('revoked_at',null).gt('consent_expires_at',now).limit(500);
 if(list.error)throw Error('TALENT_OD_CONSENT_UNAVAILABLE');
 const candidates=[...new Set((list.data??[]).map(i=>i.candidate_id))];
 if(!candidates.length)return new Map<string,{candidateId:string;acceptedAt:string}>();
 const res=await db.from('talent_network_candidates')
  .select('id,display_name,email_hash,skills,status,consents,source,source_id').in('id',candidates);
 if(res.error)throw Error('TALENT_OD_CONSENT_UNAVAILABLE');
 const valid=new Set((res.data??[]).filter(c=>candidateShareEligible(c as Candidate)).map(c=>c.id));
 return new Map((list.data??[]).filter(i=>valid.has(i.candidate_id)&&i.accepted_at)
  .map(i=>[i.id,{candidateId:i.candidate_id,acceptedAt:i.accepted_at!}]));
}
export async function visibleOdProfiles(db:Db,requestIds:string[]){
 if(!requestIds.length)return [];
 const consent=await consentedOdInvitations(db,requestIds);
 const allowed=[...consent.keys()];
 if(!allowed.length)return [];
 const res=await db.from('talent_od_profiles')
  .select('id,request_id,invitation_id,display_code,professional_summary,competency_summary,match_score,shared_at')
  .in('request_id',requestIds).in('invitation_id',allowed).is('withdrawn_at',null).limit(500);
 if(res.error)throw Error('TALENT_OD_PROFILES_UNAVAILABLE');
 return (res.data??[]).filter(p=>consent.has(p.invitation_id));
}
