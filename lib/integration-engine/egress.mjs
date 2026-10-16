import { lookup as nodeLookup } from "node:dns/promises";
import { request as httpsRequest } from "node:https";
import { isIP } from "node:net";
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
const octets=address=>{
  if(typeof address!=="string" || isIP(address)!==4) return null;
  const parts=address.split(".").map(Number);
  if(parts.length!==4 || parts.some(n=>!Number.isInteger(n)||n<0||n>255))return null;
  return parts;
};
export function isPublicIPv4(address) {
  const x=octets(address);
  if(!x)return false;
  const [a,b,c]=x;
  return !(
    a===0||a===10||a===127||a>=224||
    a===100&&b>=64&&b<=127||
    a===169&&b===254||
    a===172&&b>=16&&b<=31||
    a===192&&(b===0||b===168||b===88&&c===99)||
    a===198&&(b===18||b===19||b===51&&c===100)||
    a===203&&b===0&&c===113
  );
}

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
    const headerKeys=Object.keys(options.headers??{}).map(k=>k.toLowerCase());
    if(headerKeys.includes("host")||headerKeys.includes("authorization")||
       headerKeys.includes("proxy-authorization")||
       !headerKeys.includes("x-garciloga-signature")||
       !headerKeys.includes("idempotency-key")||
       !headerKeys.includes("content-type")){
      deny("EGRESS_DENIED","invalid outgoing headers");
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
          if(!Array.isArray(records)||records.length<1||records.length>32){
            throw new Error("invalid DNS response");
          }
          const ipv4=records.filter(r=>r?.family===4);
          if(!ipv4.length||ipv4.some(r=>!isPublicIPv4(r.address))){
            throw new Error("DNS response includes private or unsupported IPv4");
          }
          // Pin the approved address for the request socket. SNI/certificate
          // verification still uses the original URL hostname.
          callback(null,ipv4[0].address,4);
        }).catch(()=>callback(new Error("DNS validation failed")));
    };
    return new Promise((resolve,reject)=>{
      let settled=false;
      const fail=(error)=>{
        if(settled)return;
        settled=true;
        reject(Object.assign(new Error("outbound network failure"),
          {code:"NETWORK_FAILURE",retryable:true}));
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
            if(bytes>responseLimitBytes)request.destroy(new Error("response too large"));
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
