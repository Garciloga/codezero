import test from "node:test";
import assert from "node:assert/strict";
import { EventEmitter } from "node:events";
import {
  isPublicIPv4,createPinnedHttpsFetch,makeHardenedOutboundWebhookHandler,
} from "../lib/integration-engine/egress.mjs";

const secret="fixture-integration-egress-secret-only-00000";
const headers={
  "content-type":"application/json",
  "x-garciloga-signature":"t=1000,v1="+"a".repeat(64),
  "idempotency-key":"org-a:flow:evt",
};
const options={method:"POST",redirect:"error",headers,body:'{"ok":true}'};
function makeRequestHarness({status=200,responseBody="ok"}={}) {
  const calls=[];
  function requestImpl(url,requestOptions,onResponse) {
    const req=new EventEmitter();
    const call={destination:url.toString(),requestOptions,body:null,ip:null};
    calls.push(call);
    req.setTimeout=()=>req;
    req.destroy=(error)=>req.emit("error",error);
    req.end=body=>{
      call.body=body;
      Promise.resolve().then(()=>requestOptions.lookup(url.hostname,{all:true},(err,ip)=>{
        if(err){req.emit("error",err);return;}
        call.ip=ip;
        const res=new EventEmitter();
        res.statusCode=status;
        onResponse(res);
        res.emit("data",Buffer.from(responseBody));
        res.emit("end");
      }));
    };
    return req;
  }
  return {calls,requestImpl};
}
const resolver=async()=>[{family:4,address:"8.8.8.8"},{family:6,address:"2606:4700:4700::1111"}];

test("IPv4 public-address policy blocks RFC1918, loopback, link-local, metadata and reserved ranges",()=>{
  for(const address of ["127.0.0.1","10.10.10.10","172.16.4.2","172.31.255.255",
    "192.168.1.1","169.254.169.254","100.64.0.1","100.127.0.1","0.1.2.3",
    "192.0.2.1","192.0.0.10","198.18.1.1","198.51.100.10",
    "203.0.113.2","224.0.0.1","255.255.255.255","::1","::ffff:127.0.0.1"]){
      assert.equal(isPublicIPv4(address),false,address);
  }
  for(const address of ["1.1.1.1","8.8.8.8","9.9.9.9","208.67.222.222"]){
    assert.equal(isPublicIPv4(address),true,address);
  }
});

test("secure HTTPS transport pins public DNS address on TLS socket and never uses a proxy",async()=>{
  const h=makeRequestHarness();
  const transport=createPinnedHttpsFetch({
    allowHosts:["partner.example"],resolveHost:resolver,requestImpl:h.requestImpl,
  });
  assert.deepEqual(await transport("https://partner.example/hooks",options),{ok:true,status:200});
  assert.equal(h.calls[0].ip,"8.8.8.8");
  assert.equal(h.calls[0].requestOptions.rejectUnauthorized,true);
  assert.equal(h.calls[0].requestOptions.agent,false);
  assert.equal(h.calls[0].requestOptions.autoSelectFamily,false);
  assert.equal(h.calls[0].body,options.body);
  assert.equal(h.calls[0].destination,"https://partner.example/hooks");
});

test("DNS rebinding, private A records, IPv6-only and broken resolver deny all outbound connections",async()=>{
  for(const addresses of [
    [{family:4,address:"127.0.0.1"}],
    [{family:4,address:"8.8.8.8"},{family:4,address:"169.254.169.254"}],
    [{family:6,address:"2606:4700:4700::1111"}],
    [],
  ]){
    const h=makeRequestHarness();
    const transport=createPinnedHttpsFetch({
      allowHosts:["partner.example"],resolveHost:async()=>addresses,requestImpl:h.requestImpl,
    });
    await assert.rejects(transport("https://partner.example/",options),
      {code:"EGRESS_DENIED",retryable:false});
    assert.equal(h.calls[0]?.ip,null);
  }
});

test("transport rejects unsafe destinations, altered methods, unsigned requests and oversized responses",async()=>{
 const h=makeRequestHarness({responseBody:"x".repeat(20)});
 const transport=createPinnedHttpsFetch({allowHosts:["partner.example"],resolveHost:resolver,
   requestImpl:h.requestImpl,responseLimitBytes:10});
 await assert.rejects(transport("https://localhost/",options),{code:"INVALID_DESTINATION"});
 await assert.rejects(transport("http://partner.example/",options),{code:"INVALID_DESTINATION"});
 await assert.rejects(transport("https://partner.example/",{...options,method:"GET"}),{code:"EGRESS_DENIED"});
 await assert.rejects(transport("https://partner.example/",{...options,headers:{"content-type":"application/json"}}),{code:"EGRESS_DENIED"});
 await assert.rejects(transport("https://partner.example/",options),
   {code:"EGRESS_RESPONSE_LIMIT",retryable:false});
});

test("hardened outbound handler applies tenant egress gate before vault and DNS",async()=>{
 const h=makeRequestHarness();
 let lookups=0,policies=0,secrets=0;
 const handler=makeHardenedOutboundWebhookHandler({
   allowHosts:["partner.example"],
   authorizeEgress:async({tenantId,destination})=>{
     assert.equal(tenantId,"org-a");assert.equal(destination,"https://partner.example/");
     policies++;return false;
   },
   resolveSecret:async()=>{secrets++;return secret;},
   resolveHost:async()=>{lookups++;return resolver()},
   requestImpl:h.requestImpl,
 });
 await assert.rejects(handler({tenantId:"org-a",event:{id:"evt"},
   idempotencyKey:"org-a:flow:evt",configuration:{endpoint:"https://partner.example",secretRef:"test-ref"},
 }),{code:"EGRESS_DENIED"});
 assert.equal(policies,1);
 assert.equal(secrets,0);
 assert.equal(lookups,0);
 assert.equal(h.calls.length,0);
});

test("hardened webhook handler signs delivery and classifies HTTP redirects as permanent failures",async()=>{
 const h=makeRequestHarness({status:302});
 const fn=makeHardenedOutboundWebhookHandler({
   allowHosts:["partner.example"],authorizeEgress:async()=>true,
   resolveSecret:async()=>secret,resolveHost:resolver,requestImpl:h.requestImpl,
 });
 await assert.rejects(fn({tenantId:"org-a",event:{id:"evt"},
   idempotencyKey:"org-a:flow:evt",configuration:{endpoint:"https://partner.example",secretRef:"test-ref"},
 }),error=>error.code==="HTTP_302" && error.retryable===false);
 assert.equal(h.calls.length,1);
 assert.equal(h.calls[0].ip,"8.8.8.8");
 assert.ok(h.calls[0].requestOptions.headers["x-garciloga-signature"].startsWith("t="));
});

test("temporary DNS resolver errors remain retryable, unsafe DNS answers never retry",async()=>{
 const h=makeRequestHarness();
 const failDns=createPinnedHttpsFetch({allowHosts:["partner.example"],
   resolveHost:async()=>{throw Error("resolver unavailable");},requestImpl:h.requestImpl});
 await assert.rejects(failDns("https://partner.example/",options),
   {code:"NETWORK_FAILURE",retryable:true});
 const denyDns=createPinnedHttpsFetch({allowHosts:["partner.example"],
   resolveHost:async()=>[{family:4,address:"169.254.169.254"}],requestImpl:h.requestImpl});
 await assert.rejects(denyDns("https://partner.example/",options),
   {code:"EGRESS_DENIED",retryable:false});
});

test("permanent DNS and response-size denials survive the full webhook handler",async()=>{
  for(const scenario of [
    {name:"private-ip",records:[{family:4,address:"169.254.169.254"}],expected:"EGRESS_DENIED"},
    {name:"overlarge-response",records:[{family:4,address:"8.8.8.8"}],expected:"EGRESS_RESPONSE_LIMIT"},
  ]){
    const h=makeRequestHarness({responseBody:"x".repeat(20000)});
    const handler=makeHardenedOutboundWebhookHandler({
      allowHosts:["partner.example"],
      authorizeEgress:async()=>true,
      resolveSecret:async()=>secret,
      resolveHost:async()=>scenario.records,
      requestImpl:h.requestImpl,
    });
    await assert.rejects(handler({
      tenantId:"org-a",event:{id:"evt"},idempotencyKey:"org-a:flow:evt",
      configuration:{endpoint:"https://partner.example",secretRef:"vault-ref"},
    }),{code:scenario.expected,retryable:false},scenario.name);
  }
});

test("pinned HTTPS transport refuses credential, proxy and injected headers",async()=>{
  const h=makeRequestHarness();
  const transport=createPinnedHttpsFetch({allowHosts:["partner.example"],
    resolveHost:resolver,requestImpl:h.requestImpl});
  const bad=[
    {...headers,authorization:"Bearer secret"},
    {...headers,cookie:"session=secret"},
    {...headers,"x-forwarded-for":"127.0.0.1"},
    {...headers,"proxy-authorization":"Basic secret"},
    {...headers,"x-garciloga-event-id":"e\r\nAuthorization: secret"},
    {...headers,"idempotency-key":"e\nsecret"},
    {...headers,"content-type":"text/plain"},
    {...headers,"Content-Type":"application/json"},
    {...headers,"x-garciloga-signature":"t=1000,v1=malformed"},
    {...headers,"x-garciloga-event-id":"x".repeat(257)},
  ];
  for(const hdrs of bad){
    await assert.rejects(transport("https://partner.example/hooks",
      {...options,headers:hdrs}),{code:"EGRESS_DENIED",retryable:false});
  }
  assert.equal(h.calls.length,0);
});
