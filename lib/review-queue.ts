export type ReviewQueueState='pending'|'reviewed'|'changes'|'waiting';
export type ReviewQueueFilter='pending'|'reviewed'|'changes'|'all';
export function reviewQueueState({canReview,hasReview,runState}:{canReview:boolean;hasReview:boolean;runState?:string}):ReviewQueueState{
 if(runState==='changes_requested')return 'changes';
 if(runState==='approved'||hasReview)return 'reviewed';
 return canReview?'pending':'waiting';
}
export function reviewQueueFilter(value:unknown):ReviewQueueFilter{
 return typeof value==='string'&&['pending','reviewed','changes','all'].includes(value)?value as ReviewQueueFilter:'pending';
}
export function buildReviewQueue<T extends {id:string;createdAt:string;state:ReviewQueueState}>(entries:readonly T[],filter:unknown){
 const selected=reviewQueueFilter(filter),counts={pending:0,reviewed:0,changes:0,waiting:0,all:entries.length};
 for(const entry of entries)counts[entry.state]++;
 const time=(text:string)=>Number.isFinite(Date.parse(text))?Date.parse(text):Infinity;
 const rows=entries.filter(e=>selected==='all'||e.state===selected).sort((a,b)=>time(a.createdAt)-time(b.createdAt)||a.id.localeCompare(b.id));
 return {selected,counts,rows};
}
