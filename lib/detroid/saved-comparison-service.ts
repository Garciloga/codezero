import type {Actor,Attempt,Dependencies} from './attempt-service.ts';
import {validateScenario} from './engine.ts';
import {compareSavedAttempts,type ComparisonAttempt} from './saved-comparison.ts';
import {comparisonSnapshot} from './comparison-snapshot.ts';

export type SavedComparisonInput={
 leftId:string;rightId:string;expectedLeftRevision:number;expectedRightRevision:number;
};
export type SavedComparisonDependencies=Pick<Dependencies,'repository'|'access'|'scenario'> & {
 /** Trusted server-side policy; absence always denies. Never source from request JSON. */
 allowSavedComparison?(actor:Actor,left:Attempt,right:Attempt):Promise<boolean>;
};
const validId=(id:unknown):id is string=>typeof id==='string'&&/^[a-zA-Z0-9_-]{1,100}$/.test(id);
const validRevision=(value:unknown):value is number=>Number.isSafeInteger(value)&&(value as number)>=0;

/** Server-only candidate. Adapter must provide verified Actor, live access and RLS-backed
 * repository/scenario dependencies. This is not a public route or transactional snapshot.
 * The request supplies IDs and expected revisions only, never commands or outcomes.
 */
export function savedComparisonService(deps:SavedComparisonDependencies){
 return {
  async compare(actor:Actor,input:SavedComparisonInput){
   if(actor?.active!==true||!validId(actor.id))throw Error('FORBIDDEN');
   const actorId=actor.id;
   if(!input||!validId(input.leftId)||!validId(input.rightId)||input.leftId===input.rightId||
      !validRevision(input.expectedLeftRevision)||!validRevision(input.expectedRightRevision))throw Error('INVALID_COMPARISON');
   const requested=[input.leftId,input.rightId] as const;
   const verify=async(attempts:(Attempt|null)[])=>{
    if(attempts.some((attempt,index)=>!attempt||attempt.id!==requested[index]||
       attempt.ownerId!==actorId||attempt.organizationId!==null))throw Error('NOT_FOUND');
    const owned=attempts as Attempt[];
    // Enforce live read scope for BOTH records, never authorize by comparison partner.
    const permissions=await Promise.all(owned.map(attempt=>deps.access(actor,attempt)));
    if(permissions.some(permission=>permission?.read!==true))throw Error('NOT_FOUND');
    if(actor.active!==true||actor.id!==actorId)throw Error('FORBIDDEN');
    return owned;
   };
   const first=await verify(await Promise.all(requested.map(id=>deps.repository.read(id))));
   // Capture value fingerprints before awaiting policy/scenario resolution. DB adapters
   // may reuse mutable object references between reads.
   const firstSnapshots=first.map(comparisonSnapshot);
   if(first[0].revision!==input.expectedLeftRevision||first[1].revision!==input.expectedRightRevision)throw Error('REVISION_CONFLICT');
   if(first[0].scenarioId!==first[1].scenarioId||first[0].scenarioVersion!==first[1].scenarioVersion)throw Error('COMPARISON_VERSION_MISMATCH');
   if(!deps.allowSavedComparison||(await deps.allowSavedComparison(actor,first[0],first[1]))!==true)throw Error('COMPARISON_FORBIDDEN');
   const scenario=await deps.scenario(first[0].scenarioId,first[0].scenarioVersion);
   if(!scenario||scenario.id!==first[0].scenarioId||scenario.version!==first[0].scenarioVersion)throw Error('SCENARIO_UNAVAILABLE');
   trustedScenario(scenario);
   // Detect changes and revoked access while async policy/scenario resolution ran.
   // Production adapters must still enforce snapshot reads and RLS in the database.
   const second=await verify(await Promise.all(requested.map(id=>deps.repository.read(id))));
   if(second[0].revision!==input.expectedLeftRevision||second[1].revision!==input.expectedRightRevision||
      second.some((attempt,index)=>comparisonSnapshot(attempt)!==firstSnapshots[index]))throw Error('REVISION_CONFLICT');
   if((await deps.allowSavedComparison?.(actor,second[0],second[1]))!==true)throw Error('COMPARISON_FORBIDDEN');
   // Policy evaluation can revoke access even after the second repository read.
   // Recheck BOTH current read scopes, then actor identity and all frozen values.
   // This is still not a database transaction or protection against later revokes.
   if(actor.active!==true||actor.id!==actorId||
      second.some(attempt=>attempt.ownerId!==actorId||attempt.organizationId!==null))throw Error('FORBIDDEN');
   const finalPermissions=await Promise.all(second.map(attempt=>deps.access(actor,attempt)));
   if(finalPermissions.some(permission=>permission?.read!==true))throw Error('NOT_FOUND');
   if(actor.active!==true||actor.id!==actorId||
      second.some(attempt=>attempt.ownerId!==actorId||attempt.organizationId!==null))throw Error('FORBIDDEN');
   if(second.some((attempt,index)=>attempt.revision!==[input.expectedLeftRevision,input.expectedRightRevision][index]||
      comparisonSnapshot(attempt)!==firstSnapshots[index]))throw Error('REVISION_CONFLICT');
   const project=(attempt:Attempt):ComparisonAttempt=>({id:attempt.id,revision:attempt.revision,
    scenarioId:attempt.scenarioId,scenarioVersion:attempt.scenarioVersion,commands:attempt.commands});
   return compareSavedAttempts(scenario,project(second[0]),project(second[1]));
  },
 };
}

/** A registry entry that is not a structurally valid scenario fails closed with a
 * contract error instead of leaking a TypeError from the engine. */
function trustedScenario(scenario:unknown):void{
 try{validateScenario(scenario as Parameters<typeof validateScenario>[0]);}catch{throw Error('SCENARIO_UNAVAILABLE');}
}
