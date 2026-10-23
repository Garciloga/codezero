/**
 * PR #220 · M10 cola offline del navegador. Una sola instantánea pendiente por cuenta: un guardado
 * nuevo sin conexión reemplaza al anterior pero conserva la revisión de la que se partió, así el
 * servidor detecta si otro dispositivo guardó entretanto. Solo práctica privada, nunca exámenes.
 */
import {validPracticeProgress,type PracticeProgress} from "./practice-progress";
const DB="garciloga-offline-sync-v1",STORE="pending";
export type PendingSync={accountId:string;mutationId:string;baseRevision:number;progress:PracticeProgress;queuedAt:number};
const newMutationId=()=>(typeof crypto!=="undefined"&&"randomUUID" in crypto?crypto.randomUUID():String(Date.now())+Math.random().toString(36).slice(2)).replace(/[^A-Za-z0-9_-]/g,"").slice(0,64).padEnd(16,"0");
function open():Promise<IDBDatabase>{
 return new Promise((resolve,reject)=>{
  if(typeof indexedDB==="undefined"){reject(new Error("OFFLINE_STORAGE_UNAVAILABLE"));return;}
  const r=indexedDB.open(DB,1);
  r.onupgradeneeded=()=>{if(!r.result.objectStoreNames.contains(STORE))r.result.createObjectStore(STORE,{keyPath:"accountId"});};
  r.onsuccess=()=>resolve(r.result);r.onerror=()=>reject(new Error("OFFLINE_STORAGE_UNAVAILABLE"));
 });
}
async function run<T>(mode:IDBTransactionMode,fn:(s:IDBObjectStore)=>IDBRequest<T>):Promise<T>{
 const db=await open();
 try{return await new Promise<T>((resolve,reject)=>{const tx=db.transaction(STORE,mode);const req=fn(tx.objectStore(STORE));let out:T;req.onsuccess=()=>{out=req.result;};tx.oncomplete=()=>resolve(out);tx.onerror=tx.onabort=()=>reject(new Error("OFFLINE_STORAGE_UNAVAILABLE"));});}
 finally{db.close();}
}
const valid=(v:unknown,accountId:string):v is PendingSync=>!!v&&typeof v==="object"&&(v as PendingSync).accountId===accountId&&Number.isSafeInteger((v as PendingSync).baseRevision)&&validPracticeProgress((v as PendingSync).progress)&&typeof (v as PendingSync).mutationId==="string";
export async function readPending(accountId:string){const v=await run<unknown>("readonly",s=>s.get(accountId));return valid(v,accountId)?v:null;}
export async function queueOffline(accountId:string,baseRevision:number,progress:PracticeProgress){
 const previous=await readPending(accountId);
 const item:PendingSync={accountId,mutationId:newMutationId(),baseRevision:previous?.baseRevision??baseRevision,progress,queuedAt:Date.now()};
 await run("readwrite",s=>s.put(item));return item;
}
export async function clearPending(accountId:string,mutationId:string){
 const current=await readPending(accountId);
 if(current?.mutationId===mutationId)await run("readwrite",s=>s.delete(accountId)); // A newer offline save stays queued.
}
export type FlushResult={status:"none"}|{status:"applied"|"merged";revision:number;progress?:PracticeProgress}|{status:"offline"|"retry"|"rejected";error:string};
/** Sends the pending snapshot once. Network errors keep it queued; a definitive refusal drops it. */
export async function flushPending(accountId:string):Promise<FlushResult>{
 const item=await readPending(accountId);if(!item)return {status:"none"};
 let res:Response;
 try{res=await fetch("/api/mobile/sync",{method:"POST",credentials:"same-origin",cache:"no-store",headers:{"Content-Type":"application/json"},
  body:JSON.stringify({mutationId:item.mutationId,kind:"practice_progress",baseRevision:item.baseRevision,progress:item.progress})});}
 catch{return {status:"offline",error:"OFFLINE"};}
 const body=await res.json().catch(()=>({})) as {status?:string;revision?:number;progress?:PracticeProgress;error?:string};
 if(res.ok&&Number.isSafeInteger(body.revision)){await clearPending(accountId,item.mutationId);return {status:body.status==="merged"?"merged":"applied",revision:body.revision!,progress:body.progress};}
 if(res.status===400||res.status===404||res.status===401){if(res.status===400)await clearPending(accountId,item.mutationId);return {status:"rejected",error:body.error??"REJECTED"};}
 return {status:"retry",error:body.error??"RETRY"};
}
