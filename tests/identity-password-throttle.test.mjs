import test from 'node:test';
import assert from 'node:assert/strict';
import {authorizePasswordChangeAttempt} from '../lib/identity-access/password-change-throttle.mjs';
const ID='aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa';
const valid={id:ID,email:'user@example.test',email_confirmed_at:'2026-01-01T00:00:00Z'};
const auth=(user=valid,error=null)=>({getUser:async()=>({data:{user},error})});
test('only authenticated, confirmed, permanent users can consume attempt budget',async()=>{
 let calls=0;
 const consume=async()=>{calls++; return {allowed:true}};
 for(const u of [null,{...valid,id:'bad'}, {...valid,email_confirmed_at:null}, {...valid,email:null}, {...valid,is_anonymous:true}]){
  assert.deepEqual(await authorizePasswordChangeAttempt(auth(u),consume),{status:401});
 }
 assert.deepEqual(await authorizePasswordChangeAttempt(auth(valid,new Error('bad token')),consume),{status:401});
 assert.equal(calls,0);
});
test('all attempts use a private ID-based bucket with bounded budget',async()=>{
 let values;
 const result=await authorizePasswordChangeAttempt(auth(),async (...args)=>{values=args;return {allowed:true}});
 assert.deepEqual(result,{status:200});
 assert.deepEqual(values,[`identity-password-change:${ID}`,5,900]);
});
test('exceeded limits become 429 with safe Retry-After',async()=>{
 for(const [delay,expected] of [[45,45],[0,60],[-1,60],[999999,3600],['bad',60]]){
  const res=await authorizePasswordChangeAttempt(auth(),async()=>({allowed:false,retry_after_seconds:delay}));
  assert.deepEqual(res,{status:429,retryAfter:expected});
 }
});
test('rate limiter failure, invalid reply or thrown network error deny operation',async()=>{
 const gateResponses=[{},null,{allowed:'true'},{allowed:0}];
 for(const response of gateResponses) {
  const result=await authorizePasswordChangeAttempt(auth(),async()=>response);
  assert.equal(result.status,503);
 }
 assert.equal((await authorizePasswordChangeAttempt(auth(),async()=>{throw Error('private diagnostic')})).status,503);
});
