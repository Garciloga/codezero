/** Browser-local storage only. Identity is an address, never an authorization grant. */
export type QueuedPunch=Record<string,unknown>&{clientPunchId:string;type:string};
type Store=Pick<Storage,'getItem'|'setItem'>;
export const punchQueueKey=(org:string,user:string)=>`tt-queue:v2:${encodeURIComponent(org)}:${encodeURIComponent(user)}`;
export function readPunchQueue(store:Store,key:string):QueuedPunch[]{
 const raw=store.getItem(key);
 if(raw===null)return [];
 let rows:unknown;
 try{rows=JSON.parse(raw);}catch{throw Error('OFFLINE_QUEUE_UNREADABLE');}
 if(!Array.isArray(rows)||rows.some(p=>!p||typeof p!=='object'||Array.isArray(p)||typeof p.clientPunchId!=='string'||!p.clientPunchId||typeof p.type!=='string'))throw Error('OFFLINE_QUEUE_UNREADABLE');
 return rows;
}
export function appendPunch(store:Store,key:string,punch:QueuedPunch){
 const rows=readPunchQueue(store,key);
 if(!rows.some(p=>p.clientPunchId===punch.clientPunchId))rows.push(punch);
 store.setItem(key,JSON.stringify(rows));
 return rows.length;
}
/** A verdict list in a non-2xx response is NOT proof that a write committed. */
export function acknowledgePunches(store:Store,key:string,sent:QueuedPunch[],results:unknown){
 const ids=new Set(sent.map(p=>p.clientPunchId));
 const acknowledged=new Set<string>();let rejected=0;
 if(Array.isArray(results))for(const result of results){
  if(result&&ids.has(result.clientPunchId)&&['ACCEPTED','DUPLICATE','REJECTED'].includes(result.status)&&!acknowledged.has(result.clientPunchId)){
   acknowledged.add(result.clientPunchId);if(result.status==='REJECTED')rejected++;
  }
 }
 const remaining=readPunchQueue(store,key).filter(p=>!acknowledged.has(p.clientPunchId));
 store.setItem(key,JSON.stringify(remaining));
 return {remaining:remaining.length,complete:acknowledged.size===ids.size,rejected};
}
export function hasLegacyPunchQueue(store:Store,org:string){
 const raw=store.getItem(`tt-queue:${org}`);
 if(raw===null)return false;
 try{const value:unknown=JSON.parse(raw);return !Array.isArray(value)||value.length>0;}catch{return true;}
}
/** Serialize read-modify-write across tabs where Web Locks is available.
 * Fallback retains compatibility; server clientPunchId still deduplicates retries. */
export async function updatePunchQueue<T>(key:string,work:()=>T):Promise<T>{
 if(typeof navigator!=='undefined'&&navigator.locks)return navigator.locks.request(key+':storage',work);
 return work();
}
