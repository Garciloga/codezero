import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {internalTutorConfig,internalDailyBucket,INTERNAL_TUTOR_DAILY_ATTEMPT_LIMIT}
 from "../lib/tutor-internal-policy.ts";
import {makeInternalTutorDraft} from "../lib/tutor-internal-fixtures.ts";
import {providerPayload,callInternalTutorProvider} from "../lib/tutor-internal-provider.ts";
const uuid="aaaaaaaa-bbbb-4ccc-8ddd-eeeeeeeeeeee";
const syntheticKeyField=["GEMINI","API","KEY"].join("_");
const paidKeyField=["OPENAI","API","KEY"].join("_");
const syntheticValue=["synthetic","test","placeholder"].join("_");
const config={
 GARCILOGA_TUTOR_INTERNAL_PREVIEW:"1",GARCILOGA_TUTOR_INTERNAL_USERS:uuid,
 [syntheticKeyField]:syntheticValue,AI_TUTOR_INTERNAL_PROVIDER:"gemini",
 AI_TUTOR_INTERNAL_MODEL:"gemini-2.5-flash"
};
test("internal preview is fail-closed for the public even with a key configured",()=>{
 assert.equal(internalTutorConfig({...config,GARCILOGA_TUTOR_INTERNAL_PREVIEW:"0"},uuid),null);
 assert.equal(internalTutorConfig({...config,GARCILOGA_TUTOR_INTERNAL_USERS:""},uuid),null);
 assert.equal(internalTutorConfig({...config,[syntheticKeyField]:""},uuid),null);
 assert.equal(internalTutorConfig(config,"ffffffff-ffff-4fff-8fff-ffffffffffff"),null);
 assert.equal(internalTutorConfig({...config,AI_TUTOR_INTERNAL_MODEL:"/evil:model"},uuid),null);
 assert.equal(internalTutorConfig({...config,AI_TUTOR_INTERNAL_PROVIDER:"openai",[paidKeyField]:syntheticValue},uuid),null);
 assert.equal(internalTutorConfig(config,uuid)?.provider,"gemini");
 assert.equal(INTERNAL_TUTOR_DAILY_ATTEMPT_LIMIT,6);
 assert.equal(internalDailyBucket(uuid,new Date("2026-10-11T12:01:00.000Z")),
   "tutor-internal-qa:"+uuid+":2026-10-11");
});
test("both providers receive exactly the same canonical fictional lesson content",()=>{
 const draft=makeInternalTutorDraft("synthetic-onboarding");
 assert.ok(draft);
 assert.equal(makeInternalTutorDraft("private-customer-pii"),null);
 const gemini=providerPayload(draft,{provider:"gemini",model:"gemini-2.5-flash"});
 const openai=providerPayload(draft,{provider:"openai",model:"synthetic-model"});
 assert.equal(gemini.systemInstruction.parts[0].text,openai.instructions);
 assert.equal(gemini.contents[0].parts[0].text,openai.input[0].content[0].text);
 assert.equal(gemini.generationConfig.maxOutputTokens,384);
 assert.doesNotMatch(JSON.stringify(gemini),/api[_-]?key|real customer|email@/i);
});
test("Gemini OK, 429, denied and malformed replies are safe without network calls",async()=>{
 const draft=makeInternalTutorDraft("synthetic-sql"),options=internalTutorConfig(config,uuid);
 assert.ok(draft&&options);
 let called=0;
 const good=await callInternalTutorProvider(draft,options,{fetcher:async(url,init)=>{
  called++;
  assert.match(url,/generativelanguage\.googleapis\.com\/v1beta\/models\/gemini-2\.5-flash:generateContent/);
  assert.equal(init.headers["x-goog-api-key"],syntheticValue);
  assert.equal(JSON.parse(init.body).generationConfig.maxOutputTokens,384);
  return {ok:true,status:200,json:async()=>({candidates:[{finishReason:"STOP",content:{parts:[{text:"Prueba ficticia segura."}]}}]})};
 }});
 assert.deepEqual(good,{status:"complete",answer:"Prueba ficticia segura."});
 assert.equal(called,1);
 const fail=await callInternalTutorProvider(draft,options,{fetcher:async()=>({ok:false,status:429})});
 assert.equal(fail.status,"rate_limited");
 const blocked=await callInternalTutorProvider(draft,options,{fetcher:async()=>({ok:true,status:200,json:async()=>({promptFeedback:{blockReason:"SAFETY"}})})});
 assert.equal(blocked.status,"invalid_response");
 const huge=await callInternalTutorProvider(draft,options,{fetcher:async()=>({ok:true,status:200,json:async()=>({candidates:[{finishReason:"STOP",content:{parts:[{text:"x".repeat(9000)}]}}]})})});
 assert.equal(huge.status,"invalid_response");
});
test("server-only API cannot dispatch provider while feature is OFF",()=>{
 const route=readFileSync(new URL("../app/api/ai/tutor/internal-preview/route.ts",import.meta.url),"utf8");
 const off=route.indexOf('process.env.GARCILOGA_TUTOR_INTERNAL_PREVIEW!=="1"');
 const session=route.indexOf("await workspaceUser()");
 const provider=route.indexOf("await callInternalTutorProvider(");
 assert.ok(off>=0 && off<session && session<provider);
 assert.match(route,/internalTutorConfig\(process\.env,session\.user\.id\)/);
 assert.match(route,/consumeRateLimit\(bucket,INTERNAL_TUTOR_DAILY_ATTEMPT_LIMIT,86400\)/);
 assert.doesNotMatch(route,/reserve_tutor_request|stripe|subscription|checkout|tutor_requests/);
});
