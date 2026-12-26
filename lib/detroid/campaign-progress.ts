import type {Actor,attemptService} from './attempt-service.ts';
import {CHAPTER_RELEASES,accessibleChapters,type ChapterRelease} from './chapter-runtime.ts';
/** Read-only progression from authorized persisted journeys, never client claims
 * or self-assessed grades. Completion opens navigation, not a certification. */
export async function readCampaignProgress(input:{actor:Actor;service:ReturnType<typeof attemptService>;
 plan:string;role:string;revalidate:()=>Promise<boolean>;releases?:readonly ChapterRelease[];qaDemoUnlocked?:boolean}){
 const chapters=accessibleChapters(input.plan,input.role,input.releases??CHAPTER_RELEASES);
 const completed=new Set<string>();let before:string|null=null,finished=false;
 for(let page=0;page<100;page++){
  const batch=await input.service.attempts(input.actor,before);
  await Promise.all(batch.attempts.map(async record=>{
   const chapter=chapters.find(c=>c.scenarioId===record.scenarioId&&c.version===record.scenarioVersion);
   if(!chapter)return; // Unreleased metadata is never included in the projection.
   const journey=await input.service.journey(input.actor,record.id);
   if(journey.revision!==record.revision)throw Error('REVISION_CONFLICT');
   if(journey.finished)completed.add(chapter.scenarioId);
  }));
  if(batch.nextCursor===null){finished=true;break;}
  if(batch.nextCursor===before)throw Error('INVALID_ATTEMPT_CURSOR');
  before=batch.nextCursor;
 }
 if(!finished)throw Error('CAMPAIGN_HISTORY_TOO_LARGE');
 if(!await input.revalidate()||input.actor.active!==true)throw Error('FORBIDDEN');
 const rows=chapters.map(chapter=>{
  const predecessors=(input.releases??CHAPTER_RELEASES).filter(c=>c.chapter<chapter.chapter);
  // Explicit server-verified sandbox demo bypasses only navigation, never awards or scores.
  const unlocked=input.qaDemoUnlocked===true||predecessors.every(p=>completed.has(p.scenarioId));
  return {chapter:chapter.chapter,scenarioId:chapter.scenarioId,version:chapter.version,title:chapter.title,stageId:chapter.stageId,
   completed:completed.has(chapter.scenarioId),unlocked};
 });
 return {chapters:rows,completedStages:DETROID_STAGE_IDS.filter(stage=>{
  const inStage=(input.releases??CHAPTER_RELEASES).filter(c=>c.stageId===stage);
  return inStage.length>0&&inStage.every(c=>completed.has(c.scenarioId));
 }),awardsCertificate:false as const};
}
const DETROID_STAGE_IDS=[...new Set(CHAPTER_RELEASES.map(c=>c.stageId))];
