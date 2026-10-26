import {attemptListCursor,validAttemptList,type PersonalAttempts} from './attempt-list.ts';
import type {Journey,ExplorationInput,debrief,explore} from './retrospective';
import type {WriteRequest} from './http';
import type {Locale} from '../localization/shared';
import type {AcademicEvidenceInput,AcademicEvidenceStatus,AcademicEvidenceReceipt} from './academic-evidence';
import {feedbackCursor,validAcademicFeedback,type AcademicFeedback} from './academic-feedback.ts';
import {validPracticeActions} from './practice-action-contract.ts';
import {validAcademicReceipt} from './academic-receipt.ts';
export type AttemptJourney=Journey&{id:string;revision:number;company:string};
export type DebriefView=ReturnType<typeof debrief>&{id:string;revision:number};
export type ExplorationView=ReturnType<typeof explore>&{id:string;revision:number};
export type FlowProblem='access'|'conflict'|'invalid'|'retry';
export class DetroidRequestError extends Error {
 problem:FlowProblem;
 constructor(problem:FlowProblem){super(problem);this.problem=problem;}
}
type Fetcher=typeof fetch;
async function check(response:Response){
 if(response.status===401||response.status===403||response.status===404)throw new DetroidRequestError('access');
 if(response.status===409)throw new DetroidRequestError('conflict');
 if(response.status===429||response.status>=500)throw new DetroidRequestError('retry');
 if(!response.ok)throw new DetroidRequestError('invalid');
}
/** Reads only the server's authorized projection. Never recreate scores locally. */
export async function readJourney(id:string,locale:Locale,signal?:AbortSignal,fetcher:Fetcher=fetch):Promise<AttemptJourney>{
 const response=await fetcher('/api/detroid?'+new URLSearchParams({id,view:'journey',locale}),{cache:'no-store',credentials:'same-origin',signal});
 await check(response);const value=await response.json();
 if(!value||value.id!==id||!Number.isSafeInteger(value.revision)||value.revision<0||typeof value.company!=='string'||!Array.isArray(value.nodes)||!value.nodes.length||!Array.isArray(value.edges)||!Array.isArray(value.choices)||typeof value.current!=='string'||typeof value.finished!=='boolean')throw new DetroidRequestError('retry');
 return value;
}
/** Keep the exact WriteRequest for retries, including stable requestId/revision.
 * A successful POST is followed by authoritative readback before confirming save.
 */
export async function writeAndRead(input:WriteRequest,locale:Locale,signal?:AbortSignal,fetcher:Fetcher=fetch){
 const response=await fetcher('/api/detroid',{method:'POST',credentials:'same-origin',cache:'no-store',headers:{'Content-Type':'application/json'},body:JSON.stringify(input),signal});
 if(input.action==='start'&&response.status===409){
  const error=await response.json();if(error?.error!=='ATTEMPT_EXISTS')await check(response);
 }else await check(response);
 return readJourney(input.id,locale,signal,fetcher);
}
function sameRevision(value:{id:string;revision:number},id:string,revision:number){
 if(value.id!==id||!Number.isSafeInteger(value.revision))throw new DetroidRequestError('retry');
 if(value.revision!==revision)throw new DetroidRequestError('conflict');
}
export async function readDebrief(id:string,revision:number,locale:Locale,signal?:AbortSignal,fetcher:Fetcher=fetch):Promise<DebriefView>{
 const response=await fetcher('/api/detroid?'+new URLSearchParams({id,view:'debrief',locale}),{cache:'no-store',credentials:'same-origin',signal});
 await check(response);const value=await response.json();
 if(!value||value.requiresReview!==true||!Array.isArray(value.decisions)||!Array.isArray(value.metrics)||!Array.isArray(value.observedEffects)||!validPracticeActions(value.practiceActions,value.decisions))throw new DetroidRequestError('retry');
 sameRevision(value,id,revision);return value;
}
/** The server rebuilds this branch without writing to the evaluated attempt. */
export async function requestExploration(id:string,revision:number,input:ExplorationInput,locale:Locale,signal?:AbortSignal,fetcher:Fetcher=fetch):Promise<ExplorationView>{
 const response=await fetcher('/api/detroid?'+new URLSearchParams({locale}),{method:'POST',cache:'no-store',credentials:'same-origin',headers:{'Content-Type':'application/json'},body:JSON.stringify({action:'explore',id,...input}),signal});
 await check(response);const value=await response.json();
 if(!value||value.kind!=='exploration'||value.grantsIndependentEvidence!==false||value.forkSequence!==input.forkSequence||!value.journey||!Array.isArray(value.journey.nodes)||!value.journey.nodes.length||!Array.isArray(value.journey.choices)||!(value.comparison===null||Array.isArray(value.comparison)))throw new DetroidRequestError('retry');
 sameRevision(value,id,revision);return value;
}
export async function readSubmission(id:string,revision:number,signal?:AbortSignal,fetcher:Fetcher=fetch):Promise<AcademicEvidenceStatus>{
 const response=await fetcher('/api/detroid?'+new URLSearchParams({id,view:'submission'}),{cache:'no-store',credentials:'same-origin',signal});
 await check(response);const value=await response.json();
 if(!value||value.id!==id||!Number.isSafeInteger(value.revision)||!Object.hasOwn(value,'receipt'))throw new DetroidRequestError('retry');
 if(value.revision<revision)throw new DetroidRequestError('conflict');
 if(value.receipt!==null){
  if(!validAcademicReceipt(value.receipt,id)||value.receipt.sourceRevision>value.revision)throw new DetroidRequestError('retry');
 }else if(value.revision!==revision)throw new DetroidRequestError('conflict');
 return value;
}
export async function sendSubmission(id:string,revision:number,submission:AcademicEvidenceInput,signal?:AbortSignal,fetcher:Fetcher=fetch){
 const body=JSON.stringify({action:'submit_evidence',id,revision,submission});
 if([...submission.draft.trim()].length<120||[...submission.draft].length>24000||new TextEncoder().encode(body).byteLength>32000)throw new DetroidRequestError('invalid');
 const response=await fetcher('/api/detroid',{method:'POST',cache:'no-store',credentials:'same-origin',headers:{'Content-Type':'application/json'},body,signal});
 let conflict:string|null=null;
 if(response.status===409){
  conflict=(await response.json())?.error??null;
  if(!['DETROID_ALREADY_SUBMITTED','REVISION_CONFLICT','REQUEST_CONFLICT'].includes(conflict??''))await check(response);
 }else{
  await check(response);const receipt=await response.json();
  if(!validAcademicReceipt(receipt,id)||receipt.submissionId!==submission.requestId||receipt.sourceRevision!==revision)throw new DetroidRequestError('retry');
 }
 const status=await readSubmission(id,revision,signal,fetcher);
 if(!status.receipt)throw new DetroidRequestError(conflict?'conflict':'retry');
 const own=status.receipt.submissionId===submission.requestId&&status.receipt.sourceRevision===revision;
 if(!conflict&&!own)throw new DetroidRequestError('retry');
 return {status,outcome:own&&conflict!=='REQUEST_CONFLICT'?'submitted' as const:'existing' as const};
}

export async function readFeedback(id:string,revision:number,receipt:AcademicEvidenceReceipt,before:string|null,signal?:AbortSignal,fetcher:Fetcher=fetch):Promise<AcademicFeedback>{
 if(before!==null&&!feedbackCursor(before))throw new DetroidRequestError('invalid');
 const params=new URLSearchParams({id,view:'feedback'});if(before!==null)params.set('before',before);
 const response=await fetcher('/api/detroid?'+params,{cache:'no-store',credentials:'same-origin',signal});
 await check(response);const value=await response.json();
 if(!value||value.id!==id||!Number.isSafeInteger(value.revision))throw new DetroidRequestError('retry');
 if(value.revision<revision)throw new DetroidRequestError('conflict');
 const data=value.feedback;
 if(!validAcademicFeedback(data,id)||data.submissionId!==receipt.submissionId||data.sourceRevision!==receipt.sourceRevision||data.sourceRevision>value.revision||data.nextCursor!==null&&data.nextCursor===before||receipt.reviewState==='reviewed'&&before===null&&!data.reviews.length)throw new DetroidRequestError('retry');
 return data;
}

/** Only metadata; following a resume link authorizes the full attempt afresh. */
export async function readAttempts(before:string|null,signal?:AbortSignal,fetcher:Fetcher=fetch):Promise<PersonalAttempts>{
 if(before!==null&&!attemptListCursor(before))throw new DetroidRequestError('invalid');
 const params=new URLSearchParams({view:'attempts'});if(before!==null)params.set('before',before);
 const response=await fetcher('/api/detroid?'+params,{cache:'no-store',credentials:'same-origin',signal});
 await check(response);const value=await response.json();
 if(!validAttemptList(value,true)||value.nextCursor!==null&&value.nextCursor===before)throw new DetroidRequestError('retry');
 return value;
}
