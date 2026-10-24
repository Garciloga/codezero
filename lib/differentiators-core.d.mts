export type SourceSkill={key:string;name:string;level:number;count:number;expected:number|null;weight:'high'|'medium'|'low'|null};
export type VerifiedEvidence={user_id:string;organization_id:string|null;kind:string;assistance?:string;review_source:string;critical_errors:string[];independent_key:string;observed_at:string};
export type SkillView=SourceSkill&{status:'demonstrated'|'practiced'|'developing'};
export type EvidenceScope={userId:string;organizationId:string|null};
export const DIFFERENTIATORS:ReadonlyArray<Readonly<{key:string;title:string;status:'pilot'|'planned';href:string|null;description:string}>>;
export function verifiedProjectCount(evidence:readonly VerifiedEvidence[],scope:EvidenceScope,now?:number):number;
export function skillProofSnapshot(competencies:readonly SourceSkill[],evidence:readonly VerifiedEvidence[],scope:EvidenceScope):{
 skills:SkillView[];total:number;demonstrated:number;practiced:number;developing:number;reviewedProjects:number
};
export function careerGpsSnapshot(competencies:readonly SourceSkill[]):{
 hasProfile:boolean;considered:number;covered:number;gaps:SkillView[];gapCount:number;topPriorities:SkillView[]
};
export const EVIDENCE_FRESH_DAYS:number;
export type ProofItem={id:string;activity_key:string;kind:string;score:number;observed_at:string;freshness:'current'|'renew'};
export function skillProofBreakdown(evidence:readonly unknown[],competencyKey:string,now?:number):ProofItem[];
export type Mission={key:string;title:string;due_at:string|null;overdue:boolean};
export function missionList(assignments:readonly {activity_key:string;title?:string;due_at?:string|null}[],evidence:readonly {activity_key:string;completed:boolean}[],now?:number,limit?:number):{items:Mission[];overdue:number;pending:number};
export const RADAR_MIN_GROUP:number;
export function teamRadar(people:readonly {gaps:string[]}[],minGroup?:number):{visible:boolean;size:number;needs:{key:string;count:number;share:number}[]};
export type ScenarioEntry={key:string;title:string;role:string;version:string;steps:number;critical:number;rubric:{band:'solid'|'developing'|'start';min:number}[]};
export function scenarioCatalog(scenarios:readonly unknown[],version:string):ScenarioEntry[];
