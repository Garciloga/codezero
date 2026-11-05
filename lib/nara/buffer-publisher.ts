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
  const query=\`mutation NaraSchedule {
    createPost(input:{
      text:\${gqlString(input.text)}
      channelId:\${gqlString(input.channelId)}
      schedulingType:automatic
      mode:customScheduled
      dueAt:\${gqlString(input.dueAt)}
    }) {
      ... on PostActionSuccess {
        post { id text channelId status dueAt sentAt }
      }
      ... on MutationError { message }
    }
  }\`;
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
    return {outcome:"accepted",id:post.id,status:post.status,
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
  const query=\`query NaraConfirm {
    post(input:{id:\${gqlString(postId)}}) {
      id channelId text status dueAt sentAt externalLink
    }
  }\`;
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
