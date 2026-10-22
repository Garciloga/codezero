export type SourceSkill={key:string;name:string;level:number;count:number;expected:number|null;weight:'high'|'medium'|'low'|null};
export type VerifiedEvidence={user_id:string;organization_id:string|null;kind:string;review_source:string;critical_errors:string[];independent_key:string;observed_at:string};
export type SkillView=SourceSkill&{status:'demonstrated'|'practiced'|'developing'};
export type EvidenceScope={userId:string;organizationId:string|null};
export const DIFFERENTIATORS:ReadonlyArray<Readonly<{key:string;title:string;status:'pilot'|'planned';href:string|null;description:string}>>;
export function verifiedProjectCount(evidence:readonly VerifiedEvidence[],scope:EvidenceScope):number;
export function skillProofSnapshot(competencies:readonly SourceSkill[],evidence:readonly VerifiedEvidence[],scope:EvidenceScope):{
 skills:SkillView[];total:number;demonstrated:number;practiced:number;developing:number;reviewedProjects:number
};
export function careerGpsSnapshot(competencies:readonly SourceSkill[]):{
 hasProfile:boolean;considered:number;covered:number;gaps:SkillView[];gapCount:number;topPriorities:SkillView[]
};
