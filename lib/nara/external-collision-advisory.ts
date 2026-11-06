/**
 * Read-only cross-provider collision warnings from owner-visible observations.
 * An empty result is NEVER proof of provider coverage or dispatch permission.
 * All observations are attributed to connected ChatGPT tools, not independent
 * verification by Garciloga's backend.
 */
import { comparableText } from "./external-reconciliation.ts";

export type ExternalCollisionWarning = Readonly<{
  jobId: string;
  provider: "buffer"|"metricool";
  externalPostId: string;
  reason: "same_content"|"nearby_schedule"|"both";
  observedAt: string;
}>;

export type ExternalCollisionAudit = Readonly<{
  warnings: readonly ExternalCollisionWarning[];
  checkedInternalJobs: number;
  checkedExternalObservations: number;
  invalidRows: number;
  supersededObservations: number;
  staleObservations: number;
  observationLimitReached: boolean;
  providerCoverageComplete: false;
  authorizesPublishing: false;
  source: "chatgpt_connector_attested";
}>;

type Row=Record<string,unknown>;
const asRow=(x:unknown):Row|null=>
  x!==null && typeof x==="object" && !Array.isArray(x) ? x as Row : null;
const str=(x:unknown):string|null=>typeof x==="string"&&x.trim()!==""?x:null;
const ms=(x:unknown):number|null=>{
  const n=typeof x==="string"?Date.parse(x):NaN;
  return Number.isFinite(n)?n:null;
};
type ObservedPost={
  provider:"buffer"|"metricool";
  externalId:string;identity:string;
  text:string;due:number|null;observedAt:string;timestamp:number;
  cancelled:boolean;
};

/** Warn on identical normalized text OR posts within 30 minutes on one social account. */
export function findAttestedExternalCollisions(
  jobs:unknown, observations:unknown, maxWarnings=20,
  at?:string
):ExternalCollisionAudit{
  if(!Array.isArray(jobs)||!Array.isArray(observations)||
    jobs.length>1000||observations.length>1000||
    !Number.isInteger(maxWarnings)||maxWarnings<1||maxWarnings>100)
    throw Error("INVALID_EXTERNAL_COLLISION_INPUT");
  const referenceTime=at===undefined?null:ms(at);
  if(at!==undefined&&referenceTime===null)
    throw Error("INVALID_EXTERNAL_COLLISION_TIME");

  const latest=new Map<string,ObservedPost>();
  const warnings:ExternalCollisionWarning[]=[];
  let invalidRows=0,supersededObservations=0;
  let checkedInternalJobs=0,staleObservations=0;
  for(const raw of observations){
    const row=asRow(raw);
    const provider=row?.provider,externalId=str(row?.external_post_id);
    const identity=str(row?.account_identity),label=str(row?.remote_label);
    const observedAt=str(row?.observed_at);
    const timestamp=ms(observedAt);
    if(!row||(provider!=="buffer"&&provider!=="metricool")||!externalId||
      !identity||!label||!observedAt||timestamp===null||
      (referenceTime!==null&&timestamp>referenceTime+60_000)){
      invalidRows++;continue;
    }
    const cancelled=label.toUpperCase()==="CANCELLED";
    const key=JSON.stringify([provider,identity,externalId]);
    const previous=latest.get(key);
    if(previous){
      supersededObservations++;
      // Equal timestamps with contradictory labels are ambiguous.
      // Keep an ACTIVE status rather than treating a tie as a safe cancellation.
      if(timestamp<previous.timestamp ||
         (timestamp===previous.timestamp&&cancelled&&!previous.cancelled))
        continue;
    }
    latest.set(key,{provider,externalId,identity,
      text:str(row.reported_text)??"",due:ms(row.due_at),
      observedAt,timestamp,cancelled});
  }
  const posts=[...latest.values()].filter(p=>!p.cancelled);
  if(referenceTime!==null)
    staleObservations=posts.filter(p=>
      referenceTime-p.timestamp>15*60_000).length;

  for(const raw of jobs){
    const row=asRow(raw);
    const id=str(row?.id),identity=str(row?.account_identity);
    const status=str(row?.status),due=ms(row?.due_at);
    if(!row||!id||!identity||!status||
      !["draft","pending_approval","approved","scheduled"].includes(status)||
      due===null){
      if(!row||!status||!["cancelled","failed","published","reconcile",
          "dispatching","external_scheduled"].includes(status))invalidRows++;
      continue;
    }
    const text=str(row.preview_text)??"";
    checkedInternalJobs++;
    for(const post of posts){
      if(post.identity!==identity)continue;
      const sameText=Boolean(text&&post.text&&
        comparableText(text)===comparableText(post.text));
      const close=post.due!==null&&Math.abs(post.due-due)<=30*60_000;
      if(!sameText&&!close)continue;
      if(warnings.length>=maxWarnings)break;
      warnings.push({jobId:id,provider:post.provider,externalPostId:post.externalId,
        reason:sameText&&close?"both":sameText?"same_content":"nearby_schedule",
        observedAt:post.observedAt});
    }
  }
  return {warnings,checkedInternalJobs,checkedExternalObservations:posts.length,
    invalidRows,supersededObservations,staleObservations,
    observationLimitReached:observations.length>=100,
    providerCoverageComplete:false,authorizesPublishing:false,
    source:"chatgpt_connector_attested"};
}
