import { lookup as nodeLookup } from "node:dns/promises";
import { request as httpsRequest } from "node:https";
import { choosePinnedIPv4 } from "./egress-addresses.mjs";
export { isPublicIPv4 } from "./egress-addresses.mjs";
import { IntegrationError } from "./core.mjs";
import { makeOutboundWebhookHandler, validateWebhookDestination } from "./webhooks.mjs";

/**
 * Node-only HTTPS egress with DNS resolution pinned to the actual TLS socket.
 * No proxy, redirects, custom CA, HTTP transport, private network addresses,
 * IPv6 fallback, or persistent connection pool. IPv4-only is intentional
 * fail-closed behavior until IPv6 range policy is independently audited.
 *
 * Inject resolveHost/requestImpl solely for isolated tests. The production
 * caller must use the default Node implementations and an independent
 * tenant-specific authorizeEgress policy.
 */
const deny=(code,message)=>{throw Object.assign(new IntegrationError(code,message),{retryable:false})};
export function createPinnedHttpsFetch({
  allowHosts, resolveHost=nodeLookup, requestImpl=httpsRequest,
  responseLimitBytes=16384, timeoutMs=8000,
}={}) {
  if(!Array.isArray(allowHosts)||allowHosts.length<1||
     typeof resolveHost!=="function"||typeof requestImpl!=="function"||
     !Number.isSafeInteger(responseLimitBytes)||responseLimitBytes<1||responseLimitBytes>65536||
     !Number.isSafeInteger(timeoutMs)||timeoutMs<100||timeoutMs>30000){
    deny("CONFIG_ERROR","invalid hardened egress configuration");
  }
  return async (destination,options={})=>{
    // Independently enforce destination policy at transport boundary, even if
    // authorizeEgress was bypassed or a caller supplied a mutable URL.
    const url=new URL(validateWebhookDestination(destination,allowHosts));
    if(options.method!=="POST"||options.redirect!=="error"||
       typeof options.body!=="string"||Buffer.byteLength(options.body,"utf8")>65536){
      deny("EGRESS_DENIED","outbound transport accepts signed JSON POST only");
    }
    // Only signed-delivery headers produced by our webhook handler are
    // allowed. In particular never forward Authorization, Cookie, Proxy,
    // forwarding metadata or arbitrary headers from a future caller.
    const allowed=new Set(["content-type","x-garciloga-signature",
      "x-garciloga-event-id","idempotency-key"]);
    const headers=options.headers;
    if(!headers || typeof headers!=="object" || Array.isArray(headers)){
      deny("EGRESS_DENIED","invalid outgoing headers");
    }
    const normalized=new Map();
    for(const [key,value] of Object.entries(headers)){
      const field=key.toLowerCase();
      if(!allowed.has(field) || normalized.has(field) ||
         typeof value!=="string" || value.length>512 ||
         [...value].some(char=>char.charCodeAt(0)<32 || char.charCodeAt(0)>126)){
        deny("EGRESS_DENIED","invalid outgoing headers");
      }
      normalized.set(field,value);
    }
    if(normalized.get("content-type")!=="application/json"||
       !/^t=[0-9]{1,12},v1=[a-f0-9]{64}$/.test(normalized.get("x-garciloga-signature")??"")||
       !/^[A-Za-z0-9_.:-]{1,512}$/.test(normalized.get("idempotency-key")??"")||
       (normalized.has("x-garciloga-event-id") &&
        !/^[A-Za-z0-9_.:-]{1,256}$/.test(normalized.get("x-garciloga-event-id")))){
      deny("EGRESS_DENIED","unsigned or invalid outbound delivery");
    }
    if(options.signal?.aborted)deny("EGRESS_ABORTED","request cancelled");
    const lookup=(hostname,_lookupOptions,callback)=>{
      // Node's TLS connection asks us for the IP actually used. Resolve only
      // for the originally validated hostname, and never return a private IP.
      if(hostname.toLowerCase()!==url.hostname.toLowerCase()){
        callback(new Error("DNS host mismatch"));return;
      }
      Promise.resolve().then(()=>resolveHost(hostname,{all:true,verbatim:true}))
        .then(records=>{
          // Reject malformed records, IPv6-only, and ANY private IPv4 answer
          // (including private addresses added after an earlier DNS result).
          const address=choosePinnedIPv4(records);
          // Pin the approved IP to this TLS socket; hostname remains the
          // certificate verification name and SNI hostname.
          callback(null,address,4);
        }).catch(error=>{
          // Unsafe DNS answers are permanent denials; transient DNS failures
          // remain retryable network errors. Neither leaks resolver detail.
          callback(error?.code==="EGRESS_DENIED"
            ? error : Object.assign(new Error("DNS resolution failed"),{code:"EGRESS_DNS_FAILURE"}));
        });
    };
    return new Promise((resolve,reject)=>{
      let settled=false;
      const fail=(error)=>{
        if(settled)return;
        settled=true;
        const permanent=error?.code==="EGRESS_DENIED"||error?.code==="EGRESS_RESPONSE_LIMIT";
        reject(Object.assign(new Error(permanent?"outbound request denied":"outbound network failure"),
          {code:permanent?error.code:"NETWORK_FAILURE",retryable:!permanent}));
      };
      let request;
      try{
        request=requestImpl(url,{
          method:"POST",headers:options.headers,agent:false,
          lookup,autoSelectFamily:false,rejectUnauthorized:true,
          signal:options.signal,
        },response=>{
          const status=Number(response?.statusCode??0);
          let bytes=0;
          response.on("data",chunk=>{
            bytes+=Buffer.byteLength(chunk);
            if(bytes>responseLimitBytes)request.destroy(
              Object.assign(new Error("response too large"),{code:"EGRESS_RESPONSE_LIMIT",retryable:false}));
          });
          response.on("end",()=>{
            if(settled)return;
            settled=true;
            resolve({ok:status>=200&&status<=299,status});
          });
          response.on("error",fail);
        });
        request.on("error",fail);
        request.setTimeout(timeoutMs,()=>request.destroy(new Error("request timeout")));
        request.end(options.body);
      }catch{fail()}
    });
  };
}

/** Fully composed production-safe webhook handler (outbound disabled by default
 * until tenantPolicy and server-side vault resolver are configured). */
export function makeHardenedOutboundWebhookHandler({
  allowHosts,resolveSecret,authorizeEgress,
  timeoutMs=8000,resolveHost,requestImpl,
}={}) {
  if(typeof authorizeEgress!=="function"||typeof resolveSecret!=="function"){
    deny("CONFIG_ERROR","tenant policy and vault resolver required");
  }
  const fetchImpl=createPinnedHttpsFetch({
    allowHosts,timeoutMs,
    ...(resolveHost?{resolveHost}:{}),
    ...(requestImpl?{requestImpl}:{}),
  });
  return makeOutboundWebhookHandler({
    allowHosts,resolveSecret,authorizeEgress,fetchImpl,timeoutMs,
  });
}
