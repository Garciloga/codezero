export type AttemptListItem={id:string;scenarioId:string;scenarioVersion:number;company:string;revision:number;createdAt:string;updatedAt:string};
export type AttemptListPage={attempts:AttemptListItem[];nextCursor:string|null};
export type PersonalAttempts={attempts:(AttemptListItem&{available:boolean})[];nextCursor:string|null};
const id=(v:unknown):v is string=>typeof v==='string'&&/^[a-zA-Z0-9_-]{1,100}$/.test(v);
const object=(v:unknown):v is Record<string,unknown>=>!!v&&typeof v==='object'&&!Array.isArray(v);
const exact=(v:Record<string,unknown>,keys:string[])=>Object.keys(v).length===keys.length&&keys.every(k=>Object.hasOwn(v,k));
function timestamp(v:unknown):v is string{
 if(typeof v!=='string'||!/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d{1,6})?Z$/.test(v)||v.startsWith('0000'))return false;
 const d=new Date(v);return Number.isFinite(d.valueOf())&&d.toISOString().slice(0,19)===v.slice(0,19);
}
/** Cursor is a creation boundary, not an authorization token. Preserve microseconds. */
export function attemptListCursor(value:unknown):{at:string;id:string}|null{
 if(typeof value!=='string'||value.length>130)return null;
 const [at,key,...extra]=value.split('~');return !extra.length&&timestamp(at)&&id(key)?{at,id:key}:null;
}
export function validAttemptList(value:unknown,presented:true):value is PersonalAttempts;
export function validAttemptList(value:unknown,presented?:false):value is AttemptListPage;
export function validAttemptList(value:unknown,presented=false):boolean{
 if(!object(value)||!exact(value,['attempts','nextCursor'])||!Array.isArray(value.attempts)||value.attempts.length>10)return false;
 const ids=new Set<string>();
 for(const item of value.attempts){
  if(!object(item)||!exact(item,['id','scenarioId','scenarioVersion','company','revision','createdAt','updatedAt',...(presented?['available']:[])])||!id(item.id)||ids.has(item.id)||!id(item.scenarioId)||!Number.isSafeInteger(item.scenarioVersion)||Number(item.scenarioVersion)<1||typeof item.company!=='string'||![...item.company.trim()].length||[...item.company].length>80||/[\u0000-\u001f<>]/.test(item.company)||!Number.isSafeInteger(item.revision)||Number(item.revision)<0||!timestamp(item.createdAt)||!timestamp(item.updatedAt)||presented&&typeof item.available!=='boolean')return false;
  ids.add(item.id);
 }
 if(value.nextCursor===null)return true;
 const cursor=attemptListCursor(value.nextCursor),last=value.attempts.at(-1);
 return value.attempts.length===10&&!!cursor&&cursor.at===last?.createdAt&&cursor.id===last?.id;
}
