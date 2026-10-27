import type {Actor,Attempt} from './attempt-service.ts';
import type {Scenario} from './engine.ts';
import type {compareSavedAttempts} from './saved-comparison.ts';

export type ComparisonSelection={left:{id:string;revision:number};right:{id:string;revision:number}};
export function decodeComparisonSelection(value:unknown):ComparisonSelection|null{
 const object=(v:unknown):v is Record<string,unknown>=>!!v&&typeof v==='object'&&!Array.isArray(v);
 const exact=(v:Record<string,unknown>,keys:string[])=>Object.keys(v).length===keys.length&&keys.every(key=>Object.hasOwn(v,key));
 const side=(v:unknown)=>object(v)&&exact(v,['id','revision'])&&typeof v.id==='string'&&/^[a-zA-Z0-9_-]{1,100}$/.test(v.id)&&Number.isSafeInteger(v.revision)&&Number(v.revision)>=0;
 return object(value)&&exact(value,['left','right'])&&side(value.left)&&side(value.right)
  &&(value.left as {id:string}).id!==(value.right as {id:string}).id?value as ComparisonSelection:null;
}
export type ComparisonDependencies={
 /** Must authorize the concrete session and read both rows in one transaction. */
 readPair(actor:Actor,left:string,right:string):Promise<Attempt[]>;
 scenario(id:string,version:number):Promise<Scenario|null>;
 /** Supply only after F1 validates the pure comparator. No default evaluator. */
 compare:typeof compareSavedAttempts;
 allowed(actor:Actor,left:Attempt,right:Attempt):Promise<boolean>;
};
/** Server orchestration; authorization is repeated by the session-bound reader. */
export async function privateComparison(deps:ComparisonDependencies,actor:Actor,input:ComparisonSelection){
 if(!actor?.active||!actor.id)throw Error('FORBIDDEN');
 if(!decodeComparisonSelection(input))throw Error('INVALID_COMPARISON');
 const rows=await deps.readPair(actor,input.left.id,input.right.id);
 const left=rows.find(row=>row.id===input.left.id),right=rows.find(row=>row.id===input.right.id);
 if(rows.length!==2||!left||!right||[left,right].some(row=>row.ownerId!==actor.id||row.organizationId!==null))throw Error('NOT_FOUND');
 if(left.revision!==input.left.revision||right.revision!==input.right.revision)throw Error('REVISION_CONFLICT');
 if(left.scenarioId!==right.scenarioId||left.scenarioVersion!==right.scenarioVersion)throw Error('COMPARISON_VERSION_MISMATCH');
 if(!await deps.allowed(actor,left,right))throw Error('FORBIDDEN');
 const scenario=await deps.scenario(left.scenarioId,left.scenarioVersion);
 if(!scenario||scenario.id!==left.scenarioId||scenario.version!==left.scenarioVersion)throw Error('SCENARIO_UNAVAILABLE');
 // The sole F1 comparator replays history and enforces terminal state.
 return deps.compare(scenario,left,right);
}
