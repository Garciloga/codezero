import {createHash} from 'node:crypto';
import {positionItemAvailability,type PositionMapProgress} from './learning-route-map.ts';
import type {PositionProgram} from './position-curriculum.ts';

export const lessonRevision=(id:string|undefined)=>id??'none';
export function contentRevision(value:unknown){return createHash('sha256').update(JSON.stringify(value)).digest('hex');}
/** Only lessons the existing route permits. Answer keys, exams and projects never leave the server. */
export function downloadableLessons(program:PositionProgram,progress:PositionMapProgress,locale:'es'|'en',revisions:Record<string,string>,organizationId:string|null=null){
 return program.lessons.filter(item=>positionItemAvailability(item,program,progress).canSubmit).map(item=>{
  const a=item.application?.[locale];
  const content={title:item.title[locale]??item.title.es,lesson:a?.process??item.source.lesson,
   objective:a?.rule??'',example:a?.case??a?.example??item.source.example,
   task:a?.task??item.source.task,template:a?.template??item.source.template,
   questions:(a?.decisions??item.decisions).map(q=>({prompt:q.prompt,options:q.options}))};
  return {key:item.key,cacheKey:(organizationId??'personal')+':'+item.key,organizationId,kind:'position' as const,position:program.key,href:'/positions?'+new URLSearchParams({position:program.key,item:item.key,...(organizationId?{organization_id:organizationId}:{})}),
   ...content,contentRevision:contentRevision({title:item.title,application:item.application,source:item.source}),baseRevision:revisions[item.key]??'none',completed:progress.completed.has(item.key)};
 });
}
export type OfflineSubmission={accountId:string;position:string;requestId:string;item:string;contentRevision:string;baseRevision:string;answers:number[];draft:string;organizationId?:string|null};
export type OfflineCourseRead={kind:'course';accountId:string;requestId:string;item:string;organizationId:string|null;slug:string;versionId:string;module:number;lessonIndex:number;contentRevision:string};
export function offlineCourseRead(body:unknown):OfflineCourseRead|null{
 if(!body||typeof body!=='object'||Array.isArray(body))return null;
 const b=body as Record<string,unknown>,uuid=/^[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/i;
 if(Object.keys(b).sort().join(',')!=='accountId,contentRevision,item,kind,lessonIndex,module,organizationId,requestId,slug,versionId'||b.kind!=='course')return null;
 if(![b.accountId,b.requestId,b.versionId].every(v=>typeof v==='string'&&uuid.test(v))||(b.organizationId!==null&&(typeof b.organizationId!=='string'||!uuid.test(b.organizationId))))return null;
 if(typeof b.slug!=='string'||!/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(b.slug)||b.slug.length>60||typeof b.contentRevision!=='string'||!/^[a-f0-9]{64}$/.test(b.contentRevision))return null;
 if(!Number.isInteger(b.module)||(b.module as number)<0||(b.module as number)>=20||!Number.isInteger(b.lessonIndex)||(b.lessonIndex as number)<0||(b.lessonIndex as number)>=30||b.item!==`course:${b.versionId}:${b.module}:${b.lessonIndex}`)return null;
 return b as OfflineCourseRead;
}
export function offlineSubmission(body:unknown):OfflineSubmission|null{
 if(!body||typeof body!=='object'||Array.isArray(body))return null;
 const b=body as Record<string,unknown>;
 const k=Object.keys(b).sort().join(',');
 if(!['accountId,answers,baseRevision,contentRevision,draft,item,position,requestId','accountId,answers,baseRevision,contentRevision,draft,item,organizationId,position,requestId'].includes(k))return null;
 if(b.organizationId!==undefined&&b.organizationId!==null&&(typeof b.organizationId!=='string'||!/^[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/i.test(b.organizationId)))return null;
 if(![b.accountId,b.requestId].every(v=>typeof v==='string'&&/^[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/i.test(v)))return null;
 if(![b.position,b.item].every(v=>typeof v==='string'&&/^[a-z0-9_-]{1,120}$/.test(v)))return null;
 if(typeof b.contentRevision!=='string'||!/^[a-f0-9]{64}$/.test(b.contentRevision)||typeof b.baseRevision!=='string'||b.baseRevision.length>64)return null;
 if(typeof b.draft!=='string'||b.draft.trim().length<120||b.draft.length>24000||!Array.isArray(b.answers)||b.answers.length>20||!b.answers.every(v=>Number.isInteger(v)&&v>=0&&v<=9))return null;
 return b as OfflineSubmission;
}
/** Conflicts do not overwrite work from another device. A repeated request must be byte-equivalent. */
export function submissionConflict(input:OfflineSubmission,lesson:{contentRevision:string;baseRevision:string},currentPosition:string,prior?:{key:string;answers:number[];draft:string;assistance:string}){
 if(prior)return prior.key===input.item&&JSON.stringify(prior.answers)===JSON.stringify(input.answers)&&prior.draft===input.draft&&['guided','recognition'].includes(prior.assistance)?null:'REQUEST_CONFLICT';
 if(input.position!==currentPosition)return 'POSITION_CHANGED';
 if(input.contentRevision!==lesson.contentRevision)return 'CONTENT_CHANGED';
 return input.baseRevision!==lesson.baseRevision?'NEWER_SERVER_WORK':null;
}
