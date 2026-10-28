import type {Actor,Attempt,Dependencies} from './attempt-service.ts';
import {validateScenario} from './engine.ts';
import {comparisonSnapshot} from './comparison-snapshot.ts';
import {presentExploration,type ExplorationPresentation} from './exploration-presentation.ts';
import type {ExplorationInput} from './retrospective.ts';

export type SavedExplorationRequest={
 attemptId:string;expectedRevision:number;exploration:ExplorationInput;
};
export type SavedExplorationPresentation=ExplorationPresentation & {id:string;revision:number};
export type SavedExplorationDependencies=Pick<Dependencies,'repository'|'access'|'scenario'|'allowExploration'>;
const validId=(value:unknown):value is string=>typeof value==='string'&&/^[A-Za-z0-9_-]{1,100}$/.test(value);
const validRevision=(value:unknown):value is number=>Number.isSafeInteger(value)&&(value as number)>=0;

/** Private, personal-only read boundary for explored paths (which contain the
 * learner's free-text reasoning). Require owner, live read AND decide scope,
 * explicit server policy and unchanged revision. Never send stored commands or
 * Scenario from request JSON. These reads do NOT replace a DB transaction/RLS.
 */
export function explorationPresentationService(deps:SavedExplorationDependencies){
 return {
  async explore(actor:Actor,input:SavedExplorationRequest):Promise<SavedExplorationPresentation>{
   if(!actor||actor.active!==true||!validId(actor.id))throw Error('FORBIDDEN');
   if(!input||!validId(input.attemptId)||!validRevision(input.expectedRevision)||
      !input.exploration||typeof input.exploration!=='object'||
      !Number.isSafeInteger(input.exploration.forkSequence)||
      input.exploration.forkSequence<1||
      !Array.isArray(input.exploration.commands)||input.exploration.commands.length>1024)
     throw Error('INVALID_EXPLORATION_REQUEST');
   const actorId=actor.id;
   const verify=async(attempt:Attempt|null)=>{
    if(!attempt||attempt.id!==input.attemptId||attempt.ownerId!==actorId||attempt.organizationId!==null)
     throw Error('NOT_FOUND');
    const rights=await deps.access(actor,attempt);
    if(rights?.read!==true||rights.decide!==true)throw Error('NOT_FOUND');
    return attempt;
   };
   const first=await verify(await deps.repository.read(input.attemptId));
   const fingerprint=comparisonSnapshot(first);
   if(first.revision!==input.expectedRevision)throw Error('REVISION_CONFLICT');
   if(!deps.allowExploration||(await deps.allowExploration(actor,first))!==true)
    throw Error('EXPLORATION_FORBIDDEN');
   const scenario=await deps.scenario(first.scenarioId,first.scenarioVersion);
   if(!scenario||scenario.id!==first.scenarioId||scenario.version!==first.scenarioVersion)
    throw Error('SCENARIO_UNAVAILABLE');
   trustedScenario(scenario);
   const second=await verify(await deps.repository.read(input.attemptId));
   if(second.revision!==input.expectedRevision||comparisonSnapshot(second)!==fingerprint)
    throw Error('REVISION_CONFLICT');
   if((await deps.allowExploration(actor,second))!==true)throw Error('EXPLORATION_FORBIDDEN');
   // Async checks may revoke rights or mutate a reused object.
   if(actor.active!==true||actor.id!==actorId)throw Error('FORBIDDEN');
   const finalRights=await deps.access(actor,second);
   if(finalRights?.read!==true||finalRights.decide!==true)throw Error('NOT_FOUND');
   if(actor.active!==true||actor.id!==actorId||second.ownerId!==actorId||second.organizationId!==null)
    throw Error('FORBIDDEN');
   if(second.revision!==input.expectedRevision||comparisonSnapshot(second)!==fingerprint)
    throw Error('REVISION_CONFLICT');
   return {id:second.id,revision:second.revision,
    ...presentExploration(scenario,second.commands,input.exploration,true)};
  },
 };
}

/** A registry entry that is not a structurally valid scenario fails closed with a
 * contract error instead of leaking a TypeError from the engine. */
function trustedScenario(scenario:unknown):void{
 try{validateScenario(scenario as Parameters<typeof validateScenario>[0]);}catch{throw Error('SCENARIO_UNAVAILABLE');}
}
