/** Prisma public brand; internal integration with draft Detroid is pending. */
const validChapter=c=>c&&typeof c.id==='string'&&c.id.length>0&&c.status==='published';
export function visiblePrismaChapters({plan,chapters,starterChapterId}){
 if(!['free','starter','pro','enterprise'].includes(plan)||!Array.isArray(chapters)||typeof starterChapterId!=='string'||!starterChapterId)throw Error('INVALID_PRISMA_ENTITLEMENT');
 if(new Set(chapters.map(c=>c?.id)).size!==chapters.length)throw Error('DUPLICATE_CHAPTER_ID');
 const published=chapters.filter(validChapter);
 if(plan==='free')return [];
 if(plan==='starter'){const chapter=published.find(c=>c.id===starterChapterId);return chapter?[chapter]:[];}
 return published;
}
export function prismaDashboardSummary({completedStageIds,stages,chapters,allowedChapterIds}){
 if(!Array.isArray(completedStageIds)||!Array.isArray(stages)||!Array.isArray(chapters)||!Array.isArray(allowedChapterIds))throw Error('INVALID_PRISMA_PROGRESS');
 const accessible=new Set(allowedChapterIds),shown=chapters.filter(c=>accessible.has(c.id)),availableStages=stages.filter(s=>accessible.has(s.chapterId)),availableIds=new Set(availableStages.map(s=>s.id)),passed=new Set(completedStageIds.filter(id=>availableIds.has(id)));
 return Object.freeze({availableChapters:shown.length,lockedChapters:Math.max(0,chapters.length-shown.length),totalStages:availableStages.length,completedStages:passed.size,progressPercent:availableStages.length?Math.round(100*passed.size/availableStages.length):0,certificationsGranted:false});
}
