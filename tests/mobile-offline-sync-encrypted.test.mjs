import {test,beforeEach} from "node:test";
import assert from "node:assert/strict";
import "fake-indexeddb/auto";
import {EMPTY_PRACTICE_PROGRESS} from "../lib/practice-progress.ts";
import {PRACTICE_ACTIVITIES} from "../lib/practice-learning.ts";
const firstId=PRACTICE_ACTIVITIES[0].id,secondId=PRACTICE_ACTIVITIES[1].id;
import {queueOffline,readPending,clearPending,discardOfflineSync,flushPending} from "../lib/mobile-sync-queue.ts";
import {IDBFactory} from "fake-indexeddb";
const A="00000000-0000-4000-8000-000000000001";
const B="00000000-0000-4000-8000-000000000002";
beforeEach(()=>{globalThis.indexedDB=new IDBFactory();});
const raw=async(accountId)=>{
 const db=await new Promise((resolve,reject)=>{const req=indexedDB.open("garciloga-offline-sync-v1",2);req.onsuccess=()=>resolve(req.result);req.onerror=()=>reject(req.error)});
 try{return await new Promise((resolve,reject)=>{const tx=db.transaction("pending","readonly");const req=tx.objectStore("pending").get(accountId);req.onsuccess=()=>resolve(req.result);req.onerror=()=>reject(req.error)})}
 finally{db.close()}
};
test("queued private self-practice is AES-GCM ciphertext, not readable JSON",async()=>{
 const progress={...EMPTY_PRACTICE_PROGRESS,passed:[firstId]};
 const item=await queueOffline(A,4,progress);
 assert.match(item.mutationId,/^[A-Za-z0-9_-]{16,64}$/);
 const saved=await raw(A);
 assert.equal(saved.version,2);
 assert.equal(saved.progress,undefined);
 assert.equal(saved.mutationId,undefined);
 assert.equal(saved.baseRevision,undefined);
 assert.equal(JSON.stringify(saved).includes(firstId),false);
 assert.ok(saved.ciphertext.length>50);
 assert.deepEqual((await readPending(A)).progress,progress);
 assert.equal(await readPending(B),null);
});
test("new offline edits rotate ciphertext, preserve original revision, and only clear matching id",async()=>{
 const p={...EMPTY_PRACTICE_PROGRESS};
 const first=await queueOffline(A,5,p),raw1=await raw(A);
 const second=await queueOffline(A,8,{...p,passed:[secondId]}),raw2=await raw(A);
 assert.equal(second.baseRevision,5);
 assert.notEqual(first.mutationId,second.mutationId);
 assert.notEqual(raw1.iv,raw2.iv);
 assert.notEqual(raw1.ciphertext,raw2.ciphertext);
 await clearPending(A,first.mutationId);assert.equal((await readPending(A)).mutationId,second.mutationId);
 await clearPending(A,second.mutationId);assert.equal(await readPending(A),null);
});
test("tampering with encrypted payload fails closed and discard purges the key",async()=>{
 await queueOffline(A,0,{...EMPTY_PRACTICE_PROGRESS});
 const db=await new Promise((resolve,reject)=>{const req=indexedDB.open("garciloga-offline-sync-v1",2);req.onsuccess=()=>resolve(req.result);req.onerror=()=>reject(req.error)});
 const saved=await raw(A);
 await new Promise((resolve,reject)=>{const tx=db.transaction("pending","readwrite");tx.objectStore("pending").put({...saved,expiresAt:saved.expiresAt+1});tx.oncomplete=resolve;tx.onerror=reject});db.close();
 await assert.rejects(readPending(A),/OFFLINE_DECRYPT_FAILED/);
 await discardOfflineSync(A);
 assert.equal(await readPending(A),null);
});
test("sync repeats safely after network failure and only removes ciphertext on confirmed success",async()=>{
 const p={...EMPTY_PRACTICE_PROGRESS,passed:[firstId]};
 const item=await queueOffline(A,3,p);
 const original=globalThis.fetch;
 try{
  globalThis.fetch=async()=>{throw new TypeError("offline")};
  assert.equal((await flushPending(A)).status,"offline");
  assert.equal((await readPending(A)).mutationId,item.mutationId);
  globalThis.fetch=async(url,init)=>{
   assert.equal(url,"/api/mobile/sync");
   const body=JSON.parse(init.body);
   assert.equal(body.baseRevision,3);
   assert.deepEqual(body.progress,p);
   return new Response(JSON.stringify({status:"applied",revision:4}),{status:200,headers:{"Content-Type":"application/json"}});
  };
  assert.equal((await flushPending(A)).status,"applied");
  assert.equal(await readPending(A),null);
 }finally{globalThis.fetch=original}
});
test("v1 plaintext pending snapshots are destroyed rather than migrated unencrypted",async()=>{
 const db=await new Promise((resolve,reject)=>{const req=indexedDB.open("garciloga-offline-sync-v1",1);req.onupgradeneeded=()=>req.result.createObjectStore("pending",{keyPath:"accountId"});req.onsuccess=()=>resolve(req.result);req.onerror=()=>reject(req.error)});
 await new Promise((resolve,reject)=>{const tx=db.transaction("pending","readwrite");tx.objectStore("pending").put({accountId:A,progress:EMPTY_PRACTICE_PROGRESS,baseRevision:0,mutationId:"old-plaintext-123456"});tx.oncomplete=resolve;tx.onerror=reject});db.close();
 assert.equal(await readPending(A),null);
 assert.equal(await raw(A),undefined);
});
