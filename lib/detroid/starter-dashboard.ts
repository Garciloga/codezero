import type {AttemptJourney} from './client';
import type {AcademicEvidenceStatus} from './academic-evidence.ts';
import {FIRST_CHAPTER} from './campaign.ts';

/** Sandbox bridge to the existing PR 274 dashboard. One stage is the complete
 * chapter, not every graph node: alternate routes can legitimately skip nodes.
 * Completion never counts as a human-reviewed decision or a competency award.
 */
export function personalStarterDashboard(journey:AttemptJourney|null,status:AcademicEvidenceStatus|null){
 if(journey&&(journey.scenario!==FIRST_CHAPTER.id||journey.version!==FIRST_CHAPTER.version))throw Error('NOT_FOUND');
 if(status&&(!journey||status.id!==journey.id||status.revision!==journey.revision))throw Error('REVISION_CONFLICT');
 const reviewed=status?.receipt?.reviewState==='reviewed';
 return {
  unlockedChapterId:FIRST_CHAPTER.id,hiddenChapterCount:23,
  evidence:{chapterId:FIRST_CHAPTER.id,chapterTitle:'Una cuenta en riesgo',
   chapterSummary:'Investiga, decide y revisa las consecuencias de un compromiso profesional.',
   completedStages:journey?.finished?1:0,totalStages:1,reviewedDecisions:0,
   evidenceEntries:reviewed?1:0,nextStageTitle:journey?.finished?null:journey?.nodes.find(n=>n.id===journey.current)?.title??'Comenzar el capítulo',
   strengths:[],updatedAt:status?.receipt?.submittedAt??null},
 };
}
