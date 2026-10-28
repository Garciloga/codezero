/** Maps trusted, server-authorized Detroid facts into the Starter Prisma widget.
 * This is a pure compatibility adapter. It never reads a database, awards
 * certifications, accepts client progress claims, or activates chapters.
 * Caller MUST load catalog, attempts and reviewed evidence through tenant RLS.
 */
import {visiblePrismaChapters,prismaDashboardSummary} from './starter-prisma.mjs';
const UUID=/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const validDate=v=>typeof v==='string'&&Number.isFinite(Date.parse(v));
const notFuture=(v,now)=>validDate(v)&&Date.parse(v)<=now;
const finiteCount=v=>Number.isSafeInteger(v)&&v>=0;
export function starterPrismaDashboardView({
 identity,chapters,starterChapterId,stages,completedStageRecords,decisionRecords,evidenceRecords
}){
 if(!identity||!UUID.test(identity.userId??'')||!Object.hasOwn(identity,'organizationId')||
    !(identity.organizationId===null||UUID.test(identity.organizationId))||!Array.isArray(chapters)||!Array.isArray(stages)||
    !Array.isArray(completedStageRecords)||!Array.isArray(decisionRecords)||!Array.isArray(evidenceRecords))
  throw Error('STARTER_PRISMA_DATA_UNAVAILABLE');
 if(identity.plan!=='starter')throw Error('STARTER_PLAN_REQUIRED');
 const allowed=visiblePrismaChapters({plan:'starter',chapters,starterChapterId});
 if(allowed.length!==1)return null;
 const chapter=allowed[0];
 if(typeof chapter.title!=='string'||!chapter.title.trim()||typeof chapter.summary!=='string')
  throw Error('STARTER_CHAPTER_METADATA_INVALID');
 const permittedStages=stages.filter(s=>s&&s.chapterId===chapter.id&&typeof s.id==='string'&&s.id.length>0&&
  (s.status===undefined||s.status==='published'));
 if(new Set(permittedStages.map(s=>s.id)).size!==permittedStages.length||!permittedStages.length)
  throw Error('STARTER_CHAPTER_STAGES_UNAVAILABLE');
 const timestamp=Date.now();
 const scoped=(r)=>r&&Object.hasOwn(r,'organizationId')&&r.userId===identity.userId&&r.chapterId===chapter.id&&
    identity.organizationId===r.organizationId;
 const completed=completedStageRecords.filter(r=>scoped(r)&&r.status==='completed'&&notFuture(r.completedAt,timestamp));
 const summary=prismaDashboardSummary({
  completedStageIds:completed.map(r=>r.stageId),stages:permittedStages,
  chapters:chapters.filter(c=>c.status==='published'),allowedChapterIds:[chapter.id]
 });
 const visited=new Set(completed.map(r=>r.stageId));
 const next=permittedStages.find(s=>!visited.has(s.id))??null;
 const reviewedDecisions=new Set(decisionRecords.filter(r=>scoped(r)&&r.reviewed===true&&typeof r.id==='string'&&r.id.length>0).map(r=>r.id));
 const verifiedEvidence=evidenceRecords.filter(r=>scoped(r)&&r.review==='reviewed'&&typeof r.id==='string'&&r.id.length>0&&notFuture(r.observedAt,timestamp)&&
    typeof r.competency==='string'&&finiteCount(r.level)&&r.level<=4);
 const uniqueEvidence=new Map();
 for(const record of verifiedEvidence){
  const old=uniqueEvidence.get(record.id);
  // The latest reviewed observation wins; at an equal instant, prefer the
  // conservative lower level instead of trusting input/row iteration order.
  const current=Date.parse(record.observedAt),previous=old?Date.parse(old.observedAt):null;
  if(!old||current>previous||
     (current===previous&&(record.level<old.level||
      (record.level===old.level&&record.competency.localeCompare(old.competency)<0))))
   uniqueEvidence.set(record.id,record);
 }
 const strengths=new Map();
 for(const record of uniqueEvidence.values()){
  const old=strengths.get(record.competency);
  if(!old||Date.parse(record.observedAt)>Date.parse(old.observedAt)||
     (Date.parse(record.observedAt)===Date.parse(old.observedAt)&&record.level<old.level)){
   strengths.set(record.competency,{key:record.competency,title:record.competencyLabel||record.competency,
    level:record.level,observedAt:record.observedAt});
  }
 }
 const updates=[...completed.map(r=>r.completedAt),...uniqueEvidence.values().map(r=>r.observedAt)];
 updates.sort((a,b)=>Date.parse(b)-Date.parse(a));
 return Object.freeze({
  unlockedChapterId:chapter.id,hiddenChapterCount:summary.lockedChapters,
  evidence:Object.freeze({
   chapterId:chapter.id,chapterTitle:chapter.title,chapterSummary:chapter.summary,
   completedStages:summary.completedStages,totalStages:summary.totalStages,
   reviewedDecisions:reviewedDecisions.size,evidenceEntries:uniqueEvidence.size,
   nextStageTitle:typeof next?.title==='string'?next.title:null,
   strengths:[...strengths.values()].sort((a,b)=>b.level-a.level||a.key.localeCompare(b.key)).slice(0,4)
     .map(({key,title,level})=>({key,title,level})),
   updatedAt:updates[0]??null
  })
 });
}
