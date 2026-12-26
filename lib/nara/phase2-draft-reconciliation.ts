/**
 * Nara Copilot · Phase 2.
 *
 * Cross-provider, read-only reconciliation of Nara's internal editorial queue
 * with observations collected by authenticated ChatGPT Buffer/Metricool tools.
 * These observations are ATTESTED and incomplete by design: a clean comparison
 * is NEVER a permission to schedule or publish and is NOT a handover certificate.
 */
import {comparableText} from "./external-reconciliation.ts";
import {mexicoWeekStart} from "./weekly-calendar.ts";

type RecordValue=Record<string,unknown>;
const row=(x:unknown):RecordValue|null=>
  x!==null&&typeof x==="object"&&!Array.isArray(x)?x as RecordValue:null;
const str=(x:unknown):string|null=>
  typeof x==="string"&&x.trim()!==""?x:null;
const date=(x:unknown):number|null=>{
  const n=typeof x==="string"?Date.parse(x):NaN;
  return Number.isFinite(n)?n:null;
};
const activeInternal=new Set(["draft","pending_approval","approved","scheduled"]);
const acceptedRemote=new Set([
  "PENDING","SCHEDULED","SENDING","SENT","PUBLISHED",
  "DRAFT","NEEDS_APPROVAL","ERROR","FAILED","CANCELLED"
]);
const scheduledRemote=new Set(["PENDING","SCHEDULED","SENDING"]);
type RemotePost={
  provider:"buffer"|"metricool";
  accountIdentity:string;
  postId:string;
  status:string;
  content:string|null;
  due:number|null;
  observed:number;
  observedAt:string;
};
export type DraftReconciliationResult=Readonly<{
  observedAt:string;
  checkedJobs:number;
  checkedExternalPosts:number;
  ignoredSupersededRows:number;
  invalidRows:number;
  observationLimitReached:boolean;
  drafts:readonly Readonly<{
    jobId:string;
    channel:string;
    dueAt:string;
    externalPostsOnAccount:number;
    externallyScheduledSameWeek:number;
    staleObservations:number;
    missingRemoteText:number;
    status:"potential_collision"|"no_match_observed"|"unverified";
    possibleCollisions:readonly Readonly<{
      provider:"buffer"|"metricool";
      externalPostId:string;
      reason:"same_content"|"nearby_schedule"|"both";
      remoteStatus:string;
    }>[];
  }>[];
  providerCoverageComplete:false;
  publishingAuthorized:false;
  schedulingAuthorized:false;
  handoverCertified:false;
  source:"chatgpt_connector_attested";
}>;

/** Compare account identities across providers; do not equate different
 * Facebook, LinkedIn, TikTok, or Instagram accounts by their display name. */
export function reconcileNaraDraftsWithExternal(
  internalJobs:unknown, observations:unknown, observedAt:string
):DraftReconciliationResult{
  const now=date(observedAt);
  if(now===null||!Array.isArray(internalJobs)||!Array.isArray(observations)||
     internalJobs.length>100||observations.length>100)
    throw Error("NARA_PHASE2_INVALID_INPUT");
  let invalidRows=0,ignoredSupersededRows=0,checkedJobs=0;
  const remote=new Map<string,RemotePost>();
  for(const raw of observations){
    const p=row(raw);
    const provider=p?.provider;
    const accountIdentity=str(p?.account_identity);
    const postId=str(p?.external_post_id);
    const status=str(p?.remote_label)?.toUpperCase();
    const observed=date(p?.observed_at);
    const due=p?.due_at==null?null:date(p.due_at);
    if(!p||(provider!=="buffer"&&provider!=="metricool")||
       !accountIdentity||!/^[a-z0-9:_-]{3,120}$/.test(accountIdentity)||
       !postId||!status||!acceptedRemote.has(status)||
       observed===null||observed>now+60_000||
       (p.due_at!=null&&due===null)){
      invalidRows++;continue;
    }
    const key=JSON.stringify([provider,accountIdentity,postId]);
    const current=remote.get(key);
    if(current){
      ignoredSupersededRows++;
      // An older or equal-timestamp cancellation cannot suppress active evidence.
      if(observed<current.observed||
         (observed===current.observed&&status==="CANCELLED"&&
          current.status!=="CANCELLED"))continue;
    }
    remote.set(key,{provider,accountIdentity,postId,status,
      content:str(p.reported_text),due,observed,
      observedAt:String(p.observed_at)});
  }
  const posts=[...remote.values()];
  const drafts:DraftReconciliationResult["drafts"][number][]=[];
  for(const raw of internalJobs){
    const j=row(raw);
    const state=str(j?.status);
    if(state&&!activeInternal.has(state))continue;
    const jobId=str(j?.id),channel=str(j?.channel);
    const identity=str(j?.account_identity);
    const due=date(j?.due_at),text=str(j?.preview_text);
    if(!j||!state||!jobId||!channel||!identity||due===null||
       !identity.startsWith(channel+":")){
      invalidRows++;continue;
    }
    checkedJobs++;
    const relevant=posts.filter(p=>p.accountIdentity===identity);
    const week=mexicoWeekStart(new Date(due));
    const normalized=text?comparableText(text):null;
    const warnings:DraftReconciliationResult["drafts"][number]["possibleCollisions"][number][]=[];
    let stale=0,missing=0,sameWeek=0;
    for(const p of relevant){
      if(now-p.observed>15*60_000)stale++;
      if(!p.content)missing++;
      if(scheduledRemote.has(p.status)&&p.due!==null&&
         mexicoWeekStart(new Date(p.due))===week)sameWeek++;
      if(p.status==="CANCELLED")continue;
      const same=normalized!==null&&p.content!==null&&
        normalized===comparableText(p.content);
      const nearby=p.due!==null&&scheduledRemote.has(p.status)&&
        Math.abs(p.due-due)<=30*60_000;
      if(same||nearby)warnings.push({
        provider:p.provider,externalPostId:p.postId,
        remoteStatus:p.status,
        reason:same&&nearby?"both":same?"same_content":"nearby_schedule"
      });
    }
    const unverifiable=!text||relevant.length===0||
      stale>0||missing>0||invalidRows>0||observations.length>=100;
    drafts.push({jobId,channel,dueAt:new Date(due).toISOString(),
      externalPostsOnAccount:relevant.length,
      externallyScheduledSameWeek:sameWeek,staleObservations:stale,
      missingRemoteText:missing,
      status:warnings.length?"potential_collision":
        unverifiable?"unverified":"no_match_observed",
      possibleCollisions:warnings});
  }
  return {observedAt,checkedJobs,
    checkedExternalPosts:posts.length,ignoredSupersededRows,invalidRows,
    observationLimitReached:observations.length>=100,drafts,
    providerCoverageComplete:false,publishingAuthorized:false,
    schedulingAuthorized:false,handoverCertified:false,
    source:"chatgpt_connector_attested"};
}
