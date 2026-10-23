/**
 * Garciloga M10 · private, unaccredited self-practice only.
 * Offline snapshots are encrypted before IndexedDB using a random, non-extractable
 * AES-GCM device key, stored separately as a structured-cloned CryptoKey.
 * This protects stored bytes, NOT against scripts executing in an unlocked session.
 * Legacy plaintext v1 pending data is purged on schema upgrade (feature is opt-in).
 */
import {validPracticeProgress,type PracticeProgress} from "./practice-progress";
const DB="garciloga-offline-sync-v1",STORE="pending",KEYS="device_keys";
const VERSION=2,TTL=7*24*60*60*1000,MAX_PAYLOAD=20_000;
const utf8=new TextEncoder(),decode=new TextDecoder("utf-8",{fatal:true});
const accountPattern=/^[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/i;
export type PendingSync={accountId:string;mutationId:string;baseRevision:number;progress:PracticeProgress;queuedAt:number};
export type EncryptedPending={version:2;accountId:string;expiresAt:number;iv:string;ciphertext:string};
type DeviceKey={accountId:string;key:CryptoKey};

function identity(accountId:string){
 if(!accountPattern.test(accountId))throw Error("INVALID_ACCOUNT");
 return accountId;
}
function subtle(){
 if(!globalThis.crypto?.subtle||!globalThis.crypto.getRandomValues)throw Error("CRYPTO_UNAVAILABLE");
 return globalThis.crypto;
}
function b64(bytes:Uint8Array){let raw="";for(const b of bytes)raw+=String.fromCharCode(b);return btoa(raw);}
function unb64(value:string){
 if(value.length>MAX_PAYLOAD*2||!/^[A-Za-z0-9+/]*={0,2}$/.test(value))throw Error("INVALID_CIPHERTEXT");
 return Uint8Array.from(atob(value),c=>c.charCodeAt(0));
}
const aad=(accountId:string,expiresAt:number)=>utf8.encode("garciloga-mobile-sync:v2:"+accountId+":"+expiresAt);
const mutationId=()=>b64(subtle().getRandomValues(new Uint8Array(24))).replace(/\+/g,"-").replace(/\//g,"_").replace(/=/g,"");

function open():Promise<IDBDatabase>{
 return new Promise((resolve,reject)=>{
  if(typeof indexedDB==="undefined"){reject(Error("OFFLINE_STORAGE_UNAVAILABLE"));return;}
  const req=indexedDB.open(DB,VERSION);
  req.onupgradeneeded=()=>{
   const db=req.result;
   // v1 persisted plain JSON. Never leave it on disk or import it as trusted data.
   if(db.objectStoreNames.contains(STORE))db.deleteObjectStore(STORE);
   db.createObjectStore(STORE,{keyPath:"accountId"});
   if(!db.objectStoreNames.contains(KEYS))db.createObjectStore(KEYS,{keyPath:"accountId"});
  };
  req.onsuccess=()=>resolve(req.result);
  req.onerror=()=>reject(Error("OFFLINE_STORAGE_UNAVAILABLE"));
  req.onblocked=()=>reject(Error("OFFLINE_STORAGE_BUSY"));
 });
}
async function run<T>(storeName:string,mode:IDBTransactionMode,handler:(s:IDBObjectStore)=>IDBRequest<T>):Promise<T>{
 const db=await open();
 try{return await new Promise<T>((resolve,reject)=>{
  let result:T,ended=false;
  const tx=db.transaction(storeName,mode);
  tx.onerror=tx.onabort=()=>{if(!ended){ended=true;reject(Error("OFFLINE_STORAGE_UNAVAILABLE"));}};
  tx.oncomplete=()=>{if(!ended){ended=true;resolve(result);}};
  try{
   const req=handler(tx.objectStore(storeName));
   req.onsuccess=()=>{result=req.result;};
   req.onerror=()=>{tx.abort();};
  }catch(e){tx.abort();if(!ended){ended=true;reject(e);}}
 });}
 finally{db.close();}
}
async function keyFor(accountId:string,create:boolean):Promise<CryptoKey|null>{
 const existing=await run<DeviceKey|undefined>(KEYS,"readonly",s=>s.get(accountId));
 if(existing?.key?.type==="secret"&&existing.key.extractable===false)return existing.key;
 if(!create)return null;
 const key=await subtle().subtle.generateKey({name:"AES-GCM",length:256},false,["encrypt","decrypt"]);
 try{await run<IDBValidKey>(KEYS,"readwrite",s=>s.add({accountId,key}));return key;}
 catch{
  // A concurrent tab may have generated the same account's key first.
  const raced=await run<DeviceKey|undefined>(KEYS,"readonly",s=>s.get(accountId));
  if(raced?.key?.type==="secret"&&raced.key.extractable===false)return raced.key;
  throw Error("ENCRYPTION_KEY_UNAVAILABLE");
 }
}
function validEnvelope(v:unknown,accountId:string):v is EncryptedPending{
 if(!v||typeof v!=="object")return false;
 const d=v as Partial<EncryptedPending>;
 return d.version===2&&d.accountId===accountId&&typeof d.iv==="string"&&d.iv.length===16
   &&typeof d.ciphertext==="string"&&d.ciphertext.length>20&&d.ciphertext.length<MAX_PAYLOAD*2
   &&Number.isSafeInteger(d.expiresAt)&&Number(d.expiresAt)>0;
}
export async function readPending(accountId:string,now=Date.now()):Promise<PendingSync|null>{
 identity(accountId);
 const value=await run<unknown>(STORE,"readonly",s=>s.get(accountId));
 if(value===undefined)return null;
 if(!validEnvelope(value,accountId))throw Error("OFFLINE_RECORD_INVALID");
 if(now>=value.expiresAt){await run<IDBValidKey>(STORE,"readwrite",s=>s.delete(accountId));return null;}
 const key=await keyFor(accountId,false);
 if(!key)throw Error("ENCRYPTION_KEY_UNAVAILABLE");
 let item:PendingSync;
 try{
  const bytes=await subtle().subtle.decrypt({name:"AES-GCM",iv:unb64(value.iv) as BufferSource,
   additionalData:aad(accountId,value.expiresAt) as BufferSource},key,unb64(value.ciphertext) as BufferSource);
  item=JSON.parse(decode.decode(bytes)) as PendingSync;
 }catch{throw Error("OFFLINE_DECRYPT_FAILED");}
 if(!item||item.accountId!==accountId||typeof item.mutationId!=="string"
   ||!/^[A-Za-z0-9_-]{16,64}$/.test(item.mutationId)||!Number.isSafeInteger(item.baseRevision)
   ||item.baseRevision<0||!validPracticeProgress(item.progress)||!Number.isSafeInteger(item.queuedAt)
   ||item.queuedAt+TTL!==value.expiresAt)throw Error("OFFLINE_RECORD_INVALID");
 return item;
}
export async function queueOffline(accountId:string,baseRevision:number,progress:PracticeProgress){
 identity(accountId);
 if(!Number.isSafeInteger(baseRevision)||baseRevision<0||!validPracticeProgress(progress))throw Error("INVALID_PRACTICE");
 const previous=await readPending(accountId);
 const item:PendingSync={accountId,mutationId:mutationId(),
  baseRevision:previous?.baseRevision??baseRevision,progress,queuedAt:Date.now()};
 const plain=utf8.encode(JSON.stringify(item));
 if(plain.byteLength>MAX_PAYLOAD)throw Error("OFFLINE_RECORD_TOO_LARGE");
 const iv=subtle().getRandomValues(new Uint8Array(12)),key=await keyFor(accountId,true),expiresAt=item.queuedAt+TTL;
 if(!key)throw Error("ENCRYPTION_KEY_UNAVAILABLE");
 const ciphertext=new Uint8Array(await subtle().subtle.encrypt({name:"AES-GCM",iv:iv as BufferSource,
  additionalData:aad(accountId,expiresAt) as BufferSource},key,plain as BufferSource));
 await run<IDBValidKey>(STORE,"readwrite",s=>s.put({version:2,accountId,expiresAt,iv:b64(iv),ciphertext:b64(ciphertext)} satisfies EncryptedPending));
 return item;
}
export async function clearPending(accountId:string,id:string){
 const current=await readPending(accountId);
 if(current?.mutationId===id)await run<IDBValidKey>(STORE,"readwrite",s=>s.delete(accountId));
}
export async function discardOfflineSync(accountId:string){
 identity(accountId);
 await run<IDBValidKey>(STORE,"readwrite",s=>s.delete(accountId));
 await run<IDBValidKey>(KEYS,"readwrite",s=>s.delete(accountId));
}
export type FlushResult={status:"none"}|{status:"applied"|"merged";revision:number;progress?:PracticeProgress}|{status:"offline"|"retry"|"rejected";error:string};
export async function flushPending(accountId:string):Promise<FlushResult>{
 const item=await readPending(accountId);if(!item)return {status:"none"};
 let res:Response;
 try{res=await fetch("/api/mobile/sync",{method:"POST",credentials:"same-origin",cache:"no-store",headers:{"Content-Type":"application/json"},
  body:JSON.stringify({mutationId:item.mutationId,kind:"practice_progress",baseRevision:item.baseRevision,progress:item.progress})});}
 catch{return {status:"offline",error:"OFFLINE"};}
 const body=await res.json().catch(()=>({})) as {status?:string;revision?:number;progress?:PracticeProgress;error?:string};
 if(res.ok&&Number.isSafeInteger(body.revision)){await clearPending(accountId,item.mutationId);return {status:body.status==="merged"?"merged":"applied",revision:body.revision!,progress:body.progress};}
 if(res.status===400){await clearPending(accountId,item.mutationId);return {status:"rejected",error:body.error??"REJECTED"};}
 if(res.status===401||res.status===404)return {status:"rejected",error:body.error??"REJECTED"};
 return {status:"retry",error:body.error??"RETRY"};
}
