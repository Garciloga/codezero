import test from "node:test";
import assert from "node:assert/strict";
import { signWebhook, verifyWebhookSignature, validateWebhookDestination,
  makeOutboundWebhookHandler, makeIncomingWebhookConsumer,
  verifyRotatedWebhookSignature } from "../lib/integration-engine/webhooks.mjs";
import { createIntegrationEngine, createMemoryIntegrationStore } from "../lib/integration-engine/core.mjs";

const secret = "fixture-only-not-a-real-secret-0000000000000";
const body = JSON.stringify({ id: "evt-1", type: "external.alert",
  occurredAt: new Date(1000*1000).toISOString(), payload: { state: "ready" } });
test("HMAC validates exact body, rejects tampering and expired timestamps", () => {
  const signature = signWebhook({ secret, body, timestamp: 1000 });
  assert.equal(verifyWebhookSignature({ secret, body, signature, nowSeconds: 1000 }), true);
  assert.throws(() => verifyWebhookSignature({ secret, body: body + " ", signature, nowSeconds: 1000 }), { code: "INVALID_SIGNATURE" });
  assert.throws(() => verifyWebhookSignature({ secret, body, signature, nowSeconds: 1301 }), { code: "EXPIRED_SIGNATURE" });
  assert.throws(() => verifyWebhookSignature({ secret, body, signature: "t=1000,v1=" + "0".repeat(64), nowSeconds: 1000 }), { code: "INVALID_SIGNATURE" });
});
test("outbound allowlist blocks HTTP, localhost, credentials, IP and unapproved hosts", () => {
  assert.equal(validateWebhookDestination("https://partner.example/hook", ["partner.example"]), "https://partner.example/hook");
  for (const url of ["http://partner.example", "https://localhost", "https://127.0.0.1",
    "https://wrong.example", "https://user:pass@partner.example", "https://partner.example:8443"]) {
    assert.throws(() => validateWebhookDestination(url, ["partner.example"]), { code: "INVALID_DESTINATION" });
  }
});
test("outbound webhook injects signed body, stable idempotency key and tenant-scoped credential lookup", async () => {
  const requests = [];
  const lookup = [];
  const fn = makeOutboundWebhookHandler({ allowHosts: ["partner.example"], authorizeEgress: async () => true,
    resolveSecret: async arg => { lookup.push(arg); return secret; },
    fetchImpl: async (...args) => { requests.push(args); return { ok: true, status: 200 }; } });
  await fn({ tenantId: "org-a", idempotencyKey: "org-a:run-1", event: { id: "evt-1" },
    configuration: { endpoint: "https://partner.example/hook", secretRef: "partner-key" } });
  assert.deepEqual(lookup, [{ tenantId: "org-a", secretRef: "partner-key" }]);
  const [url, opts] = requests[0];
  assert.equal(url, "https://partner.example/hook");
  assert.equal(opts.redirect, "error");
  assert.equal(opts.headers["idempotency-key"], "org-a:run-1");
  assert.equal(verifyWebhookSignature({ secret, body: opts.body, signature: opts.headers["x-garciloga-signature"] }), true);
});
test("network/429/503 are retryable; permanent 4xx errors are not", async () => {
  for (const [status, retryable] of [[400, false], [429, true], [503, true]]) {
    const fn = makeOutboundWebhookHandler({ allowHosts: ["partner.example"], authorizeEgress: async () => true, resolveSecret: async () => secret,
      fetchImpl: async () => ({ ok: false, status }) });
    await assert.rejects(fn({ tenantId: "org-a", event: { id: "e" }, idempotencyKey: "k",
      configuration: { endpoint: "https://partner.example", secretRef: "ref" } }), error => error.retryable === retryable);
  }
});
test("inbound signature and dedup are enforced; tenant cannot be overridden by JSON", async () => {
  const store = createMemoryIntegrationStore();
  const actor = { tenantId: "org-a" };
  const engine = createIntegrationEngine({ store, handlers: { "mock.record": async () => {} },
    authorize: ({ actor, tenantId }) => actor.tenantId === tenantId, clock: () => 100000 });
  await engine.upsertWorkflow({ id: "flow-1", tenantId: "org-a", enabled: true,
    trigger: { eventType: "external.alert" }, conditions: [], action: { handler: "mock.record", configuration: {} } }, actor);
  const incoming = makeIncomingWebhookConsumer({ engine, providerId: "partner", resolveSecret: async () => secret });
  const forged = JSON.stringify({ ...JSON.parse(body), tenantId: "org-b" });
  const signature = signWebhook({ secret, body: forged, timestamp: 1000 });
  assert.equal((await incoming({ tenantId: "org-a", actor, rawBody: forged, signature, nowSeconds: 1000 })).accepted, true);
  assert.equal((await incoming({ tenantId: "org-a", actor, rawBody: forged, signature, nowSeconds: 1000 })).accepted, false);
  assert.equal((await engine.listRuns("org-a", actor))[0].event.tenantId, "org-a");
});

test("missing egress policy is configuration error and denied endpoints never load secrets", async () => {
  assert.throws(() => makeOutboundWebhookHandler({
    allowHosts:["partner.example"],resolveSecret:async()=>secret,
    fetchImpl:async()=>({ok:true,status:200}),
  }), {code:"CONFIG_ERROR"});
  assert.throws(() => makeOutboundWebhookHandler({
    allowHosts:["partner.example"],resolveSecret:async()=>secret,
    authorizeEgress:async()=>true,
  }), {code:"CONFIG_ERROR"});
  let fetched=0, lookedUp=0, checked=0;
  const fn=makeOutboundWebhookHandler({
    allowHosts:["partner.example"],
    authorizeEgress:async ({tenantId,destination})=>{
      checked++;assert.equal(tenantId,"org-a");
      assert.equal(destination,"https://partner.example/");return false;
    },
    resolveSecret:async()=>{lookedUp++;return secret;},
    fetchImpl:async()=>{fetched++;return {ok:true,status:200};},
  });
  await assert.rejects(fn({tenantId:"org-a",event:{id:"e"},
    idempotencyKey:"org-a:e",configuration:{endpoint:"https://partner.example",secretRef:"ref"}
  }),error=>error.code==="EGRESS_DENIED"&&error.retryable===false);
  assert.equal(checked,1);
  assert.equal(lookedUp,0);
  assert.equal(fetched,0);
});

test("vault-resolved key rotation honors explicit expiry and max 24h overlap",()=>{
  const old="old-webhook-fixture-secret-00000000000";
  const nowSeconds=10000;
  const oldSig=signWebhook({secret:old,body,timestamp:nowSeconds});
  const currentSig=signWebhook({secret,body,timestamp:nowSeconds});
  const options={activeSecret:secret,previousSecret:old,previousValidUntilSeconds:nowSeconds+600,
    body,nowSeconds};
  assert.equal(verifyRotatedWebhookSignature({...options,signature:oldSig}),true);
  assert.equal(verifyRotatedWebhookSignature({...options,signature:currentSig}),true);
  assert.throws(()=>verifyRotatedWebhookSignature({...options,signature:oldSig,
    previousValidUntilSeconds:nowSeconds-1}),{code:"INVALID_SIGNATURE"});
  assert.throws(()=>verifyRotatedWebhookSignature({...options,signature:oldSig,
    previousValidUntilSeconds:nowSeconds+90000}),{code:"INVALID_CONFIG"});
  assert.throws(()=>verifyRotatedWebhookSignature({...options,signature:oldSig,
    previousSecret:null}),{code:"INVALID_CONFIG"});
});

test("incoming webhook accepts prior signing key only within approved rotation window",async()=>{
  const old="old-webhook-fixture-secret-00000000000";
  const engine={publish:async(event)=>({accepted:true,runIds:[event.id]})};
  const handler=makeIncomingWebhookConsumer({engine,providerId:"demo",
    resolveSecret:async()=>({
      activeSecret:secret,previousSecret:old,previousValidUntilSeconds:1500,
    }),
  });
  const signature=signWebhook({secret:old,body,timestamp:1000});
  assert.deepEqual(await handler({tenantId:"org-a",actor:{tenantId:"org-a"},
    rawBody:body,signature,nowSeconds:1000}),{accepted:true,runIds:["demo.evt-1"]});
  const laterSignature=signWebhook({secret:old,body,timestamp:1600});
  await assert.rejects(handler({tenantId:"org-a",actor:{tenantId:"org-a"},
    rawBody:body,signature:laterSignature,nowSeconds:1600}),{code:"INVALID_SIGNATURE"});
});

test("incoming consumer rejects stale, future and missing occurrence timestamps",async()=>{
  const engine={publish:async()=>({accepted:true})};
  const incoming=makeIncomingWebhookConsumer({engine,providerId:"partner",resolveSecret:async()=>secret,
    maxEventAgeSeconds:3600,maxFutureSkewSeconds:300});
  const emit=async occurredAt=>{
    const raw=JSON.stringify({id:"evt-age",type:"external.alert",payload:{state:"ready"},
      ...(occurredAt===undefined?{}:{occurredAt})});
    return incoming({tenantId:"org-a",actor:{tenantId:"org-a"},rawBody:raw,
      signature:signWebhook({secret,body:raw,timestamp:10000}),nowSeconds:10000});
  };
  await assert.rejects(emit(undefined),{code:"INVALID_EVENT_AGE"});
  await assert.rejects(emit(new Date((10000-3601)*1000).toISOString()),{code:"INVALID_EVENT_AGE"});
  await assert.rejects(emit(new Date((10000+301)*1000).toISOString()),{code:"INVALID_EVENT_AGE"});
  assert.equal((await emit(new Date((10000-3599)*1000).toISOString())).accepted,true);
  assert.equal((await emit(new Date((10000+299)*1000).toISOString())).accepted,true);
  assert.throws(()=>makeIncomingWebhookConsumer({
    engine,providerId:"partner",resolveSecret:async()=>secret,maxEventAgeSeconds:9999999,
  }),{code:"CONFIG_ERROR"});
});

test("pre-cancelled webhook work never accesses policy, vault or outbound network",async()=>{
  const controller=new AbortController();
  controller.abort();
  let checked=0,secrets=0,requests=0;
  const fn=makeOutboundWebhookHandler({
    allowHosts:["partner.example"],
    authorizeEgress:async()=>{checked++;return true},
    resolveSecret:async()=>{secrets++;return secret},
    fetchImpl:async()=>{requests++;return {ok:true,status:200}},
  });
  await assert.rejects(fn({tenantId:"org-a",event:{id:"e"},
    idempotencyKey:"org-a:flow:e",signal:controller.signal,
    configuration:{endpoint:"https://partner.example",secretRef:"vault-1"},
  }),{code:"ACTION_CANCELLED",retryable:true});
  assert.deepEqual([checked,secrets,requests],[0,0,0]);
});

test("cancellation while resolving a vault reference prevents outgoing delivery",async()=>{
  const controller=new AbortController();
  let start,finish;const entered=new Promise(resolve=>start=resolve);
  const vault=new Promise(resolve=>finish=resolve);
  let network=0;
  const fn=makeOutboundWebhookHandler({
    allowHosts:["partner.example"],authorizeEgress:async()=>true,
    resolveSecret:async()=>{start();return vault},
    fetchImpl:async()=>{network++;return {ok:true,status:200}},
  });
  const pending=fn({tenantId:"org-a",event:{id:"e"},idempotencyKey:"org-a:flow:e",
    signal:controller.signal,
    configuration:{endpoint:"https://partner.example",secretRef:"vault-1"}});
  await entered;
  controller.abort();
  finish(secret);
  await assert.rejects(pending,{code:"ACTION_CANCELLED",retryable:true});
  assert.equal(network,0);
});

test("worker cancellation reaches active HTTPS request as a combined AbortSignal",async()=>{
  const controller=new AbortController();
  let active,requestSignal;
  const entered=new Promise(resolve=>active=resolve);
  const fn=makeOutboundWebhookHandler({
    allowHosts:["partner.example"],authorizeEgress:async()=>true,
    resolveSecret:async()=>secret,
    fetchImpl:async(_url,options)=>{
      requestSignal=options.signal;active();
      return new Promise((_,reject)=>{
        options.signal.addEventListener("abort",()=>reject(Error("cancelled")),{once:true});
      });
    },
  });
  const pending=fn({tenantId:"org-a",event:{id:"e"},idempotencyKey:"org-a:flow:e",
    signal:controller.signal,
    configuration:{endpoint:"https://partner.example",secretRef:"vault-1"}});
  await entered;
  assert.equal(requestSignal.aborted,false);
  controller.abort();
  await assert.rejects(pending,{code:"ACTION_CANCELLED",retryable:true});
  assert.equal(requestSignal.aborted,true);
});

test("late successful HTTPS response cannot turn cancelled work into a success",async()=>{
  const controller=new AbortController();
  let started,finish;const entered=new Promise(resolve=>started=resolve);
  const fetchResult=new Promise(resolve=>finish=resolve);
  const fn=makeOutboundWebhookHandler({
    allowHosts:["partner.example"],authorizeEgress:async()=>true,
    resolveSecret:async()=>secret,fetchImpl:async()=>{started();return fetchResult},
  });
  const pending=fn({tenantId:"org-a",event:{id:"e"},idempotencyKey:"org-a:flow:e",
    signal:controller.signal,
    configuration:{endpoint:"https://partner.example",secretRef:"vault-1"}});
  await entered;
  controller.abort();
  finish({ok:true,status:200});
  await assert.rejects(pending,{code:"ACTION_CANCELLED",retryable:true});
});

test("incoming webhook blocks tenant spoofing before vault lookup and event publication",async()=>{
 let secrets=0,published=0;
 const handler=makeIncomingWebhookConsumer({
   engine:{publish:async()=>{published++;return {accepted:true}}},
   providerId:"partner",resolveSecret:async()=>{secrets++;return secret},
 });
 const sig=signWebhook({secret,body,timestamp:1000});
 for(const sample of [
   {tenantId:"org-b",actor:{tenantId:"org-a"}},
   {tenantId:"../org-a",actor:{tenantId:"../org-a"}},
   {tenantId:"org-a",actor:null},
   {tenantId:"org-a",actor:{tenantId:"org-b"}},
 ]){
   await assert.rejects(handler({...sample,rawBody:body,signature:sig,
     nowSeconds:1000}),{code:"FORBIDDEN",retryable:false});
 }
 assert.equal(secrets,0);
 assert.equal(published,0);
});
