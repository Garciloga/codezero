export type ScopedPrismaIdentity={userId:string;organizationId:string|null;plan:'starter'};
export type Chapter={id:string;status:'published'|'draft'|string;title:string;summary:string};
export type ChapterStage={id:string;chapterId:string;title:string;status?:'published'|'draft'|string};
export type CompletedStage={userId:string;organizationId:string|null;chapterId:string;stageId:string;status:string;completedAt:string};
export type ReviewedDecision={userId:string;organizationId:string|null;chapterId:string;id:string;reviewed:boolean};
export type ReviewedEvidence={userId:string;organizationId:string|null;chapterId:string;id:string;competency:string;competencyLabel?:string;observedAt:string;review:string;level:number};
export type PrismaStarterView={
 unlockedChapterId:string;hiddenChapterCount:number;
 evidence:{
  chapterId:string;chapterTitle:string;chapterSummary:string;
  completedStages:number;totalStages:number;reviewedDecisions:number;evidenceEntries:number;
  nextStageTitle:string|null;strengths:{key:string;title:string;level:number}[];updatedAt:string|null
 }
};
export function starterPrismaDashboardView(input:{
 identity:ScopedPrismaIdentity;chapters:Chapter[];starterChapterId:string;stages:ChapterStage[];
 completedStageRecords:CompletedStage[];decisionRecords:ReviewedDecision[];evidenceRecords:ReviewedEvidence[];
}):Readonly<PrismaStarterView>|null;
