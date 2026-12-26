import test from "node:test";
import assert from "node:assert/strict";
import { invokeBoundedAction } from "../lib/integration-engine/action-timeout.mjs";

test("completed handler gets a live AbortSignal and cleans up timer",async()=>{
 const result=await invokeBoundedAction(async ({id,signal})=>{
   assert.equal(signal.aborted,false);
   return id;
 },{id:"one"},{timeoutMs:1000});
 assert.equal(result,"one");
});

test("uncooperative handler times out within bounded wall-clock duration",async()=>{
 let provided;
 const start=Date.now();
 await assert.rejects(invokeBoundedAction(({signal})=>{
   provided=signal;
   return new Promise(()=>{});
 },{}, {timeoutMs:60}),{code:"ACTION_TIMEOUT",retryable:true});
 assert.equal(provided.aborted,true);
 assert.ok(Date.now()-start<500);
});

test("external cancellation aborts the action and returns sanitized code",async()=>{
 const controller=new AbortController();
 let seen;
 const pending=invokeBoundedAction(({signal})=>{
   seen=signal;
   return new Promise(()=>{});
 },{}, {timeoutMs:2000,signal:controller.signal});
 controller.abort();
 await assert.rejects(pending,{code:"ACTION_CANCELLED",retryable:true});
 assert.equal(seen,undefined); // abort before the handler's scheduled microtask
});

test("late rejected promise after timeout is handled without unhandledRejection",async()=>{
 let rejectLate;
 await assert.rejects(invokeBoundedAction(()=>new Promise((_,reject)=>{rejectLate=reject}),
   {},{timeoutMs:50}),{code:"ACTION_TIMEOUT"});
 rejectLate(Error("late secret"));
 await Promise.resolve();
});

test("invalid timeout and already aborted signal reject before invoking handler",async()=>{
 let called=false;
 await assert.rejects(invokeBoundedAction(()=>{called=true}, {}, {timeoutMs:0}),{code:"INVALID_CONFIG"});
 const ctrl=new AbortController();ctrl.abort();
 await assert.rejects(invokeBoundedAction(()=>{called=true}, {}, {timeoutMs:100,signal:ctrl.signal}),
   {code:"ACTION_CANCELLED"});
 assert.equal(called,false);
});
