import type {readPersonalPrismaLearning} from './personal-learning-reader.ts';
type Read=Awaited<ReturnType<typeof readPersonalPrismaLearning>>;
/** Explicit public DTO: no submission IDs, evidence refs, raw answers, grants,
 * profile rows or private review text are serialized to the API/native clients. */
export function presentPersonalLearning(read:Read){
 const skills=read.coverage.competencies.map(row=>({key:row.key,name:row.name,state:row.state,
  level:row.validatedLevel,required:row.requiredLevel,reviewedGap:row.belowTargetOnReviewedEvidence}));
 return {contract:'prisma.personal-learning/v1' as const,scope:'individual' as const,readAt:read.coverage.readAt,
  strengths:skills.filter(s=>s.state==='sufficient'&&s.reviewedGap!==true),
  gaps:skills.filter(s=>s.reviewedGap===true),skills,
  evolution:read.evolution.series.map(row=>({key:row.key,name:row.name,status:row.status,
   points:row.points.map(p=>({at:p.at,level:p.level===0?null:p.level,provisional:p.provisional===0?null:p.provisional,evidenceCount:p.evidenceCount}))})),
  academy:{status:read.positionOnly?'assigned_position_required' as const:'ready' as const,
   pendingReview:read.academy?.withheldForHumanReview??null,
   next:read.academy?.nextSteps.map(step=>({activityId:step.activityId,title:step.title,action:step.action,
    reasonCodes:step.reasonCodes,evidenceStatus:step.explanation.evidenceStatus,
    href:read.links.find(link=>link.activityId===step.activityId)!.href}))??[]},
  awardsCompetency:false as const,awardsCertificate:false as const,changesLearningRecords:false as const};
}
export type PersonalLearningView=ReturnType<typeof presentPersonalLearning>;
