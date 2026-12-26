/**
 * Buffer's GraphQL createPost uses customScheduled + automatic.
 *
 * IMPORTANT: Buffer's API does not document an idempotency key for this
 * mutation. Therefore this module NEVER retries a mutation after it is
 * attempted. A durable single-use outbox fence must be committed in SQL
 * before invoking this function.
 *
 * This file never runs by itself; only the separately disabled cron worker
 * may invoke it after checking handover and external coverage.
 */
import { validateBufferReadConfig } from "./buffer-readonly.ts";
import { comparableText } from "./external-reconciliation.ts";

export type BufferScheduleInput = Readonly<{
  organizationId:string;
  channelId:string;
  apiKey:string;
  text:string;
  dueAt:string;
}>;
export type BufferScheduleResult =
  | Readonly<{outcome:"accepted";id:string;status:"scheduled"|"sent";dueAt:string;sentAt:string|null}>
  | Readonly<{outcome:"uncertain";reason:string}>;

export type BufferDeliveryStatus = Readonly<{
  id:string;
  status:"scheduled"|"sent"|"sending"|"error"|"unknown";
  dueAt:string|null;
  sentAt:string|null;
  externalLink:string|null;
  text:string;
  channelId:string;
}>;
const record=(v:unknown):Record<string,unknown>|null=>
  v!==null&&typeof v==="object"&&!Array.isArray(v)?v as Record<string,unknown>:null;
const validIso=(v:unknown)=>typeof v==="string"&&Number.isFinite(Date.parse(v));
const bufferId=/^[A-Za-z0-9:_-]{1,200}$/;
const gqlString=(x:string)=>JSON.stringify(x);
const maxResponseBytes=250_000;
function validInput(x:BufferScheduleInput,now:string){
  validateBufferReadConfig(x);
  const time=Date.parse(x.dueAt),at=Date.parse(now);
  if(!Number.isFinite(at)||!Number.isFinite(time)||
     time < at+10*60_000 || time>at+2*24*60*60_000 ||
     x.text.length<1||x.text.trim()!==x.text||x.text.length>3000||
     /[\u0000-\u0008\u000b\u000c\u000e-\u001f]/u.test(x.text))
    throw Error("BUFFER_SCHEDULE_INVALID");
}
async function jsonResponse(response:Response):Promise<unknown>{
  if(!response.ok)throw Error("BUFFER_HTTP_UNCERTAIN");
  const size=Number(response.headers.get("content-length")||"0");
  if(Number.isFinite(size)&&size>maxResponseBytes)throw Error("BUFFER_REPLY_TOO_LARGE");
  const body=await response.text();
  if(body.length>maxResponseBytes)throw Error("BUFFER_REPLY_TOO_LARGE");
  try{return JSON.parse(body) as unknown;}
  catch{throw Error("BUFFER_REPLY_INVALID");}
}
const headers=(apiKey:string)=>({
  "Authorization":"Bearer "+apiKey,"Content-Type":"application/json",
  "Accept":"application/json"
});
/**
 * Exactly ONE HTTP attempt; throws are mapped to "uncertain" so the caller
 * persists a reconciliation requirement, never a retry.
 */
export async function scheduleBufferOnce(
  input:BufferScheduleInput,
  now=new Date().toISOString(),
  fetcher:typeof fetch=fetch
):Promise<BufferScheduleResult>{
  validInput(input,now);
  const query=`mutation NaraSchedule {
    createPost(input:{
      text:${gqlString(input.text)}
      channelId:${gqlString(input.channelId)}
      schedulingType:automatic
      mode:customScheduled
      dueAt:${gqlString(input.dueAt)}
    }) {
      ... on PostActionSuccess {
        post { id text channelId status dueAt sentAt }
      }
      ... on MutationError { message }
    }
  }`;
  try{
    const response=await fetcher("https://api.buffer.com",{
      method:"POST",headers:headers(input.apiKey),
      body:JSON.stringify({query}),cache:"no-store",
      signal:AbortSignal.timeout(8000)
    });
    const raw=record(await jsonResponse(response));
    const root=record(raw?.data),result=record(root?.createPost);
    if(!raw||Array.isArray(raw.errors)&&raw.errors.length>0||!result)
      return {outcome:"uncertain",reason:"graphql_response_unverified"};
    const post=record(result.post);
    // A typed MutationError is not evidence that absolutely no post exists.
    if(!post)return {outcome:"uncertain",reason:"provider_response_not_confirmed"};
    const accepted=post.status==="scheduled"||post.status==="sent";
    if(typeof post.id!=="string"||!bufferId.test(post.id)||
       post.channelId!==input.channelId||post.text!==input.text||
       !validIso(post.dueAt)||Date.parse(post.dueAt as string)!==Date.parse(input.dueAt)||
       !accepted)
      return {outcome:"uncertain",reason:"provider_result_mismatch"};
    const sentAt=validIso(post.sentAt)?post.sentAt as string:null;
    if(post.status==="sent"&&!sentAt)
      return {outcome:"uncertain",reason:"missing_sent_confirmation"};
    return {outcome:"accepted",id:post.id,
      status:post.status==="sent"?"sent":"scheduled",
      dueAt:post.dueAt as string,sentAt};
  }catch{
    return {outcome:"uncertain",reason:"network_or_response_uncertain"};
  }
}

/** Read ONLY a known Buffer post ID for subsequent sent confirmation. */
export async function getBufferDelivery(
  input:Pick<BufferScheduleInput,"organizationId"|"channelId"|"apiKey">,
  postId:string,fetcher:typeof fetch=fetch
):Promise<BufferDeliveryStatus>{
  validateBufferReadConfig(input);
  if(!bufferId.test(postId))throw Error("BUFFER_POST_ID_INVALID");
  // Buffer's official "post(input: {id: ...})" returns an owned post.
  const query=`query NaraConfirm {
    post(input:{id:${gqlString(postId)}}) {
      id channelId text status dueAt sentAt externalLink
    }
  }`;
  const response=await fetcher("https://api.buffer.com",{
    method:"POST",headers:headers(input.apiKey),
    body:JSON.stringify({query}),cache:"no-store",
    signal:AbortSignal.timeout(8000)
  });
  const raw=record(await jsonResponse(response));
  if(!raw||Array.isArray(raw.errors)&&raw.errors.length>0)
    throw Error("BUFFER_DELIVERY_QUERY_UNCERTAIN");
  const post=record(record(raw.data)?.post);
  if(!post||post.id!==postId||post.channelId!==input.channelId||
     typeof post.text!=="string"||post.text.length===0)
    throw Error("BUFFER_DELIVERY_MISMATCH");
  const status=["scheduled","sent","sending","error"].includes(String(post.status))
    ? post.status as BufferDeliveryStatus["status"] : "unknown";
  const sentAt=validIso(post.sentAt)?post.sentAt as string:null;
  return {id:postId,status,dueAt:validIso(post.dueAt)?post.dueAt as string:null,
    sentAt,externalLink:typeof post.externalLink==="string"&&
      /^https:\/\/(www\.)?linkedin\.com\//.test(post.externalLink)
        ? post.externalLink:null,
    channelId:input.channelId,text:post.text};
}


/**
 * Bounded preflight scan of all Buffer lifecycle states, including drafts
 * and jobs currently sending. This still does NOT cover Metricool.
 * Returns only a Boolean; the caller freezes the claimed job on uncertainty.
 */
export async function preflightBufferDuplicate(
  input:BufferScheduleInput,
  fetcher:typeof fetch=fetch
):Promise<{complete:boolean;possibleDuplicate:boolean;scanned:number}>{
  validateBufferReadConfig(input);
  if(typeof input.text!=="string"||!input.text.trim())throw Error("BUFFER_PREFLIGHT_INVALID");
  const needle=comparableText(input.text);
  const candidateDue=Date.parse(input.dueAt);
  if(!Number.isFinite(candidateDue))
    throw Error("BUFFER_PREFLIGHT_INVALID_DUE_AT");
  let cursor:string|null=null, scanned=0, found=false;
  const seen=new Set<string>(),seenCursors=new Set<string>();
  for(let page=0;page<4;page++){
    const query=`query NaraBeforeCreate {
      posts(first:50,after:${cursor===null?"null":gqlString(cursor)},
        input:{organizationId:${gqlString(input.organizationId)},
          filter:{channelIds:[${gqlString(input.channelId)}],
            status:[draft,needs_approval,scheduled,sending,sent,error]}}) {
        edges { node {id text channelId status dueAt} }
        pageInfo {hasNextPage endCursor}
      }
    }`;
    const response=await fetcher("https://api.buffer.com",{
      method:"POST",headers:headers(input.apiKey),
      body:JSON.stringify({query}),cache:"no-store",
      signal:AbortSignal.timeout(8000)
    });
    const raw=record(await jsonResponse(response));
    if(!raw||Array.isArray(raw.errors)&&raw.errors.length>0)throw Error("BUFFER_PREFLIGHT_FAILED");
    const collection=record(record(raw.data)?.posts);
    const info=record(collection?.pageInfo);
    if(!collection||!Array.isArray(collection.edges)||
       collection.edges.length>50||!info||
       typeof info.hasNextPage!=="boolean")throw Error("BUFFER_PREFLIGHT_INVALID");
    for(const edge of collection.edges){
      const node=record(record(edge)?.node);
      if(!node||typeof node.id!=="string"||!node.id||
         seen.has(node.id)||node.channelId!==input.channelId||
         typeof node.text!=="string"||
         !["draft","needs_approval","scheduled","sending","sent","error"].includes(String(node.status)))
        throw Error("BUFFER_PREFLIGHT_UNTRUSTED");
      seen.add(node.id);scanned++;
      const state=String(node.status);
      const remoteDue=typeof node.dueAt==="string"
        ?Date.parse(node.dueAt):NaN;
      // An active Buffer post must have a verifiable scheduled instant.
      // If it is missing, freeze the outbox instead of accepting a clear slot.
      if((node.dueAt!=null&&!Number.isFinite(remoteDue))||
         ((state==="scheduled"||state==="sending")&&
           !Number.isFinite(remoteDue)))
        throw Error("BUFFER_PREFLIGHT_UNTRUSTED_DUE_AT");
      const nearSlot=Number.isFinite(remoteDue)&&
        (state==="scheduled"||state==="sending"||state==="sent")&&
        Math.abs(remoteDue-candidateDue)<=30*60_000;
      if(comparableText(node.text)===needle||nearSlot)found=true;
    }
    if(!info.hasNextPage)return {complete:true,possibleDuplicate:found,scanned};
    if(typeof info.endCursor!=="string"||
       !/^[a-zA-Z0-9+/_=-]{1,1024}$/.test(info.endCursor)||
       seenCursors.has(info.endCursor))throw Error("BUFFER_PREFLIGHT_UNSAFE_CURSOR");
    seenCursors.add(info.endCursor);cursor=info.endCursor;
  }
  return {complete:false,possibleDuplicate:found,scanned};
}
