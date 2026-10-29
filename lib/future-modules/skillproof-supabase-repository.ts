import type { SkillProofRepository, ActiveReviewMembership } from './skillproof-application.ts';
import type { ProofReviewRecord, ProofReviewCommand } from './skillproof-review.ts';
import type { VerifiedEvidenceFact } from './skillproof.ts';
import { validId } from './shared.ts';

/** Session-bound Supabase client; NEVER pass a service-role client.
 * Proposed RPCs are NOT installed here; missing RPCs fail closed. */
export interface SkillProofSessionDb {
  from(table:string):any;
  rpc(name:string,args:Record<string,unknown>):PromiseLike<{data:unknown;error:{code?:string;message?:string}|null}>;
}
const failure = ():never=>{throw Error('SKILLPROOF_STORE_UNAVAILABLE');};
const object=(x:unknown):x is Record<string,unknown>=>!!x&&typeof x==='object'&&!Array.isArray(x);
export function supabaseSkillProofRepository(db:SkillProofSessionDb):SkillProofRepository {
  return {
    async membership(userId,organizationId){
      if(!validId(userId)||!validId(organizationId))return null;
      const {data,error}=await db.from('organization_memberships')
        .select('user_id,organization_id,active,role')
        .eq('user_id',userId).eq('organization_id',organizationId).eq('active',true).maybeSingle();
      if(error)failure();
      if(!data)return null;
      if(data.user_id!==userId||data.organization_id!==organizationId||data.active!==true||
         !['owner','admin','manager','supervisor','employee'].includes(data.role))failure();
      return {organizationId,userId,active:true,role:data.role} as ActiveReviewMembership;
    },
    async evidence(organizationId,subjectUserId,ids){
      if(!validId(organizationId)||!validId(subjectUserId)||!Array.isArray(ids)||ids.length<2||ids.length>50||
         ids.some(id=>!validId(id)))failure();
      // Trusted reviewer identity/status/revision must come from an authoritative
      // source. Never manufacture these from a self-report or Prisma simulation.
      const {data,error}=await db.rpc('evolution_skillproof_evidence',{
        p_org:organizationId,p_subject:subjectUserId,p_evidence_ids:ids,
      });
      if(error)failure();
      if(!Array.isArray(data))failure();
      const rows=data as unknown[];
      if(rows.length!==ids.length)failure();
      const seen=new Set<string>();
      for(const raw of rows){
        if(!object(raw))failure();
        const row=raw as Record<string,unknown>;
        if(typeof row.evidenceId!=='string'||seen.has(row.evidenceId)||
           !ids.includes(row.evidenceId)||row.organizationId!==organizationId||
           row.subjectUserId!==subjectUserId||typeof row.competencyId!=='string'||
           !Number.isSafeInteger(row.revision)||Number(row.revision)<1||
           !['pending','verified','rejected','revoked'].includes(String(row.status)))failure();
        seen.add(row.evidenceId as string);
      }
      return rows as VerifiedEvidenceFact[];
    },
    async read(organizationId,proofId){
      const {data,error}=await db.rpc('evolution_skillproof_read',{p_org:organizationId,p_proof:proofId});
      if(error)failure();
      if(data===null)return null;
      if(!object(data)||data.organizationId!==organizationId||data.proofId!==proofId||
         !Array.isArray(data.sources)||!Array.isArray(data.events)||
         !Number.isSafeInteger(data.revision))failure();
      return data as unknown as ProofReviewRecord;
    },
    async insert(record){
      const {data,error}=await db.rpc('evolution_skillproof_open',{
        p_proof:record.proofId,p_org:record.organizationId,p_subject:record.subjectUserId,
        p_competency:record.competencyId,p_sources:record.sources,
        p_requested_at:record.requestedAt,
      });
      if(error)failure();
      if(data==='written'||data==='exists'||data==='denied')return data;
      return failure();
    },
    async compareAndAppend(previous:ProofReviewRecord,next:ProofReviewRecord,action:ProofReviewCommand){
      // DB must reconstruct transition, check actor=auth.uid(), reread sources,
      // lock row, compare revision, and atomically write exactly one audit event.
      if(previous.organizationId!==next.organizationId||previous.proofId!==next.proofId||
         next.revision!==previous.revision+1||
         next.events.length!==previous.events.length+1)return failure();
      const {data,error}=await db.rpc('evolution_skillproof_apply',{
        p_org:previous.organizationId,p_proof:previous.proofId,
        p_request:action.actionId,p_kind:action.kind,p_expected:action.expectedRevision,
        p_reason:action.reasonCode,p_at:action.decidedAt,
      });
      if(error)failure();
      if(data==='written'||data==='conflict'||data==='denied')return data;
      return failure();
    },
  };
}
