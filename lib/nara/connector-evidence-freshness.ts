/**
 * Owner-facing snapshot quality for already-attested ChatGPT connector reads.
 * Source timestamps prove data age, NOT the origin of scheduling or a remote
 * API inventory. No provider calls, secrets, publication or database writes.
 */
export type NaraConnectorEvidenceFreshness=Readonly<{
  observedAt:string;
  source:"chatgpt_connector_attested";
  providerRows:Readonly<{buffer:number;metricool:number}>;
  distinctRows:number;
  freshRows:number;
  staleRows:number;
  invalidRows:number;
  missingTextRows:number;
  observationLimitReached:boolean;
  oldestObservedAt:string|null;
  newestObservedAt:string|null;
  sampleFreshNow:boolean;
  automatedRefreshVerified:false;
  directProviderCoverageVerified:false;
  publisherHandoverAuthorized:false;
  readOnly:true;
}>;
const object=(x:unknown):Record<string,unknown>|null=>
  x!==null&&typeof x==="object"&&!Array.isArray(x)
    ?x as Record<string,unknown>:null;
const nonblank=(x:unknown):x is string=>
  typeof x==="string"&&x.trim().length>0;

/**
 * The RPC already deduplicates per provider/account/external post ID.
 * Defensive duplicate detection avoids accidentally treating raw ungrouped
 * observations as one complete provider snapshot.
 */
export function summarizeNaraConnectorEvidenceFreshness(
  observations:unknown,at:string
):NaraConnectorEvidenceFreshness{
  const now=Date.parse(at);
  if(!Number.isFinite(now)||!Array.isArray(observations)||
     observations.length>100)
    throw Error("NARA_CONNECTOR_FRESHNESS_INVALID_INPUT");
  let buffer=0,metricool=0,freshRows=0,staleRows=0,invalidRows=0;
  let missingTextRows=0;
  let oldest=Number.POSITIVE_INFINITY,newest=Number.NEGATIVE_INFINITY;
  const seen=new Set<string>();
  for(const raw of observations){
    const p=object(raw);
    const provider=p?.provider;
    const channel=p?.channel;
    const account=p?.account_identity;
    const post=p?.external_post_id;
    const observed=typeof p?.observed_at==="string"
      ?Date.parse(p.observed_at):NaN;
    const provenance=p?.provenance;
    const key=JSON.stringify([provider,account,post]);
    if(!p||(provider!=="buffer"&&provider!=="metricool")||
       !nonblank(channel)||!nonblank(account)||
       !account.startsWith(channel+":")||!nonblank(post)||
       provenance!=="chatgpt_connector_attested"||
       !Number.isFinite(observed)||observed>now||
       observed<now-14*86400_000||seen.has(key)){
      invalidRows++;continue;
    }
    seen.add(key);
    if(provider==="buffer")buffer++;else metricool++;
    if(!nonblank(p.reported_text))missingTextRows++;
    if(now-observed<=15*60_000)freshRows++;else staleRows++;
    oldest=Math.min(oldest,observed);
    newest=Math.max(newest,observed);
  }
  const observedAt=new Date(now).toISOString();
  return {
    observedAt,source:"chatgpt_connector_attested",
    providerRows:{buffer,metricool},
    distinctRows:seen.size,freshRows,staleRows,invalidRows,
    missingTextRows,
    observationLimitReached:observations.length>=100,
    oldestObservedAt:Number.isFinite(oldest)?new Date(oldest).toISOString():null,
    newestObservedAt:Number.isFinite(newest)?new Date(newest).toISOString():null,
    sampleFreshNow:seen.size>0&&buffer>0&&metricool>0&&
      freshRows===seen.size&&staleRows===0&&invalidRows===0&&
      missingTextRows===0&&observations.length<100,
    automatedRefreshVerified:false,
    directProviderCoverageVerified:false,
    publisherHandoverAuthorized:false,readOnly:true
  };
}
