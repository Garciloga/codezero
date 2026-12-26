import {COMPETENCIES,type CompetencyKey} from '../../competency-matrix.ts';

export type PassportProofRow={
 id:string;organization_id:string;subject_id:string;competency:string;
 evidence_ids:string[];status:string;revision:number;requested_at:string;decided_at:string|null;
};
export type PassportVerifiedProof={
 id:string;competency:CompetencyKey;status:'approved'|'pending'|'rejected'|'revoked';
 evidenceCount:number;requestedAt:string;decidedAt:string|null;
};
export type PassportProofSummary={
 status:'ready'|'unavailable';
 approved:PassportVerifiedProof[];
 pending:PassportVerifiedProof[];
 rejected:number;revoked:number;
};
const UUID=/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const statusSet=new Set(['approved','pending','rejected','revoked']);
/** The session+RLS reader MUST prefilter by both current subject and organization.
 * Any violation fails closed; a human-approved SkillProof is NOT a certificate.
 */
export function passportProofSummary(
 input:readonly PassportProofRow[]|null,
 subjectId:string,organizationId:string
):PassportProofSummary{
 const missing:PassportProofSummary={status:'unavailable',approved:[],pending:[],rejected:0,revoked:0};
 if(input===null||!UUID.test(subjectId)||!UUID.test(organizationId)||input.length>500)return missing;
 const seen=new Set<string>();
 const rows:PassportVerifiedProof[]=[];
 for(const p of input){
  if(!p||!UUID.test(p.id)||seen.has(p.id)||p.subject_id!==subjectId||p.organization_id!==organizationId||
    !Object.hasOwn(COMPETENCIES,p.competency)||!statusSet.has(p.status)||
    !Number.isSafeInteger(p.revision)||p.revision<1||
    !Array.isArray(p.evidence_ids)||p.evidence_ids.length<2||p.evidence_ids.length>50||
    !p.evidence_ids.every(id=>typeof id==='string'&&UUID.test(id))||
    new Set(p.evidence_ids).size!==p.evidence_ids.length||
    !Number.isFinite(Date.parse(p.requested_at))||
    (p.decided_at!==null&&!Number.isFinite(Date.parse(p.decided_at))))return missing;
  seen.add(p.id);
  rows.push({id:p.id,competency:p.competency as CompetencyKey,
   status:p.status as PassportVerifiedProof['status'],evidenceCount:p.evidence_ids.length,
   requestedAt:p.requested_at,decidedAt:p.decided_at});
 }
 const recent=(a:PassportVerifiedProof,b:PassportVerifiedProof)=>b.requestedAt.localeCompare(a.requestedAt)||a.id.localeCompare(b.id);
 return {status:'ready',
  approved:rows.filter(p=>p.status==='approved'&&p.decidedAt!==null).sort(recent),
  pending:rows.filter(p=>p.status==='pending'&&p.decidedAt===null).sort(recent),
  rejected:rows.filter(p=>p.status==='rejected').length,
  revoked:rows.filter(p=>p.status==='revoked').length
 };
}
