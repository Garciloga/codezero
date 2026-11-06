/**
 * Safe, read-only comparison of Buffer's paginated channel inventory with
 * owner-visible internal Nara jobs. No provider or database writes.
 *
 * WARNING: No collision is not authority to publish. Metricool and other
 * providers, automation state and provider receipts are outside this scope.
 */
import type {BufferInventory,BufferInventoryStatus} from "./buffer-full-inventory.ts";
import {comparableText} from "./external-reconciliation.ts";

export type BufferQueueWarning=Readonly<{
  jobId:string;
  bufferPostId:string;
  bufferStatus:BufferInventoryStatus;
  reason:"same_content"|"nearby_schedule"|"both";
}>;
export type BufferQueueCrosscheck=Readonly<{
  accountIdentity:string;
  channelId:string;
  checkedJobs:number;
  checkedBufferPosts:number;
  warnings:readonly BufferQueueWarning[];
  warningsTruncated:boolean;
  invalidJobs:number;
  undatedBufferPosts:number;
  internalLimitReached:boolean;
  inventoryCompleteAndFresh:boolean;
  zeroCollisionVerified:false;
  crossProviderCoverageComplete:false;
  authorizesPublishing:false;
  source:"buffer_server_readonly";
}>;

type Row=Record<string,unknown>;
const object=(v:unknown):Row|null=>
  v!==null&&typeof v==="object"&&!Array.isArray(v)?v as Row:null;
const string=(v:unknown):string|null=>
  typeof v==="string"&&v.trim()?v:null;
const time=(v:unknown):number|null=>{
  const parsed=typeof v==="string"?Date.parse(v):NaN;
  return Number.isFinite(parsed)?parsed:null;
};
const activeStates=new Set(["draft","pending_approval","approved","scheduled"]);
const relevantStatuses=new Set<BufferInventoryStatus>([
  "draft","needs_approval","scheduled","sending","sent","error"
]);

/**
 * One canonical LinkedIn account, compared with a bounded owner-only queue.
 * The Nara list RPC returns at most 100 recent jobs; if the ceiling is reached
 * this remains an INCOMPLETE diagnostic even if Buffer pagination is complete.
 */
export function crosscheckBufferWithNaraQueue(
  inventory:BufferInventory, jobs:unknown, accountIdentity:string,
  observedAt:string, maxWarnings=30
):BufferQueueCrosscheck{
  const now=time(observedAt),snapshot=time(inventory.observedAt);
  if(!Array.isArray(jobs)||jobs.length>100||
    !accountIdentity.startsWith("linkedin:")||
    !/^[a-z0-9:_-]{3,120}$/.test(accountIdentity)||
    now===null||!Number.isInteger(maxWarnings)||maxWarnings<1||maxWarnings>100)
    throw Error("INVALID_BUFFER_QUEUE_CONTEXT");

  const inventoryCompleteAndFresh=inventory.complete===true&&snapshot!==null&&
    snapshot<=now&&now-snapshot<=15*60_000;
  const warnings:BufferQueueWarning[]=[];
  const seen=new Set<string>();
  let invalidJobs=0,checkedJobs=0,undatedBufferPosts=0,checkedBufferPosts=0;
  let warningsTruncated=false;

  // Keep suspicious dates visible: a queued or sent Buffer post with no
  // timestamp cannot establish a free slot even with complete pagination.
  for(const post of inventory.posts){
    if(post.channelId!==inventory.channelId||!post.id.trim()||seen.has(post.id)||
      !relevantStatuses.has(post.status))
      throw Error("BUFFER_QUEUE_UNTRUSTED_INVENTORY");
    seen.add(post.id);
    if(post.status!=="draft"&&post.status!=="needs_approval"&&
       time(post.status==="sent"?(post.sentAt??post.dueAt):post.dueAt)===null)
      undatedBufferPosts++;
    checkedBufferPosts++;
  }

  for(const raw of jobs){
    const row=object(raw);
    const state=string(row?.status);
    if(state!==null&&!activeStates.has(state))continue;
    const id=string(row?.id);
    const channel=string(row?.channel),identity=string(row?.account_identity);
    const due=time(row?.due_at),text=string(row?.preview_text);
    if(!id||!state||!channel||!identity||due===null||!text){
      invalidJobs++;continue;
    }
    if(channel!=="linkedin"||identity!==accountIdentity)continue;
    checkedJobs++;
    const normal=comparableText(text);
    for(const remote of inventory.posts){
      const sameContent=normal===comparableText(remote.text);
      const remoteDue=time(remote.dueAt);
      const nearby=remoteDue!==null&&
        (remote.status==="scheduled"||remote.status==="sending")&&
        Math.abs(remoteDue-due)<=30*60_000;
      if(!sameContent&&!nearby)continue;
      if(warnings.length>=maxWarnings){warningsTruncated=true;continue;}
      warnings.push({jobId:id,bufferPostId:remote.id,
        bufferStatus:remote.status,
        reason:sameContent&&nearby?"both":sameContent?"same_content":"nearby_schedule"});
    }
  }
  return {
    accountIdentity,channelId:inventory.channelId,checkedJobs,checkedBufferPosts,
    warnings,warningsTruncated,invalidJobs,undatedBufferPosts,
    internalLimitReached:jobs.length>=100,
    inventoryCompleteAndFresh,
    zeroCollisionVerified:false,crossProviderCoverageComplete:false,
    authorizesPublishing:false,source:"buffer_server_readonly"
  };
}
