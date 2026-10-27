import {validateScenario, type Scenario} from './engine.ts';
import type {EditorialSnapshot} from './scenario-editorial-workflow.ts';

/** Portable content-addressing contract for the future corporate scenario editor.
 * It proves that two trusted snapshots contain the same serialized scenario;
 * it does NOT sign a review or grant publication permission. The server must
 * store seals with trusted ACLs and commit approval/publication atomically.
 */
export type ScenarioContentSeal = {
 kind:'detroid-scenario-content-v1'; algorithm:'SHA-256';
 organizationId:string; scenarioId:string; scenarioVersion:number;
 contentRevision:number; digest:string;
};
export type ScenarioReviewSeal = {
 kind:'detroid-scenario-review-v1';
 content:ScenarioContentSeal;
 reviewerId:string; approvedEditorialRevision:number;
};
export type ScenarioPublicationGate = {
 kind:'detroid-scenario-publication-gate-v1';
 organizationId:string; scenarioId:string; scenarioVersion:number;
 contentRevision:number; digest:string;
 reviewerId:string; expectedEditorialRevision:number;
 requiresAtomicWrite:true; authorizesPublication:false;
};

const IDENTIFIER=/^[a-zA-Z0-9_-]{1,100}$/;
const DIGEST=/^[0-9a-f]{64}$/;
const hasValidId=(value:unknown):value is string=>typeof value==='string'&&IDENTIFIER.test(value);
const validRevision=(value:unknown):value is number=>Number.isSafeInteger(value)&&Number(value)>=0;
function reject(code:string):never{throw Error(code);}

/** Strict canonical JSON, including unknown future schema fields. Object key
 * order is ignored, array/choice order is retained. No toJSON/getters, cycles,
 * prototype extensions, non-finite values or sparse arrays may be hidden.
 */
function canonical(value:unknown,active=new Set<object>()):string{
 if(value===null)return 'null';
 if(typeof value==='string'||typeof value==='boolean')return JSON.stringify(value);
 if(typeof value==='number'){
  if(!Number.isFinite(value))reject('NON_JSON_SCENARIO_VALUE');
  return JSON.stringify(value);
 }
 if(typeof value!=='object'||active.has(value))reject('NON_JSON_SCENARIO_VALUE');
 const proto=Object.getPrototypeOf(value);
 if(!Array.isArray(value)&&proto!==null&&proto!==Object.prototype)reject('NON_JSON_SCENARIO_VALUE');
 if(Object.getOwnPropertySymbols(value).length)reject('NON_JSON_SCENARIO_VALUE');
 active.add(value);
 try{
  const descriptors=Object.getOwnPropertyDescriptors(value);
  if(Array.isArray(value)){
   const array=value as unknown[];
   const keys=Object.keys(descriptors).filter(k=>k!=='length');
   if(keys.length!==array.length || keys.some(k=>!Object.hasOwn(descriptors[k],'value')||!/^(0|[1-9]\\d*)$/.test(k)||Number(k)>=array.length))reject('NON_JSON_SCENARIO_VALUE');
   return '['+Array.from({length:array.length},(_,i)=>canonical(descriptors[String(i)]?.value,active)).join(',')+']';
  }
  return '{'+Object.keys(descriptors).sort().map(key=>{
   const descriptor=descriptors[key];
   if(!Object.hasOwn(descriptor,'value') || !descriptor.enumerable)reject('NON_JSON_SCENARIO_VALUE');
   return JSON.stringify(key)+':'+canonical(descriptor.value,active);
  }).join(',')+'}';
 }finally{active.delete(value);}
}

/** WebCrypto SHA-256 works in Node and browser without custom hash algorithms.
 * Use only with server-loaded scenario definitions for publication decisions.
 */
export async function scenarioContentDigest(scenario:Scenario):Promise<string>{
 validateScenario(scenario);
 const payload='detroid/scenario/content/v1\n'+canonical(scenario);
 const data=new TextEncoder().encode(payload);
 const bytes=new Uint8Array(await globalThis.crypto.subtle.digest('SHA-256',data));
 return Array.from(bytes,b=>b.toString(16).padStart(2,'0')).join('');
}

/** After validation, persist this seal together with the frozen content revision.
 * It must be written in the same transaction as the validated scenario state.
 */
export async function createScenarioContentSeal(snapshot:EditorialSnapshot,scenario:Scenario):Promise<ScenarioContentSeal>{
 if(snapshot?.stage!=='validated'||!hasValidId(snapshot.organizationId)||!hasValidId(snapshot.scenarioId)||
  !validRevision(snapshot.contentRevision)||snapshot.validatedContentRevision!==snapshot.contentRevision||
  scenario?.id!==snapshot.scenarioId||scenario.version!==snapshot.scenarioVersion)
  reject('SCENARIO_SEAL_INVALID_STATE');
 return {kind:'detroid-scenario-content-v1',algorithm:'SHA-256',
  organizationId:snapshot.organizationId,scenarioId:scenario.id,
  scenarioVersion:scenario.version,contentRevision:snapshot.contentRevision,
  digest:await scenarioContentDigest(scenario)};
}

async function verifyContent(snapshot:EditorialSnapshot,scenario:Scenario,seal:ScenarioContentSeal):Promise<void>{
 if(!seal||seal.kind!=='detroid-scenario-content-v1'||seal.algorithm!=='SHA-256'||!DIGEST.test(seal.digest)||
  seal.organizationId!==snapshot.organizationId||seal.scenarioId!==snapshot.scenarioId||
  seal.scenarioVersion!==snapshot.scenarioVersion||seal.contentRevision!==snapshot.contentRevision||
  snapshot.validatedContentRevision!==snapshot.contentRevision||
  scenario?.id!==seal.scenarioId||scenario.version!==seal.scenarioVersion)
  reject('SCENARIO_SEAL_MISMATCH');
 if(await scenarioContentDigest(scenario)!==seal.digest)reject('SCENARIO_CONTENT_CHANGED');
}

/** Must run after a distinct human reviewer has approved the exact sealed content.
 * The approval record itself must come from protected server storage.
 */
export async function createScenarioReviewSeal(snapshot:EditorialSnapshot,scenario:Scenario,seal:ScenarioContentSeal):Promise<ScenarioReviewSeal>{
 if(snapshot?.stage!=='in_review'||!hasValidId(snapshot.reviewerId)||
  !validRevision(snapshot.revision)||snapshot.reviewedContentRevision!==snapshot.contentRevision||
  !Array.isArray(snapshot.contributors)||snapshot.contributors.includes(snapshot.reviewerId))
  reject('SCENARIO_APPROVAL_REQUIRED');
 await verifyContent(snapshot,scenario,seal);
 return {kind:'detroid-scenario-review-v1',content:{...seal},
  reviewerId:snapshot.reviewerId,approvedEditorialRevision:snapshot.revision};
}

/** Final read-only guard invoked before transactional CAS publication.
 * The output is NOT an authorization token or proof of a genuine human review.
 */
export async function checkScenarioPublicationGate(snapshot:EditorialSnapshot,scenario:Scenario,
 seal:ScenarioContentSeal,review:ScenarioReviewSeal):Promise<ScenarioPublicationGate>{
 if(snapshot?.stage!=='in_review'||!review||review.kind!=='detroid-scenario-review-v1'||
  snapshot.reviewerId===null||snapshot.reviewerId!==review.reviewerId||
  snapshot.reviewedContentRevision!==snapshot.contentRevision||
  snapshot.revision!==review.approvedEditorialRevision||
  !Array.isArray(snapshot.contributors)||snapshot.contributors.includes(review.reviewerId)||
  !review.content||canonical(review.content)!==canonical(seal))reject('SCENARIO_REVIEW_SEAL_MISMATCH');
 await verifyContent(snapshot,scenario,seal);
 return {kind:'detroid-scenario-publication-gate-v1',
  organizationId:seal.organizationId,scenarioId:seal.scenarioId,
  scenarioVersion:seal.scenarioVersion,contentRevision:seal.contentRevision,
  digest:seal.digest,reviewerId:review.reviewerId,
  expectedEditorialRevision:snapshot.revision,requiresAtomicWrite:true,authorizesPublication:false};
}
