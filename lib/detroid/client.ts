import type {Journey} from './retrospective';
import type {WriteRequest} from './http';
import type {Locale} from '../localization/shared';
import type {ReviewStatus} from './evidence';
export type AttemptJourney=Journey&{id:string;revision:number;company:string;review?:ReviewStatus};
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
