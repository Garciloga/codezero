import type {Command} from './engine';
type ObjectValue=Record<string,unknown>;
function object(value:unknown):value is ObjectValue{return !!value&&typeof value==='object'&&!Array.isArray(value);}
function exact(value:ObjectValue,keys:string[]){return Object.keys(value).length===keys.length&&keys.every(key=>Object.hasOwn(value,key));}
/** Written closing deliverable requested by the terminal scene: 120–6000 chars, no control characters. */
export const closingText=(v:unknown):v is string=>typeof v==='string'&&v.trim().length>=120&&v.length<=6000&&!/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/.test(v);
export const attemptId=(id:unknown):id is string=>typeof id==='string'&&/^[a-zA-Z0-9_-]{1,100}$/.test(id);
function command(value:unknown):value is Command{
 return object(value)&&exact(value,['requestId','node','choice','reason','confidence','assistance'])
  &&[value.requestId,value.node,value.choice].every(attemptId)
  &&typeof value.reason==='string'&&value.reason.trim().length>=10&&value.reason.length<=4000
  &&Number.isInteger(value.confidence)&&Number(value.confidence)>=0&&Number(value.confidence)<=100
  &&['independent','guided'].includes(String(value.assistance));
}
export type WriteRequest=
 |{action:'start';id:string;company:string;scenario?:string}
 |{action:'submit';id:string;revision:number;command:Command}
 |{action:'rename';id:string;revision:number;company:string}
 |{action:'explore';id:string;forkSequence:number;commands:Command[]}
 |{action:'request_review';id:string;revision:number;closing:string};
export function decodeWrite(value:unknown):WriteRequest|null{
 if(!object(value)||!attemptId(value.id))return null;
 if(value.action==='start'&&(exact(value,['action','id','company'])||(exact(value,['action','id','company','scenario'])&&attemptId(value.scenario)))&&typeof value.company==='string')return value as WriteRequest;
 if(value.action==='explore'&&exact(value,['action','id','forkSequence','commands'])&&Number.isSafeInteger(value.forkSequence)&&Number(value.forkSequence)>0&&Array.isArray(value.commands)&&value.commands.length<=50&&value.commands.every(command))return value as WriteRequest;
 if(!Number.isSafeInteger(value.revision)||Number(value.revision)<0)return null;
 if(value.action==='submit'&&exact(value,['action','id','revision','command'])&&command(value.command))return value as WriteRequest;
 if(value.action==='request_review'&&exact(value,['action','id','revision','closing'])&&closingText(value.closing))return value as WriteRequest;
 if(value.action==='rename'&&exact(value,['action','id','revision','company'])&&typeof value.company==='string')return value as WriteRequest;
 return null;
}
export function privateJson(value:unknown,status=200){return Response.json(value,{status,headers:{'Cache-Control':'private, no-store','X-Robots-Tag':'noindex, nofollow'}});}
export function failure(error:unknown){
 const code=error instanceof Error?error.message:'';
 if(code==='NOT_FOUND')return privateJson({error:code},404);
 if(['FORBIDDEN','EXPLORATION_FORBIDDEN'].includes(code))return privateJson({error:code},403);
 if(['REVISION_CONFLICT','ATTEMPT_EXISTS','IDEMPOTENCY_CONFLICT','STALE_DECISION','ATTEMPT_NOT_FINISHED'].includes(code))return privateJson({error:code},409);
 if(['INVALID_COMMAND','INVALID_TRANSITION','INVALID_COMPANY_NAME','INVALID_ID','INVALID_FORK','INVALID_EXPLORATION','EXPLORATION_REQUEST_REUSED','UNCHANGED_FORK'].includes(code))return privateJson({error:code},400);
 return privateJson({error:'DETROID_UNAVAILABLE'},503);
}
