import type {EvidenceMapping} from './evidence-candidates.ts';
export type ChapterRubricDefinition={chapter:number;title:string;activityKey:string;mapping:EvidenceMapping;
 criteria:{nodeId:string;criterionKey:string;criterion:string;evidenceToReview:string[];requiresHumanReview:true}[];
 terminalPairs:{node:string;choice:string}[];reviewStatus:'pending_human_approval'|'approved';bindingHash:string};
