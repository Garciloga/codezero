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

/** Warn on same canonical text OR posts within 30 minutes on one social account. */
export function findAttestedExternalCollisions(
  jobs:unknown, observations:unknown, maxWarnings=20
):ExternalCollisionAudit{
  if(!Array.isArray(jobs)||!Array.isArray(observations)||
    jobs.length>1000||observations.length>1000||
    !Number.isInteger(maxWarnings)||maxWarnings<1||maxWarnings>100)
    throw Error("INVALID_EXTERNAL_COLLISION_INPUT");
  const warnings:ExternalCollisionWarning[]=[];
  let invalidRows=0,checkedInternalJobs=0,checkedExternalObservations=0;
  const posts:Array<{
    provider:"buffer"|"metricool";externalId:string;identity:string;
    text:string;due:number|null;observedAt:string;
  }>=[];
  for(const raw of observations){
    const row=asRow(raw);
    const provider=row?.provider,externalId=str(row?.external_post_id);
    const identity=str(row?.account_identity),label=str(row?.remote_label);
    const observedAt=str(row?.observed_at);
    if(!row||(provider!=="buffer"&&provider!=="metricool")||!externalId||
      !identity||!label||!observedAt||ms(observedAt)===null){
      invalidRows++;continue;
    }
    if(label.toUpperCase()==="CANCELLED")continue;
    posts.push({provider,externalId,identity,
      text:str(row.reported_text)??"",due:ms(row.due_at),observedAt});
    checkedExternalObservations++;
  }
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
  return {warnings,checkedInternalJobs,checkedExternalObservations,
    invalidRows,providerCoverageComplete:false,authorizesPublishing:false,
    source:"chatgpt_connector_attested"};
}
