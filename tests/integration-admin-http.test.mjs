import test from "node:test";
import assert from "node:assert/strict";
import { createIntegrationAdminHttpHandler } from "../lib/integration-engine/admin-http.mjs";

const make = () => {
  const calls = [];
  const admin = {
    async overview(ctx,options){calls.push(["overview",ctx,options]);return {tenantId:ctx.tenantId,runs:[],catalog:[],total:0}},
    async installations(ctx){calls.push(["installations",ctx]);return []},
    async retryRun(ctx,id){calls.push(["retry",ctx,id]);return {retried:id==="flow:event"}},
    async upsertWorkflow(ctx,w){calls.push(["workflow",ctx,w]);return {id:w.id}},
    async configureConnector(ctx,opts){calls.push(["configure",ctx,opts]);return {status:"unverified"}},
    async disableConnector(ctx,id){calls.push(["disable",ctx,id]);return true},
  };
  const handler=createIntegrationAdminHttpHandler({
    admin,
    resolveContext:async req=>req?.trustedSession ? {tenantId:"qa-org-a",actorId:"trusted"} : null,
    verifyMutationRequest:async({request,context}) =>
      context.tenantId==="qa-org-a" && request.originTrusted===true &&
      request.csrfValidated===true,
  });
  const request=(operation,body={},extra={})=>({
    operation,method:"POST",contentType:"application/json",
    rawBody:JSON.stringify(body),trustedSession:true,originTrusted:true,
    csrfValidated:true,...extra,
  });
  return {handler,calls,request};
};

test("GET requires server-resolved session and returns no-store response",async()=>{
  const {handler,calls}=make();
  const denied=await handler({method:"GET",operation:"overview",params:{},identity:{actor:"admin"}});
  assert.equal(denied.status,401);
  const ok=await handler({method:"GET",operation:"overview",trustedSession:true,
    params:{status:"queued",page:2,pageSize:10}});
  assert.equal(ok.status,200);
  assert.equal(ok.headers["cache-control"],"no-store");
  assert.equal(JSON.parse(ok.body).tenantId,"qa-org-a");
  assert.deepEqual(calls[0][2],{status:"queued",page:2,pageSize:10});
});

test("mutation CSRF/origin policy is fail-closed before any privileged action",async()=>{
  const {handler,calls,request}=make();
  const forgery=await handler(request("retry",{runId:"flow:event"},{csrfValidated:false}));
  assert.equal(forgery.status,403);
  const otherOrigin=await handler(request("retry",{runId:"flow:event"},{originTrusted:false}));
  assert.equal(otherOrigin.status,403);
  assert.equal(calls.length,0);
  const ok=await handler(request("retry",{runId:"flow:event"}));
  assert.equal(JSON.parse(ok.body).retried,true);
  assert.equal(calls[0][1].tenantId,"qa-org-a");
});

test("JSON schema and request byte limits reject malformed or unsafe mutations",async()=>{
  const {handler,calls,request}=make();
  const invalid=[
    request("workflow",{workflow:{}},{contentType:"text/plain"}),
    request("workflow",{}, {rawBody:"not json"}),
    request("workflow",{}, {rawBody:'{"__proto__":{"admin":true}}'}),
    request("workflow",{}, {rawBody:'{"nested":{"constructor":123}}'}),
    request("workflow",{}, {rawBody:'{"a":'+JSON.stringify("x".repeat(17000))+'}'}),
  ];
  for(const sample of invalid){
    const result=await handler(sample);
    assert.equal(result.status,400);
  }
  assert.equal(calls.length,0);
});

test("only strict method/operation whitelist and sanitized error code are exposed",async()=>{
  const {handler,request}=make();
  assert.equal((await handler({method:"GET",operation:"unknown"})).status,404);
  assert.equal((await handler({method:"GET",operation:"retry"})).status,405);
  const forgedActor=await handler(request("configure",{
    tenantId:"another-tenant",connectorId:"demo",
    actor:{permissions:["*"],tenantId:"another-tenant"},
  }));
  assert.equal(forgedActor.status,200);
  const body=JSON.parse(forgedActor.body);
  assert.equal(body.status,"unverified");
  const errHandler=createIntegrationAdminHttpHandler({
    admin:{overview:async()=>{throw Error("postgres password secret=123");},
      installations:async()=>{},retryRun:async()=>{},upsertWorkflow:async()=>{},
      configureConnector:async()=>{},disableConnector:async()=>{}},
    resolveContext:async()=>({tenantId:"qa-org-a"}),verifyMutationRequest:async()=>true,
  });
  const result=await errHandler({operation:"overview",method:"GET"});
  assert.equal(result.status,500);
  assert.equal(result.body.includes("password"),false);
  assert.deepEqual(JSON.parse(result.body),{error:"INTERNAL_ERROR"});
});

test("handler constructor requires independent authentication and mutation protection",()=>{
  const stub={overview(){},installations(){},retryRun(){},upsertWorkflow(){},
    configureConnector(){},disableConnector(){}};
  assert.throws(()=>createIntegrationAdminHttpHandler({
    admin:stub,resolveContext:async()=>({}),
  }),{code:"INVALID_CONFIG"});
});

test("HTTP facade hides unknown upstream error codes and maps safe connector conflicts",async()=>{
 const stub={
   overview:async()=>{throw Object.assign(new Error("vault refused"),{
     code:"VAULT_SECRET_ACCESS_TOKEN_123456",
   })},
   installations:async()=>[],retryRun:async()=>{},
   upsertWorkflow:async()=>{},configureConnector:async()=>{},
   disableConnector:async()=>{},
 };
 const adapter=createIntegrationAdminHttpHandler({
   admin:stub,resolveContext:async()=>({tenantId:"qa-org-a"}),
   verifyMutationRequest:async()=>true,
 });
 const rejected=await adapter({method:"GET",operation:"overview"});
 assert.equal(rejected.status,500);
 assert.deepEqual(JSON.parse(rejected.body),{error:"INTERNAL_ERROR"});
 assert.equal(rejected.body.includes("VAULT_SECRET"),false);
 stub.overview=async()=>{throw Object.assign(new Error("stale"),{
   code:"VERIFICATION_STALE",
 })};
 const stale=await adapter({method:"GET",operation:"overview"});
 assert.equal(stale.status,409);
 assert.deepEqual(JSON.parse(stale.body),{error:"VERIFICATION_STALE"});
 stub.overview=async()=>{throw Object.assign(new Error("not configured"),{
   code:"INVALID_CONFIG",
 })};
 const config=await adapter({method:"GET",operation:"overview"});
 assert.equal(config.status,500);
 assert.deepEqual(JSON.parse(config.body),{error:"INTERNAL_ERROR"});
});
